import { json } from '@sveltejs/kit'
import { cacheExternalImage } from '../../../../lib/server/media-cache.ts'

export async function POST({ request, url }: { request: Request; url: URL }): Promise<Response> {
  const reply = (data: unknown, status = 200): Response =>
    json(data, { status, headers: { 'cache-control': 'no-store' } })
  if (request.headers.get('origin') !== url.origin) {
    return reply({ error: 'Forbidden' }, 403)
  }
  let body: unknown
  try {
    body = await request.json()
  } catch {
    return reply({ error: 'Invalid JSON' }, 400)
  }
  const target =
    body && typeof body === 'object' && 'url' in body && typeof (body as { url?: unknown }).url === 'string'
      ? (body as { url: string }).url.trim()
      : ''
  if (!target) return reply({ error: 'Missing url' }, 400)
  const cachedImage = await cacheExternalImage(target, AbortSignal.timeout(9000))
  return reply({ cachedImage })
}
