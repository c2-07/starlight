import { createHash } from 'node:crypto'
import { existsSync, mkdirSync, readFileSync, renameSync, writeFileSync } from 'node:fs'
import { dirname, join, resolve } from 'node:path'
import { assertSafePublicUrl } from './ssrf.ts'

export const MAX_BYTES = 5 * 1024 * 1024

const FILENAME_RE = /^[a-f0-9]{16,64}\.(jpg|jpeg|png|webp|gif|avif)$/
const EXTENSIONS = ['jpg', 'jpeg', 'png', 'webp', 'gif', 'avif'] as const

const CONTENT_TYPE_TO_EXT: Record<string, (typeof EXTENSIONS)[number]> = {
  'image/jpeg': 'jpg',
  'image/jpg': 'jpg',
  'image/png': 'png',
  'image/webp': 'webp',
  'image/gif': 'gif',
  'image/avif': 'avif',
}

const EXT_TO_CONTENT_TYPE: Record<string, string> = {
  jpg: 'image/jpeg',
  jpeg: 'image/jpeg',
  png: 'image/png',
  webp: 'image/webp',
  gif: 'image/gif',
  avif: 'image/avif',
}

export function mediaDir(): string {
  return resolve(process.env.STARLIGHT_MEDIA_DIR || '.starlight/media')
}

export async function cacheExternalImage(imageUrl: string, signal?: AbortSignal): Promise<string | null> {
  if (typeof imageUrl !== 'string' || !imageUrl || !URL.canParse(imageUrl)) return null
  let current: URL
  try {
    current = new URL(imageUrl)
  } catch {
    return null
  }
  if (current.protocol !== 'https:' || current.port || current.username || current.password) return null

  try {
    await assertSafePublicUrl(current)
  } catch {
    return null
  }

  const hash = createHash('sha256').update(imageUrl).digest('hex').slice(0, 32)
  const dir = mediaDir()

  for (const ext of EXTENSIONS) {
    const filename = `${hash}.${ext}`
    if (existsSync(join(dir, filename))) {
      return `/api/media/${filename}`
    }
  }

  try {
    let res: Response | null = null
    for (let hops = 0; hops <= 2; hops++) {
      res = await fetch(current.href, { redirect: 'manual', signal })
      if (res.status >= 300 && res.status < 400 && hops < 2 && res.headers.has('location')) {
        const location = res.headers.get('location') || ''
        await res.body?.cancel()
        const next = new URL(location, current)
        if (next.protocol !== 'https:' || next.port || next.username || next.password) return null
        await assertSafePublicUrl(next)
        current = next
        res = null
        continue
      }
      break
    }

    if (!res || !res.ok || !res.body) {
      await res?.body?.cancel()
      return null
    }

    const rawContentType = (res.headers.get('content-type') || '').split(';')[0].trim().toLowerCase()
    const ext = CONTENT_TYPE_TO_EXT[rawContentType]
    if (!ext) {
      await res.body.cancel()
      return null
    }

    const contentLength = Number(res.headers.get('content-length') || '0')
    if (Number.isFinite(contentLength) && contentLength > MAX_BYTES) {
      await res.body.cancel()
      return null
    }

    const chunks: Uint8Array[] = []
    let total = 0
    const reader = res.body.getReader()
    try {
      while (true) {
        const { done, value } = await reader.read()
        if (done) break
        if (!value || !value.byteLength) continue
        total += value.byteLength
        if (total > MAX_BYTES) {
          await reader.cancel()
          return null
        }
        chunks.push(value)
      }
    } finally {
      reader.releaseLock()
    }

    if (total === 0) return null

    const body = Buffer.concat(chunks, total)
    const filename = `${hash}.${ext}`
    const finalPath = join(dir, filename)
    mkdirSync(dir, { recursive: true })
    const temp = `${finalPath}.${process.pid}.${Date.now()}.tmp`
    writeFileSync(temp, body)
    renameSync(temp, finalPath)
    return `/api/media/${filename}`
  } catch {
    return null
  }
}

export function readCachedMedia(filename: string): { body: Buffer; contentType: string } | null {
  if (!FILENAME_RE.test(filename)) return null
  const dir = mediaDir()
  const filePath = resolve(dir, filename)
  if (dirname(filePath) !== dir) return null
  const ext = filename.split('.').at(-1) || ''
  const contentType = EXT_TO_CONTENT_TYPE[ext]
  if (!contentType) return null
  try {
    const body = readFileSync(filePath)
    return { body, contentType }
  } catch {
    return null
  }
}
