import { json } from '@sveltejs/kit'
import { parseLink } from '../../../lib/library.ts'
import { fetchPreview } from '../../../lib/server/preview.ts'

export async function POST({ request, url }: { request: Request; url: URL }): Promise<Response> {
  const reply = (data: unknown, status = 200): Response =>
    json(data, { status, headers: { 'cache-control': 'no-store' } })
  if (
    request.headers.get('origin') !== url.origin ||
    !request.headers.get('content-type')?.startsWith('text/plain')
  ) {
    return reply({}, 403)
  }
  if (!request.body) return reply({}, 400)
  try {
    let value = ''
    for await (const chunk of request.body.pipeThrough(new TextDecoderStream())) {
      value += chunk
      if (value.length > 4096) return reply({}, 413)
    }
    const link = parseLink(value)
    if (!link) return reply({}, 400)
    return reply(await fetchPreview(link, AbortSignal.timeout(8000)))
  } catch {
    return reply({})
  }
}
