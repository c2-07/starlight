import test from 'node:test'
import assert from 'node:assert/strict'
import { setTimeout as delay } from 'node:timers/promises'
import { processInstagramWebhook } from '../src/lib/server/instagram-dm.ts'
import { createHmac } from 'node:crypto'
import { mkdtempSync, rmSync } from 'node:fs'
import { join } from 'node:path'
import { tmpdir } from 'node:os'
import { GET as webhookGet, POST as webhookPost } from '../src/routes/api/instagram/webhook/+server.ts'
import { GET as inboxGet, POST as inboxPost } from '../src/routes/api/instagram/inbox/+server.ts'
import { GET as authGet } from '../src/routes/api/instagram/auth/+server.ts'
import { GET as callbackGet } from '../src/routes/api/instagram/callback/+server.ts'
import { buildInstagramAuthUrl, getStoredAccount, INSTAGRAM_SCOPES } from '../src/lib/server/instagram-auth.ts'
import type { CapturedItem, WebhookConfig } from '../src/lib/types.ts'

const tempDir = mkdtempSync(join(tmpdir(), 'starlight-dm-test-'))
const inboxFile = join(tempDir, 'inbox.json')
const accountFile = join(tempDir, 'account.json')
const configFile = join(tempDir, 'config.json')

test.beforeEach(() => {
  process.env.STARLIGHT_INBOX_FILE = inboxFile
  process.env.STARLIGHT_IG_ACCOUNT_FILE = accountFile
  process.env.STARLIGHT_IG_CONFIG_FILE = configFile
  delete process.env.INSTAGRAM_APP_ID
  delete process.env.INSTAGRAM_REDIRECT_URI
  delete process.env.INSTAGRAM_WEBHOOK_VERIFY_TOKEN
  delete process.env.INSTAGRAM_APP_SECRET
  delete process.env.INSTAGRAM_ACCESS_TOKEN
  delete process.env.INSTAGRAM_ACCOUNT_ID
  delete process.env.INSTAGRAM_AUTO_REPLY
  rmSync(inboxFile, { force: true })
  rmSync(accountFile, { force: true })
  rmSync(configFile, { force: true })
})

test.after(() => {
  rmSync(tempDir, { recursive: true, force: true })
  delete process.env.STARLIGHT_INBOX_FILE
  delete process.env.STARLIGHT_IG_ACCOUNT_FILE
  delete process.env.STARLIGHT_IG_CONFIG_FILE
})

function sign(body: string, secret: string): string {
  return 'sha256=' + createHmac('sha256', secret).update(body, 'utf8').digest('hex')
}

function sharedLinkBatch(keys: string[]) {
  const messaging = keys.map((key, i) => ({
    sender: { id: `sender-${i}` },
    timestamp: 1000 + i,
    message: {
      mid: `msg-${i}`,
      text: `note ${i}`,
      attachments: [{
        type: 'share',
        payload: { url: `https://github.com/foo/${key}`, title: `fallback ${i}` },
      }],
    },
  }))
  return { object: 'instagram', entry: [{ messaging }] }
}

test('slow previews are reused per link within one batch while events keep their own metadata', async () => {
  const payload = sharedLinkBatch(['one', 'two', 'one'])
  let calls = 0
  const options = {
    fetchPreview: async () => {
      await delay(20)
      return { description: `preview ${++calls}` }
    },
  }
  const items = await processInstagramWebhook(payload, options)
  assert.equal(calls, 2)
  assert.deepEqual(items.map(item => item.description), ['preview 1', 'preview 2', 'preview 1'])
  assert.equal(items.length, 3)
  for (const [i, item] of items.entries()) {
    assert.equal(item.mid, `msg-${i}`)
    assert.equal(item.senderId, `sender-${i}`)
    assert.equal(item.receivedAt, 1000 + i)
    assert.equal(item.note, `note ${i}`)
    assert.equal(item.title, `fallback ${i}`)
  }

  const next = await processInstagramWebhook(payload, options)
  assert.equal(calls, 4)
  assert.equal(next[0].description, 'preview 3')
})

test('duplicates retry dropped connections and empty previews until a lookup succeeds', async () => {
  let calls = 0
  const items = await processInstagramWebhook(sharedLinkBatch(['one', 'one', 'one', 'one']), {
    fetchPreview: async () => {
      calls++
      if (calls === 1) throw new TypeError('connection reset')
      if (calls === 2) return {}
      return { title: 'Recovered' }
    },
  })
  assert.equal(calls, 3)
  assert.deepEqual(items.map(item => item.title), ['fallback 0', 'fallback 1', 'Recovered', 'Recovered'])
})

test('webhook GET verifies Meta challenge token and rejects mismatches', async () => {
  process.env.INSTAGRAM_WEBHOOK_VERIFY_TOKEN = 'my-secret-token'
  const okUrl = new URL(
    'https://starlight.test/api/instagram/webhook?hub.mode=subscribe&hub.verify_token=my-secret-token&hub.challenge=12345',
  )
  const okRes = await webhookGet({ url: okUrl })
  assert.equal(okRes.status, 200)
  assert.equal(await okRes.text(), '12345')

  const badUrl = new URL(
    'https://starlight.test/api/instagram/webhook?hub.mode=subscribe&hub.verify_token=wrong&hub.challenge=12345',
  )
  const badRes = await webhookGet({ url: badUrl })
  assert.equal(badRes.status, 403)
})

test('webhook POST verifies signature, ignores echoes, captures shared reel and text links with notes', async (t) => {
  process.env.INSTAGRAM_APP_SECRET = 'app-secret-123'
  const thumb = 'https://scontent.cdninstagram.com/v/t51.71878-15/reel-cover.jpg'
  t.mock.method(
    globalThis,
    'fetch',
    async () =>
      new Response(`<head><meta property="og:title" content="Saved Reel Title"><meta property="og:image" content="${thumb}"></head>`, {
        headers: { 'content-type': 'text/html' },
      }),
  )

  const payload = {
    object: 'instagram',
    entry: [
      {
        id: 'biz-1',
        time: 1735500000000,
        messaging: [
          {
            sender: { id: 'biz-1' },
            recipient: { id: 'user-1' },
            timestamp: 1735500000000,
            message: { mid: 'echo-1', is_echo: true, text: 'https://www.instagram.com/p/IGNORED/' },
          },
          {
            sender: { id: 'user-1' },
            recipient: { id: 'biz-1' },
            timestamp: 1735500001000,
            message: {
              mid: 'msg-1',
              text: 'great motion reference',
              attachments: [
                {
                  type: 'ig_reel',
                  payload: { url: 'https://www.instagram.com/reels/DD-KT-OAL_U/' },
                },
              ],
            },
          },
          {
            sender: { id: 'user-1' },
            recipient: { id: 'biz-1' },
            timestamp: 1735500002000,
            message: {
              mid: 'msg-2',
              text: 'check this post instagram.com/p/CmUv48DLvxd/ later',
            },
          },
        ],
      },
    ],
  }

  const raw = JSON.stringify(payload)
  const badSigReq = new Request('https://starlight.test/api/instagram/webhook', {
    method: 'POST',
    headers: { 'content-type': 'application/json', 'x-hub-signature-256': 'sha256=deadbeef' },
    body: raw,
  })
  assert.equal((await webhookPost({ request: badSigReq })).status, 401)

  const okReq = new Request('https://starlight.test/api/instagram/webhook', {
    method: 'POST',
    headers: { 'content-type': 'application/json', 'x-hub-signature-256': sign(raw, 'app-secret-123') },
    body: raw,
  })
  const res = await webhookPost({ request: okReq })
  assert.equal(res.status, 200)
  assert.deepEqual(await res.json(), { received: true, captured: 2 })

  const inboxRes = await inboxGet()
  const inbox = (await inboxRes.json()) as { items: CapturedItem[]; config: WebhookConfig }
  assert.equal(inbox.items.length, 2)
  assert.equal(inbox.config.hasAppSecret, true)

  const reel = inbox.items.find((i) => i.key === 'https://instagram.com/reel/DD-KT-OAL_U')
  assert.ok(reel)
  assert.equal(reel.title, 'Saved Reel Title')
  assert.equal(reel.image, thumb)
  assert.equal(reel.note, 'great motion reference')

  const post = inbox.items.find((i) => i.key === 'https://instagram.com/p/CmUv48DLvxd')
  assert.ok(post)
  assert.equal(post.note, 'check this post later')

  const inboxUrl = new URL('https://starlight.test/api/instagram/inbox')
  const ackReq = new Request(inboxUrl, {
    method: 'POST',
    headers: { origin: inboxUrl.origin, 'content-type': 'application/json' },
    body: JSON.stringify({ action: 'ack', ids: inbox.items.map((i) => i.id) }),
  })
  const ackRes = await inboxPost({ request: ackReq, url: inboxUrl })
  assert.deepEqual(await ackRes.json(), { ok: true, removed: 2 })
  assert.equal(((await (await inboxGet()).json()) as { items: CapturedItem[] }).items.length, 0)
})

test('webhook resolves direct ig_reel media IDs using Graph API token when payload URL is CDN video', async (t) => {
  process.env.INSTAGRAM_ACCESS_TOKEN = 'ig-token-xyz'
  const thumb = 'https://scontent.cdninstagram.com/v/t51.71878-15/graph-thumb.jpg'
  t.mock.method(globalThis, 'fetch', async (target: string | URL | Request) => {
    const href = String(target)
    if (href.includes('graph.instagram.com/v27.0/17895695668004550')) {
      return Response.json({
        id: '17895695668004550',
        caption: 'Direct Reel Share\nSecond line',
        media_type: 'VIDEO',
        thumbnail_url: thumb,
        permalink: 'https://www.instagram.com/reel/ABC123xyz/',
        username: 'creator',
      })
    }
    if (href.includes('graph.instagram.com/v27.0/user-99')) {
      return Response.json({ username: 'gourav' })
    }
    return new Response('<head><title>Instagram</title></head>', { headers: { 'content-type': 'text/html' } })
  })

  const payload = {
    object: 'instagram',
    entry: [
      {
        id: 'biz-1',
        messaging: [
          {
            sender: { id: 'user-99' },
            recipient: { id: 'biz-1' },
            timestamp: 1735500005000,
            message: {
              mid: 'msg-cdn-1',
              attachments: [
                {
                  type: 'ig_reel',
                  payload: {
                    reel_video_id: '17895695668004550',
                    url: 'https://lookaside.fbsbx.com/ig_messaging_cdn/?asset_id=17895695668004550',
                  },
                },
              ],
            },
          },
        ],
      },
    ],
  }

  const req = new Request('https://starlight.test/api/instagram/webhook', {
    method: 'POST',
    headers: { 'content-type': 'application/json' },
    body: JSON.stringify(payload),
  })
  const res = await webhookPost({ request: req })
  assert.deepEqual(await res.json(), { received: true, captured: 1 })

  const inbox = (await (await inboxGet()).json()) as { items: CapturedItem[] }
  assert.equal(inbox.items.length, 1)
  assert.equal(inbox.items[0].url, 'https://www.instagram.com/reel/ABC123xyz/')
  assert.equal(inbox.items[0].title, 'Direct Reel Share')
  assert.equal(inbox.items[0].image, thumb)
  assert.equal(inbox.items[0].sender, '@gourav')
})

test('inbox simulate action enforces same-origin and captures links', async (t) => {
  const thumb = 'https://scontent.cdninstagram.com/v/t51.71878-15/sim.jpg'
  t.mock.method(
    globalThis,
    'fetch',
    async () =>
      new Response(`<head><meta property="og:title" content="Simulated Post"><meta property="og:image" content="${thumb}"></head>`, {
        headers: { 'content-type': 'text/html' },
      }),
  )

  const inboxUrl = new URL('https://starlight.test/api/instagram/inbox')
  const crossOrigin = new Request(inboxUrl, {
    method: 'POST',
    headers: { origin: 'https://evil.example', 'content-type': 'application/json' },
    body: JSON.stringify({ action: 'simulate', url: 'https://www.instagram.com/p/SimTest1/' }),
  })
  assert.equal((await inboxPost({ request: crossOrigin, url: inboxUrl })).status, 403)

  const sameOrigin = new Request(inboxUrl, {
    method: 'POST',
    headers: { origin: inboxUrl.origin, 'content-type': 'application/json' },
    body: JSON.stringify({ action: 'simulate', url: 'https://www.instagram.com/p/SimTest1/', note: 'test note' }),
  })
  const res = await inboxPost({ request: sameOrigin, url: inboxUrl })
  assert.equal(res.status, 200)
  const data = (await res.json()) as { ok: boolean; items: CapturedItem[] }
  assert.equal(data.ok, true)
  assert.equal(data.items.length, 1)
  assert.equal(data.items[0].title, 'Simulated Post')
  assert.equal(data.items[0].image, thumb)
  assert.equal(data.items[0].note, 'test note')
})

test('Instagram Business Login OAuth uses new scopes, exchanges long-lived token, subscribes messages, and syncs conversations', async (t) => {
  process.env.INSTAGRAM_APP_ID = '990602627938098'
  process.env.INSTAGRAM_APP_SECRET = 'secret-xyz'

  const authUrl = new URL(buildInstagramAuthUrl('https://starlight.test', 'state-123'))
  assert.equal(authUrl.origin + authUrl.pathname, 'https://www.instagram.com/oauth/authorize')
  assert.equal(authUrl.searchParams.get('client_id'), '990602627938098')
  assert.equal(authUrl.searchParams.get('scope'), INSTAGRAM_SCOPES.join(','))
  assert.equal(authUrl.searchParams.get('redirect_uri'), 'https://starlight.test/api/instagram/callback')

  const cookieStore = new Map<string, string>()
  const cookies = {
    set(name: string, value: string) {
      cookieStore.set(name, value)
    },
    get(name: string) {
      return cookieStore.get(name)
    },
    delete(name: string) {
      cookieStore.delete(name)
    },
  }

  const authRes = authGet({ url: new URL('https://starlight.test/api/instagram/auth'), cookies })
  assert.equal(authRes.status, 302)
  const redirectTarget = authRes.headers.get('location') || ''
  assert.ok(redirectTarget.startsWith('https://www.instagram.com/oauth/authorize?'))
  const state = cookieStore.get('starlight_ig_state')
  assert.ok(state)

  const thumb = 'https://scontent.cdninstagram.com/v/t51.71878-15/conv-thumb.jpg'
  t.mock.method(globalThis, 'fetch', async (target: string | URL | Request, init?: RequestInit) => {
    const href = String(target)
    if (href === 'https://api.instagram.com/oauth/access_token') {
      assert.equal(init?.method, 'POST')
      return Response.json({
        data: [{ access_token: 'short-token', user_id: 'app-scoped-1', permissions: INSTAGRAM_SCOPES.join(',') }],
      })
    }
    if (href.startsWith('https://graph.instagram.com/access_token?')) {
      return Response.json({ access_token: 'long-lived-token', token_type: 'bearer', expires_in: 5183944 })
    }
    if (href.includes('/me?fields=id,user_id,username')) {
      return Response.json({ data: [{ id: 'app-scoped-1', user_id: 'ig-biz-777', username: 'starlightapp', account_type: 'Business' }] })
    }
    if (href.includes('/ig-biz-777/subscribed_apps?subscribed_fields=messages')) {
      return Response.json({ success: true })
    }
    if (href.includes('/ig-biz-777/conversations?platform=instagram')) {
      return Response.json({ data: [{ id: 'conv-1', updated_time: '2026-12-30T00:00:00+0000' }] })
    }
    if (href.includes('/conv-1?fields=messages')) {
      return Response.json({ messages: { data: [{ id: 'm-101', created_time: '2026-12-30T00:00:00+0000' }] } })
    }
    if (href.includes('/m-101?fields=id,created_time,from,message,shares,attachments')) {
      return Response.json({
        id: 'm-101',
        created_time: '2026-12-30T00:00:00+0000',
        from: { id: 'sender-1', username: 'gourav' },
        message: 'bookmark this reel',
        shares: { data: [{ id: 'sh-1', link: 'https://www.instagram.com/reel/DD-KT-OAL_U/' }] },
      })
    }
    return new Response(`<head><meta property="og:title" content="Synced Reel"><meta property="og:image" content="${thumb}"></head>`, {
      headers: { 'content-type': 'text/html' },
    })
  })

  const callbackRes = await callbackGet({
    url: new URL(`https://starlight.test/api/instagram/callback?code=AUTH_CODE_1%23_&state=${encodeURIComponent(state)}`),
    cookies,
  })
  assert.equal(callbackRes.status, 302)
  assert.equal(callbackRes.headers.get('location'), '/?ig_connected=starlightapp')

  const stored = getStoredAccount()
  assert.ok(stored)
  assert.equal(stored.userId, 'ig-biz-777')
  assert.equal(stored.username, 'starlightapp')
  assert.equal(stored.accessToken, 'long-lived-token')
  assert.equal(stored.subscribed, true)

  // Self-messaging webhook (`is_echo: true, is_self: true`) should also be captured!
  const selfReq = new Request('https://starlight.test/api/instagram/webhook', {
    method: 'POST',
    headers: {
      'content-type': 'application/json',
      'x-hub-signature-256': sign(
        JSON.stringify({
          object: 'instagram',
          entry: [
            {
              id: 'ig-biz-777',
              messaging: [
                {
                  sender: { id: 'ig-biz-777' },
                  recipient: { id: 'igsid-self' },
                  timestamp: 1735500010000,
                  message: {
                    mid: 'self-1',
                    is_echo: true,
                    is_self: true,
                    text: 'https://www.instagram.com/p/SelfSaved1/',
                  },
                },
              ],
            },
          ],
        }),
        'secret-xyz',
      ),
    },
    body: JSON.stringify({
      object: 'instagram',
      entry: [
        {
          id: 'ig-biz-777',
          messaging: [
            {
              sender: { id: 'ig-biz-777' },
              recipient: { id: 'igsid-self' },
              timestamp: 1735500010000,
              message: {
                mid: 'self-1',
                is_echo: true,
                is_self: true,
                text: 'https://www.instagram.com/p/SelfSaved1/',
              },
            },
          ],
        },
      ],
    }),
  })
  assert.deepEqual(await (await webhookPost({ request: selfReq })).json(), { received: true, captured: 1 })

  // Sync recent DMs via Conversations API
  const inboxUrl = new URL('https://starlight.test/api/instagram/inbox')
  const syncRes = await inboxPost({
    request: new Request(inboxUrl, {
      method: 'POST',
      headers: { origin: inboxUrl.origin, 'content-type': 'application/json' },
      body: JSON.stringify({ action: 'sync_dms' }),
    }),
    url: inboxUrl,
  })
  assert.equal(syncRes.status, 200)
  const syncData = (await syncRes.json()) as { ok: boolean; items: CapturedItem[] }
  assert.equal(syncData.ok, true)
  assert.equal(syncData.items.length, 1)
  assert.equal(syncData.items[0].title, 'Synced Reel')
  assert.equal(syncData.items[0].image, thumb)
  assert.equal(syncData.items[0].sender, '@gourav')
  assert.equal(syncData.items[0].note, 'bookmark this reel')

  // Disconnect clears stored OAuth account
  const disconnectRes = await inboxPost({
    request: new Request(inboxUrl, {
      method: 'POST',
      headers: { origin: inboxUrl.origin, 'content-type': 'application/json' },
      body: JSON.stringify({ action: 'disconnect' }),
    }),
    url: inboxUrl,
  })
  assert.equal(disconnectRes.status, 200)
  assert.equal(getStoredAccount(), null)
})

test('in-app quick connect verifies token, saves OAuth app config, and auto-generates webhook verify token', async (t) => {
  const inboxUrl = new URL('https://starlight.test/api/instagram/inbox')

  // First GET auto-generates a verify token so Meta webhook verification works without manual env setup.
  const initial = (await (await inboxGet()).json()) as { config: WebhookConfig }
  assert.match(initial.config.verifyToken || '', /^starlight_[0-9a-f]{24}$/)

  const verifyUrl = new URL(
    `https://starlight.test/api/instagram/webhook?hub.mode=subscribe&hub.verify_token=${initial.config.verifyToken}&hub.challenge=ok-99`,
  )
  const verifyRes = await webhookGet({ url: verifyUrl })
  assert.equal(verifyRes.status, 200)
  assert.equal(await verifyRes.text(), 'ok-99')

  // Save OAuth App ID + Secret right from the UI.
  const saveAppRes = await inboxPost({
    request: new Request(inboxUrl, {
      method: 'POST',
      headers: { origin: inboxUrl.origin, 'content-type': 'application/json' },
      body: JSON.stringify({ action: 'save_app', appId: '1234567890', appSecret: 'ui-secret-99' }),
    }),
    url: inboxUrl,
  })
  const saveAppData = (await saveAppRes.json()) as { ok: boolean; config: WebhookConfig }
  assert.equal(saveAppData.ok, true)
  assert.equal(saveAppData.config.oauthConfigured, true)
  assert.equal(saveAppData.config.appId, '1234567890')

  // Quick-connect with a pasted Instagram User access token.
  t.mock.method(globalThis, 'fetch', async (target: string | URL | Request) => {
    const href = String(target)
    if (href.includes('/me?fields=id,user_id,username')) {
      return Response.json({ user_id: 'ig-999', username: 'quickuser', account_type: 'Business' })
    }
    if (href.includes('/ig-999/subscribed_apps?subscribed_fields=messages')) {
      return Response.json({ success: true })
    }
    return new Response('', { status: 404 })
  })

  const connectRes = await inboxPost({
    request: new Request(inboxUrl, {
      method: 'POST',
      headers: { origin: inboxUrl.origin, 'content-type': 'application/json' },
      body: JSON.stringify({ action: 'connect_token', token: 'IGQWRP_FAKE_TOKEN_VALUE_1234567890' }),
    }),
    url: inboxUrl,
  })
  assert.equal(connectRes.status, 200)
  const connectData = (await connectRes.json()) as { ok: boolean; config: WebhookConfig }
  assert.equal(connectData.ok, true)
  assert.equal(connectData.config.account.connected, true)
  assert.equal(connectData.config.account.username, 'quickuser')
  assert.equal(connectData.config.account.subscribed, true)
})
