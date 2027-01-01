import { json } from '@sveltejs/kit'
import { parseLink } from '../../../lib/library.ts'
import type { CapturedItem, CaptureSource, ParsedLink, PreviewMetadata } from '../../../lib/types.ts'
import { addCaptured } from '../../../lib/server/capture-inbox.ts'
import { getCaptureToken, safeSecretEqual } from '../../../lib/server/integrations-store.ts'
import { fetchPreview } from '../../../lib/server/preview.ts'

const URL_RE = /(?:https?:\/\/|www\.)[^\s<>"{}|\\^`[\]]+/gi
const HASHTAG_RE = /(?:^|(?<=\s))#([a-z0-9][a-z0-9_-]{0,48})/gi

const ALLOWED_CAPTURE_SOURCES = new Set<CaptureSource>([
  'instagram-dm',
  'telegram',
  'discord',
  'extension',
  'shortcut',
  'github-stars',
  'reddit-saved',
  'youtube-sync',
  'api',
])

const corsHeaders: Record<string, string> = {
  'access-control-allow-origin': '*',
  'access-control-allow-headers': 'authorization, content-type',
  'access-control-allow-methods': 'POST, OPTIONS',
  'cache-control': 'no-store',
}

function cleanMatchedUrl(raw: string): string {
  return raw.replace(/[),.;!?]+$/, '')
}

export function OPTIONS(): Response {
  return new Response(null, { status: 204, headers: corsHeaders })
}

interface CaptureBody {
  url?: unknown
  text?: unknown
  title?: unknown
  note?: unknown
  tags?: unknown
  collection?: unknown
  capturedFrom?: unknown
  sender?: unknown
}

export async function POST({ request, url }: { request: Request; url: URL }): Promise<Response> {
  const reply = (data: unknown, status = 200): Response => json(data, { status, headers: corsHeaders })

  const sameOrigin = request.headers.get('origin') === url.origin
  const authHeader = request.headers.get('authorization') || ''
  const bearer = authHeader.toLowerCase().startsWith('bearer ') ? authHeader.slice(7).trim() : ''
  const queryToken = url.searchParams.get('token')?.trim() || ''
  const providedToken = bearer || queryToken
  const expectedToken = getCaptureToken(true)

  if (!sameOrigin && !safeSecretEqual(providedToken, expectedToken)) {
    return reply({ error: 'Unauthorized' }, 401)
  }

  let body: CaptureBody
  try {
    body = (await request.json()) as CaptureBody
  } catch {
    return reply({ error: 'Invalid JSON' }, 400)
  }

  const links: ParsedLink[] = []
  const seenKeys = new Set<string>()
  const pushLink = (raw: string): boolean => {
    const link = parseLink(cleanMatchedUrl(raw.trim()))
    if (!link) return false
    if (!seenKeys.has(link.key)) {
      seenKeys.add(link.key)
      links.push(link)
    }
    return true
  }

  if (typeof body.url === 'string' && body.url.trim()) {
    pushLink(body.url)
  }

  const tags: string[] = []
  const seenTags = new Set<string>()
  const pushTag = (raw: string): void => {
    const clean = raw.trim().replace(/^#/, '')
    if (!clean) return
    const lower = clean.toLowerCase()
    if (!seenTags.has(lower)) {
      seenTags.add(lower)
      tags.push(clean)
    }
  }

  if (Array.isArray(body.tags)) {
    for (const t of body.tags) {
      if (typeof t === 'string') pushTag(t)
    }
  } else if (typeof body.tags === 'string') {
    for (const t of body.tags.split(',')) pushTag(t)
  }

  let remainingText = typeof body.text === 'string' ? body.text : ''
  if (remainingText) {
    for (const match of remainingText.matchAll(URL_RE)) {
      if (pushLink(match[0])) {
        remainingText = remainingText.replace(match[0], ' ')
      }
    }
    remainingText = remainingText
      .replace(HASHTAG_RE, (_, tag: string) => {
        pushTag(tag)
        return ' '
      })
      .replace(/\s+/g, ' ')
      .trim()
  }

  let explicitNote = typeof body.note === 'string' ? body.note : ''
  if (explicitNote) {
    explicitNote = explicitNote
      .replace(HASHTAG_RE, (_, tag: string) => {
        pushTag(tag)
        return ' '
      })
      .replace(/\s+/g, ' ')
      .trim()
  }

  if (!links.length) {
    return reply({ error: 'No valid public link found.' }, 400)
  }

  const note = [explicitNote, remainingText].filter(Boolean).join(' ').replace(/\s+/g, ' ').trim().slice(0, 5000)
  const customTitle = typeof body.title === 'string' ? body.title.trim().slice(0, 250) : ''
  const collection = typeof body.collection === 'string' ? body.collection.trim().slice(0, 120) : ''
  const sender = typeof body.sender === 'string' ? body.sender.trim().slice(0, 120) : ''
  const rawSource = typeof body.capturedFrom === 'string' ? body.capturedFrom.trim() : ''
  const capturedFrom: CaptureSource = ALLOWED_CAPTURE_SOURCES.has(rawSource as CaptureSource)
    ? (rawSource as CaptureSource)
    : 'api'

  const batch = links.slice(0, 10)
  const items: CapturedItem[] = []
  const now = Date.now()

  for (const link of batch) {
    const preview = await fetchPreview(link, AbortSignal.timeout(7000)).catch((): PreviewMetadata => ({}))
    const image = preview.image || link.image
    const title = (batch.length === 1 && customTitle) || preview.title || link.title
    items.push({
      id: crypto.randomUUID(),
      ...link,
      title,
      ...(preview.description && { description: preview.description }),
      ...(image && { image }),
      ...(preview.repository && { repository: preview.repository }),
      ...(preview.meta && { meta: preview.meta }),
      limited: !customTitle && !preview.title && !image && !preview.meta && !preview.repository,
      note,
      ...(tags.length && { tags }),
      ...(collection && { collectionHint: collection }),
      ...(sender && { sender }),
      capturedFrom,
      receivedAt: now,
    })
  }

  const added = addCaptured(items)
  return reply({ ok: true, captured: added.length, items: added })
}
