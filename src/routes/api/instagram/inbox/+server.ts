import { json } from '@sveltejs/kit'
import { parseLink } from '../../../../lib/library.ts'
import { ackCaptured, getWebhookConfig, listCaptured } from '../../../../lib/server/instagram-inbox.ts'
import {
  clearStoredAccount,
  connectWithAccessToken,
  getStoredAccount,
  refreshStoredToken,
  saveStoredAccount,
  saveStoredAppConfig,
  subscribeAccountToMessages,
} from '../../../../lib/server/instagram-auth.ts'
import {
  processInstagramWebhook,
  syncInstagramConversations,
  type InstagramWebhookPayload,
} from '../../../../lib/server/instagram-dm.ts'

export async function GET(): Promise<Response> {
  return json(
    { items: listCaptured(), config: getWebhookConfig() },
    { headers: { 'cache-control': 'no-store' } },
  )
}

interface InboxPostBody {
  action?: string
  ids?: unknown
  url?: unknown
  note?: unknown
  token?: unknown
  appId?: unknown
  appSecret?: unknown
}

export async function POST({ request, url }: { request: Request; url: URL }): Promise<Response> {
  const reply = (data: unknown, status = 200): Response =>
    json(data, { status, headers: { 'cache-control': 'no-store' } })
  if (request.headers.get('origin') !== url.origin) return reply({ error: 'Forbidden' }, 403)

  let body: InboxPostBody
  try {
    body = (await request.json()) as InboxPostBody
  } catch {
    return reply({ error: 'Invalid JSON' }, 400)
  }

  if (body?.action === 'ack') {
    const ids = Array.isArray(body.ids) ? body.ids.filter((id): id is string => typeof id === 'string') : []
    return reply({ ok: true, removed: ackCaptured(ids) })
  }

  if (body?.action === 'connect_token') {
    const token = typeof body.token === 'string' ? body.token.trim() : ''
    try {
      await connectWithAccessToken(token)
      return reply({ ok: true, config: getWebhookConfig() })
    } catch (err) {
      const message = err instanceof Error ? err.message : 'Could not connect Instagram account.'
      return reply({ error: message }, 400)
    }
  }

  if (body?.action === 'save_app') {
    const appId = typeof body.appId === 'string' ? body.appId.trim() : ''
    const appSecret = typeof body.appSecret === 'string' ? body.appSecret.trim() : ''
    if (!appId) return reply({ error: 'Enter your Instagram App ID.' }, 400)
    saveStoredAppConfig({ appId, ...(appSecret && { appSecret }) })
    return reply({ ok: true, config: getWebhookConfig() })
  }

  if (body?.action === 'sync_dms') {
    try {
      const items = await syncInstagramConversations()
      return reply({ ok: true, items, config: getWebhookConfig() })
    } catch (err) {
      const message = err instanceof Error ? err.message : 'Could not sync Instagram messages.'
      return reply({ error: message }, 400)
    }
  }

  if (body?.action === 'refresh_token') {
    const refreshed = await refreshStoredToken()
    if (!refreshed) return reply({ error: 'Could not refresh Instagram access token.' }, 400)
    return reply({ ok: true, config: getWebhookConfig() })
  }

  if (body?.action === 'resubscribe') {
    const stored = getStoredAccount()
    if (!stored) return reply({ error: 'No connected Instagram account.' }, 400)
    const subscribed = await subscribeAccountToMessages(stored.userId, stored.accessToken)
    saveStoredAccount({ ...stored, subscribed })
    return reply({ ok: subscribed, config: getWebhookConfig() })
  }

  if (body?.action === 'disconnect') {
    clearStoredAccount()
    return reply({ ok: true, config: getWebhookConfig() })
  }

  if (body?.action === 'simulate') {
    const rawUrl = typeof body.url === 'string' ? body.url.trim() : ''
    const link = parseLink(rawUrl)
    if (!link) return reply({ error: 'Enter a supported Instagram, YouTube, GitHub, Notion or Medium link.' }, 400)
    const note = typeof body.note === 'string' ? body.note.trim().slice(0, 500) : ''
    const attachmentType = link.source === 'Instagram' && link.type === 'Reel' ? 'ig_reel' : 'share'
    const simulatedPayload: InstagramWebhookPayload = {
      object: 'instagram',
      entry: [
        {
          id: 'business-account',
          time: Date.now(),
          messaging: [
            {
              sender: { id: 'test-sender' },
              recipient: { id: 'business-account' },
              timestamp: Date.now(),
              message: {
                mid: `sim_${crypto.randomUUID()}`,
                text: note || undefined,
                attachments: [
                  {
                    type: attachmentType,
                    payload: { url: link.url },
                  },
                ],
              },
            },
          ],
        },
      ],
    }
    const items = await processInstagramWebhook(simulatedPayload, { token: '', autoReply: false })
    return reply({ ok: true, items })
  }

  return reply({ error: 'Unknown action' }, 400)
}
