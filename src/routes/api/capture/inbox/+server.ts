import { json } from '@sveltejs/kit'
import { ackCaptured, listCaptured } from '../../../../lib/server/capture-inbox.ts'

export async function GET(): Promise<Response> {
  return json({ items: listCaptured() }, { headers: { 'cache-control': 'no-store' } })
}

interface InboxPostBody {
  action?: string
  ids?: unknown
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

  return reply({ error: 'Unknown action' }, 400)
}
