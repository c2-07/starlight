import { readCachedMedia } from '../../../../lib/server/media-cache.ts'

export async function GET({ params }: { params: { file?: string } }): Promise<Response> {
  const media = readCachedMedia(params.file || '')
  if (!media) {
    return new Response('Not found', { status: 404 })
  }
  return new Response(new Uint8Array(media.body), {
    headers: {
      'content-type': media.contentType,
      'cache-control': 'public, max-age=31536000, immutable',
      'x-content-type-options': 'nosniff',
    },
  })
}
