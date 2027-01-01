import test from 'node:test'
import assert from 'node:assert/strict'
import { generateKeyPairSync, sign as cryptoSign } from 'node:crypto'
import { mkdtempSync, rmSync } from 'node:fs'
import { join } from 'node:path'
import { tmpdir } from 'node:os'
import { extractTelegramLinks, syncTelegramUpdates } from '../src/lib/server/telegram.ts'
import { syncDiscordChannels, verifyDiscordSignature } from '../src/lib/server/discord.ts'
import {
  extractPlaylistId,
  syncGitHubStars,
  syncRedditSaved,
  syncYouTubePlaylist,
} from '../src/lib/server/sync.ts'
import { parseBookmarksHtml } from '../src/lib/server/bookmarks-import.ts'
import { listCaptured } from '../src/lib/server/capture-inbox.ts'
import {
  addDiscordChannel,
  getCaptureToken,
  getDiscordConfig,
  getTelegramConfig,
  getTelegramSecretToken,
  saveDiscordConfig,
  saveSyncConfig,
  saveTelegramConfig,
} from '../src/lib/server/integrations-store.ts'
import { POST as telegramWebhookPost } from '../src/routes/api/telegram/webhook/+server.ts'
import { POST as discordInteractionsPost } from '../src/routes/api/discord/interactions/+server.ts'
import { OPTIONS as captureOptions, POST as capturePost } from '../src/routes/api/capture/+server.ts'
import { POST as syncPost } from '../src/routes/api/sync/+server.ts'
import type { CapturedItem } from '../src/lib/types.ts'

const tempDir = mkdtempSync(join(tmpdir(), 'starlight-integrations-test-'))
const inboxFile = join(tempDir, 'inbox.json')
const integrationsFile = join(tempDir, 'integrations.json')
const libraryFile = join(tempDir, 'library.json')

const envKeys = [
  'STARLIGHT_CAPTURE_TOKEN',
  'TELEGRAM_BOT_TOKEN',
  'TELEGRAM_WEBHOOK_SECRET',
  'TELEGRAM_ALLOWED_CHAT_IDS',
  'TELEGRAM_AUTO_REPLY',
  'DISCORD_BOT_TOKEN',
  'DISCORD_PUBLIC_KEY',
  'DISCORD_APPLICATION_ID',
  'DISCORD_CHANNEL_IDS',
  'GITHUB_USERNAME',
  'GITHUB_TOKEN',
  'REDDIT_SAVED_FEED_URL',
  'REDDIT_USERNAME',
  'REDDIT_ACCESS_TOKEN',
  'YOUTUBE_PLAYLIST_ID',
  'YOUTUBE_API_KEY',
] as const

test.beforeEach(() => {
  process.env.STARLIGHT_INBOX_FILE = inboxFile
  process.env.STARLIGHT_INTEGRATIONS_FILE = integrationsFile
  process.env.STARLIGHT_LIBRARY_FILE = libraryFile
  for (const key of envKeys) delete process.env[key]
  rmSync(inboxFile, { force: true })
  rmSync(integrationsFile, { force: true })
  rmSync(libraryFile, { force: true })
})

test.after(() => {
  rmSync(tempDir, { recursive: true, force: true })
  delete process.env.STARLIGHT_INBOX_FILE
  delete process.env.STARLIGHT_INTEGRATIONS_FILE
  delete process.env.STARLIGHT_LIBRARY_FILE
  for (const key of envKeys) delete process.env[key]
})

test('extractTelegramLinks extracts URLs from text, caption, text_link entities, #tags, and clean note', () => {
  const result = extractTelegramLinks({
    text: 'Read this guide #design #frontend',
    entities: [
      { type: 'text_link', offset: 10, length: 5, url: 'https://github.com/sveltejs/svelte' },
      { type: 'hashtag', offset: 16, length: 7 },
    ],
    caption: 'Also check https://news.ycombinator.com/item?id=42000123 #hn great discussion',
  })

  assert.equal(result.links.length, 2)
  assert.equal(result.links[0].source, 'GitHub')
  assert.equal(result.links[1].source, 'Hacker News')
  assert.deepEqual(result.tags, ['design', 'frontend', 'hn'])
  assert.equal(result.note, 'Read this guide Also check great discussion')
})

test('POST /api/telegram/webhook validates secret token, enforces allowedChatIds, and captures allowed links', async (t) => {
  const secret = getTelegramSecretToken(true)
  saveTelegramConfig({ allowedChatIds: ['1001'], autoReply: false })
  t.mock.method(globalThis, 'fetch', async () =>
    Response.json({
      title: 'Show HN: Fast Link Library',
      by: 'alice',
      score: 120,
      descendants: 34,
    }),
  )

  const makePayload = (chatId: number, updateId: number) =>
    JSON.stringify({
      update_id: updateId,
      message: {
        message_id: 55,
        date: 1735500000,
        chat: { id: chatId, type: 'private' },
        from: { id: chatId, username: 'alice' },
        text: 'Bookmark https://news.ycombinator.com/item?id=42000999 #reading',
      },
    })

  // Missing secret token -> 401
  const missingReq = new Request('https://starlight.test/api/telegram/webhook', {
    method: 'POST',
    headers: { 'content-type': 'application/json' },
    body: makePayload(1001, 10),
  })
  assert.equal((await telegramWebhookPost({ request: missingReq })).status, 401)

  // Wrong secret token -> 401
  const wrongReq = new Request('https://starlight.test/api/telegram/webhook', {
    method: 'POST',
    headers: {
      'content-type': 'application/json',
      'x-telegram-bot-api-secret-token': 'wrong-secret',
    },
    body: makePayload(1001, 10),
  })
  assert.equal((await telegramWebhookPost({ request: wrongReq })).status, 401)

  // Disallowed chat.id -> accepted HTTP 200 but captured: 0
  const disallowedReq = new Request('https://starlight.test/api/telegram/webhook', {
    method: 'POST',
    headers: {
      'content-type': 'application/json',
      'x-telegram-bot-api-secret-token': secret,
    },
    body: makePayload(9999, 11),
  })
  const disallowedRes = await telegramWebhookPost({ request: disallowedReq })
  assert.equal(disallowedRes.status, 200)
  assert.deepEqual(await disallowedRes.json(), { ok: true, captured: 0 })

  // Allowed chat.id -> captured: 1 with capturedFrom: 'telegram'
  const okReq = new Request('https://starlight.test/api/telegram/webhook', {
    method: 'POST',
    headers: {
      'content-type': 'application/json',
      'x-telegram-bot-api-secret-token': secret,
    },
    body: makePayload(1001, 12),
  })
  const okRes = await telegramWebhookPost({ request: okReq })
  assert.equal(okRes.status, 200)
  assert.deepEqual(await okRes.json(), { ok: true, captured: 1 })

  const items = listCaptured()
  assert.equal(items.length, 1)
  assert.equal(items[0].capturedFrom, 'telegram')
  assert.equal(items[0].title, 'Show HN: Fast Link Library')
  assert.equal(items[0].sender, '@alice')
  assert.deepEqual(items[0].tags, ['reading'])
  assert.equal(items[0].note, 'Bookmark')
})

test('syncTelegramUpdates captures links from mocked getUpdates and advances lastUpdateId', async () => {
  saveTelegramConfig({ botToken: 'tg-bot-token-1', autoReply: false })
  const seenUrls: string[] = []
  const mockFetch: typeof fetch = async (target) => {
    const href = String(target)
    seenUrls.push(href)
    if (href.includes('/getUpdates')) {
      return Response.json({
        ok: true,
        result: [
          {
            update_id: 501,
            message: {
              message_id: 1,
              date: 1735500100,
              chat: { id: 42, type: 'private' },
              from: { id: 42, username: 'bob' },
              text: 'Cool package https://www.npmjs.com/package/svelte #web',
            },
          },
          {
            update_id: 502,
            message: {
              message_id: 2,
              date: 1735500200,
              chat: { id: 42, type: 'private' },
              from: { id: 42, username: 'bob' },
              text: 'No link here',
            },
          },
        ],
      })
    }
    throw new Error(`Unexpected fetch: ${href}`)
  }

  const captured = await syncTelegramUpdates({
    fetchImpl: mockFetch,
    fetchPreview: async () => ({ title: 'svelte', meta: { version: '5.0.0' } }),
  })
  assert.equal(captured.length, 1)
  assert.equal(captured[0].capturedFrom, 'telegram')
  assert.equal(captured[0].key, 'npm:svelte')
  assert.equal(getTelegramConfig(false).lastUpdateId, 502)
  assert.match(seenUrls[0], /getUpdates\?timeout=0$/)
})

test('Discord Ed25519 signature verification and POST /api/discord/interactions handle PING, /save, and context menu', async (t) => {
  const { publicKey, privateKey } = generateKeyPairSync('ed25519')
  const rawPublicKeyHex = (publicKey.export({ format: 'der', type: 'spki' }) as Buffer)
    .subarray(-32)
    .toString('hex')
  const { publicKey: otherPublicKey } = generateKeyPairSync('ed25519')
  const wrongPublicKeyHex = (otherPublicKey.export({ format: 'der', type: 'spki' }) as Buffer)
    .subarray(-32)
    .toString('hex')

  const signBody = (rawBody: string, timestamp = '1735500000'): string =>
    cryptoSign(null, Buffer.from(timestamp + rawBody, 'utf8'), privateKey).toString('hex')

  const sampleBody = JSON.stringify({ type: 1 })
  const validSig = signBody(sampleBody, '1735500000')
  assert.equal(verifyDiscordSignature(sampleBody, validSig, '1735500000', rawPublicKeyHex), true)
  assert.equal(verifyDiscordSignature(sampleBody + ' ', validSig, '1735500000', rawPublicKeyHex), false)
  assert.equal(verifyDiscordSignature(sampleBody, validSig, '1735500000', wrongPublicKeyHex), false)

  saveDiscordConfig({ publicKey: rawPublicKeyHex })
  t.mock.method(globalThis, 'fetch', async () =>
    Response.json({
      title: 'Attention Is All You Need',
      by: 'vaswani',
      score: 999,
      descendants: 200,
    }),
  )

  const postSigned = (payload: unknown, tamper = false): Promise<Response> => {
    const rawBody = JSON.stringify(payload)
    const timestamp = '1735500001'
    const sig = signBody(rawBody, timestamp)
    const req = new Request('https://starlight.test/api/discord/interactions', {
      method: 'POST',
      headers: {
        'content-type': 'application/json',
        'x-signature-ed25519': sig,
        'x-signature-timestamp': timestamp,
      },
      body: tamper ? rawBody + '!' : rawBody,
    })
    return discordInteractionsPost({ request: req })
  }

  // Invalid signature -> 401
  assert.equal((await postSigned({ type: 1 }, true)).status, 401)

  // PING -> { type: 1 }
  const pingRes = await postSigned({ type: 1 })
  assert.equal(pingRes.status, 200)
  assert.deepEqual(await pingRes.json(), { type: 1 })

  // Slash command /save (url, note, tags)
  const slashRes = await postSigned({
    id: 'int-1',
    type: 2,
    member: { user: { id: 'u1', username: 'gourav' } },
    data: {
      name: 'save',
      options: [
        { name: 'url', value: 'https://news.ycombinator.com/item?id=42001001' },
        { name: 'note', value: 'Must read thread' },
        { name: 'tags', value: 'ai, papers' },
      ],
    },
  })
  assert.equal(slashRes.status, 200)
  const slashBody = (await slashRes.json()) as { type: number; data: { flags: number; content: string } }
  assert.equal(slashBody.type, 4)
  assert.equal(slashBody.data.flags, 64)
  assert.match(slashBody.data.content, /Saved to Starlight/)

  // Message Context Menu (data.resolved.messages)
  const ctxRes = await postSigned({
    id: 'int-2',
    type: 2,
    user: { id: 'u2', username: 'alex' },
    data: {
      name: 'Save to Starlight',
      target_id: '9001',
      resolved: {
        messages: {
          '9001': {
            id: '9001',
            content: 'Check this link https://news.ycombinator.com/item?id=42001002 #systems',
            timestamp: '2026-12-30T10:00:00.000Z',
            author: { id: 'u3', username: 'sam' },
          },
        },
      },
    },
  })
  assert.equal(ctxRes.status, 200)
  const ctxBody = (await ctxRes.json()) as { type: number; data: { flags: number; content: string } }
  assert.equal(ctxBody.type, 4)
  assert.equal(ctxBody.data.flags, 64)
  assert.match(ctxBody.data.content, /Saved to Starlight/)

  const id = '123456789012345678'
  const profileRes = await postSigned({
    id: 'int-3',
    type: 2,
    user: { id: 'u2', username: 'alex' },
    data: {
      type: 2,
      target_id: id,
      resolved: { users: { [id]: { id, username: 'sam', global_name: 'Sam Lee', avatar: null } } },
    },
  })
  assert.deepEqual(await profileRes.json(), {
    type: 4, data: { flags: 64, content: 'Saved to Starlight: Sam Lee' },
  })
  const queued = listCaptured()
  assert.equal(queued.length, 3)
  assert.ok(queued.every((i) => i.capturedFrom === 'discord'))
  const profile = queued.find((i) => i.key === `discord:user:${id}`)
  assert.equal(profile?.type, 'Profile')
  assert.equal(profile?.meta?.handle, '@sam')
  assert.equal(profile?.sender, '@alex')
  const slashItem = queued.find((i) => i.key === 'hn:42001001')
  assert.ok(slashItem)
  assert.equal(slashItem.note, 'Must read thread')
  assert.deepEqual(slashItem.tags, ['ai', 'papers'])
  const ctxItem = queued.find((i) => i.key === 'hn:42001002')
  assert.ok(ctxItem)
  assert.equal(ctxItem.sender, '@sam')
  assert.deepEqual(ctxItem.tags, ['systems'])
})

test('syncDiscordChannels extracts content & embed links, maps collectionHint, and advances snowflake lastMessageId', async () => {
  saveDiscordConfig({ botToken: 'dc-bot-token' })
  addDiscordChannel({ id: '123456789012345678', name: 'design-links', collection: 'Design' })

  const mockFetch: typeof fetch = async (target, init) => {
    assert.ok(String(target).includes('/channels/123456789012345678/messages?limit=50'))
    assert.equal((init?.headers as Record<string, string>)?.Authorization, 'Bot dc-bot-token')
    return Response.json([
      {
        id: '1000000000000000020',
        type: 0,
        content: 'Shared via embed',
        timestamp: '2026-12-30T12:00:00.000Z',
        author: { id: 'u1', username: 'maya' },
        embeds: [{ url: 'https://www.figma.com/design/XYZ987/UI-Kit' }],
      },
      {
        id: '1000000000000000005',
        type: 0,
        content: 'Nice shot https://dribbble.com/shots/12345-motion-cards #ui',
        timestamp: '2026-12-30T11:00:00.000Z',
        author: { id: 'u2', username: 'leo' },
      },
    ])
  }

  const captured = await syncDiscordChannels({
    fetchImpl: mockFetch,
    fetchPreview: async (link) => ({ title: `Preview ${link.source}` }),
  })
  assert.equal(captured.length, 2)
  assert.ok(captured.every((item) => item.capturedFrom === 'discord'))
  assert.ok(captured.every((item) => item.collectionHint === 'Design'))
  assert.ok(captured.some((item) => item.key === 'figma:XYZ987'))
  assert.ok(captured.some((item) => item.source === 'Dribbble'))

  const updated = getDiscordConfig().channels.find((ch) => ch.id === '123456789012345678')
  assert.equal(updated?.lastMessageId, '1000000000000000020')
})

test('Universal Capture API supports CORS preflight, enforces auth, and captures links with tags and notes', async (t) => {
  const preflight = captureOptions()
  assert.equal(preflight.status, 204)
  assert.equal(preflight.headers.get('access-control-allow-origin'), '*')

  const token = getCaptureToken(true)
  const endpoint = new URL('https://starlight.test/api/capture')

  // Unauthenticated cross-origin -> 401
  const unauthRes = await capturePost({
    request: new Request(endpoint, {
      method: 'POST',
      headers: { origin: 'https://other.example', 'content-type': 'application/json' },
      body: JSON.stringify({ url: 'https://news.ycombinator.com/item?id=42002001' }),
    }),
    url: endpoint,
  })
  assert.equal(unauthRes.status, 401)

  // Wrong Bearer token -> 401
  const badTokenRes = await capturePost({
    request: new Request(endpoint, {
      method: 'POST',
      headers: {
        origin: 'https://other.example',
        authorization: 'Bearer wrong-token',
        'content-type': 'application/json',
      },
      body: JSON.stringify({ url: 'https://news.ycombinator.com/item?id=42002001' }),
    }),
    url: endpoint,
  })
  assert.equal(badTokenRes.status, 401)

  // Valid Bearer token -> 200 with CORS header and extracted tags/note
  t.mock.method(globalThis, 'fetch', async () =>
    Response.json({
      title: 'Universal Capture Post',
      by: 'builder',
      score: 88,
      descendants: 12,
    }),
  )
  const okRes = await capturePost({
    request: new Request(endpoint, {
      method: 'POST',
      headers: {
        origin: 'https://other.example',
        authorization: `Bearer ${token}`,
        'content-type': 'application/json',
      },
      body: JSON.stringify({
        text: 'Interesting writeup https://news.ycombinator.com/item?id=42002001 #tools #bookmarks',
        note: 'From shortcut',
        capturedFrom: 'shortcut',
      }),
    }),
    url: endpoint,
  })
  assert.equal(okRes.status, 200)
  assert.equal(okRes.headers.get('access-control-allow-origin'), '*')
  const data = (await okRes.json()) as { ok: boolean; captured: number; items: CapturedItem[] }
  assert.equal(data.ok, true)
  assert.equal(data.captured, 1)
  assert.equal(data.items[0].capturedFrom, 'shortcut')
  assert.equal(data.items[0].title, 'Universal Capture Post')
  assert.deepEqual(data.items[0].tags, ['tools', 'bookmarks'])
  assert.equal(data.items[0].note, 'From shortcut Interesting writeup')
})

test('Account syncs (GitHub Stars, Reddit Saved JSON & Atom, YouTube RSS & Data API) and POST /api/sync', async (t) => {
  // 1. GitHub Stars
  const ghItems = await syncGitHubStars({
    username: 'octocat',
    fetchImpl: async (target) => {
      assert.equal(String(target), 'https://api.github.com/users/octocat/starred?per_page=30')
      return Response.json([
        {
          full_name: 'sveltejs/svelte',
          html_url: 'https://github.com/sveltejs/svelte',
          description: 'Cybernetically enhanced web apps',
          language: 'JavaScript',
          stargazers_count: 80000,
          forks_count: 4200,
          topics: ['svelte', 'compiler'],
        },
      ])
    },
  })
  assert.equal(ghItems.length, 1)
  assert.equal(ghItems[0].type, 'Repository')
  assert.equal(ghItems[0].capturedFrom, 'github-stars')
  assert.deepEqual(ghItems[0].repository, { language: 'JavaScript', stars: 80000, forks: 4200 })
  assert.deepEqual(ghItems[0].tags, ['svelte', 'compiler'])

  // 2. Reddit Saved (JSON feed)
  const rdJsonItems = await syncRedditSaved({
    feedUrl: 'https://www.reddit.com/saved.json?feed=abc&user=octo',
    fetchImpl: async () =>
      Response.json({
        data: {
          children: [
            {
              data: {
                title: 'Great Svelte 5 Patterns',
                permalink: '/r/sveltejs/comments/1xyz999/great_svelte_5_patterns/',
                is_self: true,
                subreddit: 'sveltejs',
                author: 'devuser',
                ups: 230,
                num_comments: 45,
                created_utc: 1735500000,
              },
            },
          ],
        },
      }),
  })
  assert.equal(rdJsonItems.length, 1)
  assert.equal(rdJsonItems[0].source, 'Reddit')
  assert.equal(rdJsonItems[0].capturedFrom, 'reddit-saved')
  assert.deepEqual(rdJsonItems[0].tags, ['sveltejs'])
  assert.deepEqual(rdJsonItems[0].meta, {
    subreddit: 'r/sveltejs',
    author: 'u/devuser',
    points: 230,
    comments: 45,
  })

  // 3. Reddit Saved (Atom/RSS feed)
  const rdXmlItems = await syncRedditSaved({
    feedUrl: 'https://www.reddit.com/saved.rss?feed=abc&user=octo',
    fetchImpl: async () =>
      new Response(
        `<?xml version="1.0" encoding="UTF-8"?>
        <feed xmlns="http://www.w3.org/2005/Atom">
          <entry>
            <title>Minimalist Desk Setups</title>
            <link href="https://www.reddit.com/r/battlestations/comments/1desk99/minimalist_desk/"/>
            <category term="battlestations"/>
            <author><name>/u/maker</name></author>
            <updated>2026-12-30T08:00:00Z</updated>
          </entry>
        </feed>`,
        { headers: { 'content-type': 'application/atom+xml' } },
      ),
  })
  assert.equal(rdXmlItems.length, 1)
  assert.equal(rdXmlItems[0].source, 'Reddit')
  assert.equal(rdXmlItems[0].title, 'Minimalist Desk Setups')
  assert.deepEqual(rdXmlItems[0].tags, ['battlestations'])
  assert.equal(rdXmlItems[0].meta?.subreddit, 'r/battlestations')

  // 4. YouTube extractPlaylistId + Atom RSS fallback + Data API v3
  assert.equal(extractPlaylistId('https://www.youtube.com/playlist?list=PL12345_abc'), 'PL12345_abc')
  assert.equal(extractPlaylistId('PL98765-xyz'), 'PL98765-xyz')

  const ytRssItems = await syncYouTubePlaylist({
    playlistId: 'https://www.youtube.com/playlist?list=PL12345_abc',
    fetchImpl: async (target) => {
      assert.equal(String(target), 'https://www.youtube.com/feeds/videos.xml?playlist_id=PL12345_abc')
      return new Response(
        `<feed xmlns:yt="http://www.youtube.com/xml/schemas/2015">
          <entry>
            <yt:videoId>linlz7-Pnvw</yt:videoId>
            <title>Svelte &amp; Motion</title>
            <author><name>Starlight Channel</name></author>
            <published>2026-12-29T12:00:00Z</published>
          </entry>
        </feed>`,
        { headers: { 'content-type': 'application/atom+xml' } },
      )
    },
  })
  assert.equal(ytRssItems.length, 1)
  assert.equal(ytRssItems[0].source, 'YouTube')
  assert.equal(ytRssItems[0].title, 'Svelte & Motion')
  assert.equal(ytRssItems[0].capturedFrom, 'youtube-sync')

  const ytApiItems = await syncYouTubePlaylist({
    playlistId: 'PL12345_abc',
    apiKey: 'yt-api-key',
    fetchImpl: async (target) => {
      assert.ok(String(target).startsWith('https://www.googleapis.com/youtube/v3/playlistItems?'))
      assert.ok(String(target).includes('key=yt-api-key'))
      return Response.json({
        items: [
          {
            snippet: {
              title: 'API Synced Talk',
              videoOwnerChannelTitle: 'Svelte Society',
              publishedAt: '2026-12-30T00:00:00Z',
              resourceId: { videoId: 'w7i4amO_zaE' },
            },
          },
        ],
      })
    },
  })
  assert.equal(ytApiItems.length, 1)
  assert.equal(ytApiItems[0].title, 'API Synced Talk')
  assert.equal(ytApiItems[0].description, 'Svelte Society')

  // 5. POST /api/sync route handler
  saveSyncConfig({ githubUsername: 'octocat' })
  t.mock.method(globalThis, 'fetch', async () =>
    Response.json([
      {
        full_name: 'vitejs/vite',
        html_url: 'https://github.com/vitejs/vite',
        description: 'Next generation frontend tooling',
        language: 'TypeScript',
        stargazers_count: 70000,
        forks_count: 6400,
        topics: ['vite'],
      },
    ]),
  )
  const syncUrl = new URL('https://starlight.test/api/sync')
  assert.equal(
    (
      await syncPost({
        request: new Request(syncUrl, {
          method: 'POST',
          headers: { origin: 'https://evil.example', 'content-type': 'application/json' },
          body: JSON.stringify({ provider: 'github' }),
        }),
        url: syncUrl,
      })
    ).status,
    403,
  )
  const syncRes = await syncPost({
    request: new Request(syncUrl, {
      method: 'POST',
      headers: { origin: syncUrl.origin, 'content-type': 'application/json' },
      body: JSON.stringify({ provider: 'github', collection: 'Development' }),
    }),
    url: syncUrl,
  })
  assert.equal(syncRes.status, 200)
  const syncData = (await syncRes.json()) as { ok: boolean; count: number; items: CapturedItem[] }
  assert.equal(syncData.ok, true)
  assert.equal(syncData.count, 1)
  assert.equal(syncData.items[0].collectionHint, 'Development')
})

test('parseBookmarksHtml parses nested folders, skips root bar, decodes entities, preserves ADD_DATE, drops invalid and dedupes', () => {
  const html = `<!DOCTYPE NETSCAPE-Bookmark-file-1>
  <DL><p>
    <DT><H3>Bookmarks bar</H3>
    <DL><p>
      <DT><A HREF="https://example.com/root-link" ADD_DATE="1700000000">Root &amp; Home</A>
      <DT><H3>Engineering</H3>
      <DL><p>
        <DT><A HREF="https://github.com/sveltejs/kit" ADD_DATE="1700000100">SvelteKit &lt;Docs&gt;</A>
        <DT><A HREF="https://github.com/sveltejs/kit?utm_source=chrome" ADD_DATE="1700000200">Duplicate SvelteKit</A>
        <DT><A HREF="http://127.0.0.1/local" ADD_DATE="1700000300">Invalid Local</A>
        <DT><A HREF="javascript:alert(1)">Bookmarklet</A>
      </DL><p>
    </DL><p>
  </DL><p>`

  const parsed = parseBookmarksHtml(html)
  assert.equal(parsed.length, 2)

  assert.equal(parsed[0].url, 'https://example.com/root-link')
  assert.equal(parsed[0].title, 'Root & Home')
  assert.equal(parsed[0].collectionHint, undefined)
  assert.equal(parsed[0].addedAt, 1700000000 * 1000)

  assert.equal(parsed[1].url, 'https://github.com/sveltejs/kit')
  assert.equal(parsed[1].title, 'SvelteKit <Docs>')
  assert.equal(parsed[1].collectionHint, 'Engineering')
  assert.equal(parsed[1].addedAt, 1700000100 * 1000)
})
