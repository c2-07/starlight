import { json } from '@sveltejs/kit'
import { readServerLibrary, writeServerLibrary } from '../../../lib/server/library-store.ts'
import type { Library } from '../../../lib/types.ts'

const MAX_BODY_BYTES = 15 * 1024 * 1024

export async function GET(): Promise<Response> {
  return json({ library: readServerLibrary() }, { headers: { 'cache-control': 'no-store' } })
}

export async function PUT({ request, url }: { request: Request; url: URL }): Promise<Response> {
  const reply = (data: unknown, status = 200): Response =>
    json(data, { status, headers: { 'cache-control': 'no-store' } })

  if (request.headers.get('origin') !== url.origin) {
    return reply({ error: 'Forbidden' }, 403)
  }

  const contentLength = Number(request.headers.get('content-length') || '0')
  if (Number.isFinite(contentLength) && contentLength > MAX_BODY_BYTES) {
    return reply({ error: 'Payload too large' }, 413)
  }

  if (!request.body) {
    return reply({ error: 'Missing body' }, 400)
  }

  const chunks: Uint8Array[] = []
  let total = 0
  const reader = request.body.getReader()
  try {
    while (true) {
      const { done, value } = await reader.read()
      if (done) break
      if (!value || !value.byteLength) continue
      total += value.byteLength
      if (total > MAX_BODY_BYTES) {
        await reader.cancel()
        return reply({ error: 'Payload too large' }, 413)
      }
      chunks.push(value)
    }
  } finally {
    reader.releaseLock()
  }

  let parsed: unknown
  try {
    parsed = JSON.parse(Buffer.concat(chunks, total).toString('utf8'))
  } catch {
    return reply({ error: 'Invalid JSON' }, 400)
  }

  if (
    !parsed ||
    typeof parsed !== 'object' ||
    !Array.isArray((parsed as Library).pins) ||
    !Array.isArray((parsed as Library).collections) ||
    !(parsed as Library).settings ||
    typeof (parsed as Library).settings !== 'object'
  ) {
    return reply({ error: 'Invalid library payload' }, 400)
  }

  const saved = writeServerLibrary(parsed as Library)
  return reply({ ok: true, updatedAt: saved.updatedAt })
}
