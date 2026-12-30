import { json } from '@sveltejs/kit'
import { getAppSecret, getVerifyToken } from '../../../../lib/server/instagram-auth.ts'
import {
  processInstagramWebhook,
  safeTokenEqual,
  verifyWebhookSignature,
  type InstagramWebhookPayload,
} from '../../../../lib/server/instagram-dm.ts'

const MAX_BODY_BYTES = 262144

export async function GET({ url }: { url: URL }): Promise<Response> {
  const mode = url.searchParams.get('hub.mode')
  const token = url.searchParams.get('hub.verify_token')
  const challenge = url.searchParams.get('hub.challenge')
  const expected = getVerifyToken(false)

  if (mode === 'subscribe' && expected && challenge && safeTokenEqual(token, expected)) {
    return new Response(challenge, {
      status: 200,
      headers: { 'content-type': 'text/plain; charset=utf-8', 'cache-control': 'no-store' },
    })
  }
  return new Response('Forbidden', { status: 403, headers: { 'cache-control': 'no-store' } })
}

export async function POST({ request }: { request: Request }): Promise<Response> {
  const reply = (data: unknown, status = 200): Response =>
    json(data, { status, headers: { 'cache-control': 'no-store' } })
  if (!request.body) return reply({ error: 'Empty payload' }, 400)

  let raw = ''
  try {
    for await (const chunk of request.body.pipeThrough(new TextDecoderStream())) {
      raw += chunk
      if (raw.length > MAX_BODY_BYTES) return reply({ error: 'Payload too large' }, 413)
    }
  } catch {
    return reply({ error: 'Invalid body' }, 400)
  }

  const appSecret = getAppSecret()
  if (appSecret) {
    const signature = request.headers.get('x-hub-signature-256') || ''
    if (!verifyWebhookSignature(raw, signature, appSecret)) {
      return reply({ error: 'Invalid signature' }, 401)
    }
  }

  let payload: InstagramWebhookPayload | InstagramWebhookPayload[]
  try {
    payload = JSON.parse(raw) as InstagramWebhookPayload | InstagramWebhookPayload[]
  } catch {
    return reply({ error: 'Invalid JSON' }, 400)
  }

  const list = Array.isArray(payload) ? payload : [payload]
  if (!list.some((item) => item?.object === 'instagram')) {
    return reply({ received: false, ignored: true }, 404)
  }

  try {
    const captured = await processInstagramWebhook(payload)
    return reply({ received: true, captured: captured.length })
  } catch {
    return reply({ received: true, captured: 0 })
  }
}
