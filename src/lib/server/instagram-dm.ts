import { createHmac, timingSafeEqual } from 'node:crypto'
import { parseLink } from '../library.ts'
import type { CapturedItem, ParsedLink, PreviewMetadata } from '../types.ts'
import { fetchPreview, validImageUrl } from './preview.ts'
import { addCaptured } from './instagram-inbox.ts'
import { getActiveInstagramAuth, INSTAGRAM_API_VERSION } from './instagram-auth.ts'

const URL_RE =
  /(?:https?:\/\/|www\.|(?:^|(?<=\s))(?:(?:m\.)?instagram\.com|instagr\.am|youtu\.be|(?:m\.|music\.)?youtube\.com|github\.com|gist\.github\.com|medium\.com|notion\.(?:so|com|site)|x\.com|twitter\.com|bsky\.app|(?:old\.|m\.)?reddit\.com|redd\.it|news\.ycombinator\.com|substack\.com|open\.spotify\.com|figma\.com|dribbble\.com|pinterest\.com|pin\.it|letterboxd\.com|boxd\.it|goodreads\.com|arxiv\.org|npmjs\.com|discord\.(?:com|gg))\/)[^\s<>"{}|\\^`[\]]+/gi
const SHARE_TYPES = new Set([
  'ig_reel',
  'share',
  'ig_post',
  'media_share',
  'reel',
  'post',
  'story_mention',
  'story',
  'ig_story',
  'media',
  'video',
  'image',
  'template',
])
const senderCache = new Map<string, string>()

export interface WebhookAttachment {
  type?: string
  payload?: {
    url?: string
    title?: string
    reel_video_id?: string | number
    ig_post_media_id?: string | number
    id?: string | number
    thumbnail_url?: string
    image_url?: string
  }
}

export interface WebhookMessagingEvent {
  sender?: { id?: string }
  recipient?: { id?: string }
  timestamp?: number
  message?: {
    mid?: string
    is_echo?: boolean
    is_self?: boolean
    is_deleted?: boolean
    text?: string
    attachments?: WebhookAttachment[]
  }
}

export interface InstagramWebhookPayload {
  object?: string
  entry?: Array<{
    id?: string
    time?: number
    messaging?: WebhookMessagingEvent[]
  }>
}

export interface MessageCandidate {
  mid: string
  senderId: string
  recipientId: string
  timestamp: number
  note: string
  link: ParsedLink | null
  mediaId: string
  fallbackTitle: string
  fallbackImage: string | null
  attachmentType: string
  senderUsername?: string
}

export interface ProcessWebhookOptions {
  token?: string
  igId?: string
  autoReply?: boolean
  fetchPreview?: (link: ParsedLink, signal: AbortSignal) => Promise<PreviewMetadata>
  signal?: AbortSignal
}

export function verifyWebhookSignature(rawBody: string, signatureHeader: string, appSecret: string): boolean {
  if (!appSecret || !signatureHeader || typeof rawBody !== 'string') return false
  if (!signatureHeader.startsWith('sha256=')) return false
  const expected = 'sha256=' + createHmac('sha256', appSecret).update(rawBody, 'utf8').digest('hex')
  const a = Buffer.from(expected, 'utf8')
  const b = Buffer.from(signatureHeader, 'utf8')
  return a.length === b.length && timingSafeEqual(a, b)
}

export function safeTokenEqual(a: string | null | undefined, b: string | null | undefined): boolean {
  if (typeof a !== 'string' || typeof b !== 'string' || !a || !b) return false
  const left = Buffer.from(a, 'utf8')
  const right = Buffer.from(b, 'utf8')
  return left.length === right.length && timingSafeEqual(left, right)
}

function cleanMatchedUrl(raw: string): string {
  return raw.replace(/[),.;!?]+$/, '')
}

function isMetaCdnUrl(rawUrl: string): boolean {
  if (!rawUrl) return false
  try {
    const u = new URL(/^[a-z]+:/i.test(rawUrl) ? rawUrl : `https://${rawUrl}`)
    const host = u.hostname.toLowerCase()
    if (
      host === 'lookaside.fbsbx.com' ||
      host === 'fbsbx.com' ||
      host.endsWith('.fbsbx.com') ||
      host === 'fbcdn.net' ||
      host.endsWith('.fbcdn.net') ||
      /^scontent[^.]*\.cdninstagram\.com$/i.test(host) ||
      host === 'cdninstagram.com' ||
      host.endsWith('.cdninstagram.com') ||
      u.pathname.includes('/ig_messaging_cdn/')
    ) {
      return true
    }
    return false
  } catch {
    return false
  }
}

export function extractLinksFromText(text: string): { links: ParsedLink[]; note: string } {
  if (typeof text !== 'string' || !text.trim()) return { links: [], note: '' }
  const links: ParsedLink[] = []
  const seen = new Set<string>()
  const matches = [...text.matchAll(URL_RE)]
  let remaining = text
  for (const match of matches) {
    const cleaned = cleanMatchedUrl(match[0])
    if (isMetaCdnUrl(cleaned)) continue
    const link = parseLink(cleaned)
    if (link && !seen.has(link.key)) {
      seen.add(link.key)
      links.push(link)
      remaining = remaining.replace(match[0], ' ')
    }
  }
  const note = remaining.replace(/\s+/g, ' ').trim().slice(0, 5000)
  return { links, note }
}

export function extractInstagramMessages(
  input: InstagramWebhookPayload | InstagramWebhookPayload[] | null | undefined,
): MessageCandidate[] {
  const payloads = Array.isArray(input) ? input : input ? [input] : []
  const candidates: MessageCandidate[] = []

  for (const payload of payloads) {
    if (!payload || payload.object !== 'instagram' || !Array.isArray(payload.entry)) continue

    for (const entry of payload.entry) {
      const events = Array.isArray(entry?.messaging) ? entry.messaging : []
      for (const event of events) {
        const message = event?.message
        // Allow self-messaging (`is_self: true`) where a business account messages itself to save links.
        if (!message || message.is_deleted || (message.is_echo && !message.is_self)) continue

        const senderId = String(event?.sender?.id || '')
        const recipientId = String(event?.recipient?.id || entry?.id || '')
        const mid = String(message.mid || '')
        const timestamp = Number(event?.timestamp) || Date.now()
        const { links: textLinks, note } = extractLinksFromText(message.text || '')
        const seen = new Set<string>()

        const pushCandidate = (
          candidate: Pick<MessageCandidate, 'link' | 'mediaId' | 'fallbackTitle' | 'fallbackImage' | 'attachmentType'>,
        ): void => {
          const dedupeKey = candidate.link?.key || (candidate.mediaId ? `ig-media:${candidate.mediaId}` : '')
          if (!dedupeKey || seen.has(dedupeKey)) return
          seen.add(dedupeKey)
          candidates.push({
            mid,
            senderId,
            recipientId,
            timestamp,
            note,
            ...candidate,
          })
        }

        const attachments = Array.isArray(message.attachments) ? message.attachments : []
        for (const attachment of attachments) {
          const kind = String(attachment?.type || '').toLowerCase()
          if (!SHARE_TYPES.has(kind)) continue
          const data = attachment?.payload || {}
          const rawUrl = typeof data.url === 'string' ? data.url.trim() : ''
          const direct = rawUrl && !isMetaCdnUrl(rawUrl) ? parseLink(rawUrl) : null
          let mediaId = String(data.reel_video_id || data.ig_post_media_id || data.id || '').trim()
          if (!mediaId && rawUrl && URL.canParse(rawUrl)) {
            const parsedUrl = new URL(rawUrl)
            if (parsedUrl.hostname.endsWith('fbsbx.com')) {
              mediaId = (parsedUrl.searchParams.get('asset_id') || '').trim()
            }
          }
          const fallbackTitle = typeof data.title === 'string' ? data.title.trim().slice(0, 250) : ''
          const fallbackImage = validImageUrl(data.thumbnail_url || data.image_url || '')

          if (direct) {
            pushCandidate({ link: direct, mediaId, fallbackTitle, fallbackImage, attachmentType: kind })
            continue
          }

          const fromTitle = extractLinksFromText(fallbackTitle)
          if (fromTitle.links.length) {
            for (const link of fromTitle.links) {
              pushCandidate({ link, mediaId, fallbackTitle: fromTitle.note, fallbackImage, attachmentType: kind })
            }
            continue
          }

          if (mediaId) {
            pushCandidate({
              link: null,
              mediaId,
              fallbackTitle,
              fallbackImage,
              attachmentType: kind,
            })
          }
        }

        for (const link of textLinks) {
          pushCandidate({ link, mediaId: '', fallbackTitle: '', fallbackImage: null, attachmentType: 'text' })
        }
      }
    }
  }

  return candidates
}

interface GraphMediaResponse {
  caption?: string
  media_type?: string
  media_url?: string
  thumbnail_url?: string
  permalink?: string
  username?: string
}

interface ResolvedGraphMedia {
  link: ParsedLink | null
  title: string
  description: string
  image: string | null
}

async function resolveMediaById(
  mediaId: string,
  token: string,
  signal: AbortSignal,
): Promise<ResolvedGraphMedia | null> {
  if (!mediaId || !token) return null
  const fields = 'id,caption,media_type,media_url,thumbnail_url,permalink,username'
  const endpoint = `https://graph.instagram.com/${INSTAGRAM_API_VERSION}/${encodeURIComponent(mediaId)}?fields=${fields}&access_token=${encodeURIComponent(token)}`
  const res = await fetch(endpoint, {
    headers: { Authorization: `Bearer ${token}` },
    signal,
    redirect: 'error',
  })
  if (!res.ok) {
    await res.body?.cancel()
    return null
  }
  const data = (await res.json()) as GraphMediaResponse
  const link = data.permalink ? parseLink(data.permalink) : null
  const image = validImageUrl(data.thumbnail_url || (data.media_type === 'IMAGE' ? data.media_url : ''))
  return {
    link,
    title: data.caption ? data.caption.split('\n')[0].trim().slice(0, 250) : '',
    description: [data.username ? `@${data.username}` : '', data.caption || ''].filter(Boolean).join(' · ').slice(0, 800),
    image,
  }
}

async function resolveSenderUsername(senderId: string, token: string, signal: AbortSignal): Promise<string> {
  if (!senderId || !token) return ''
  const cached = senderCache.get(senderId)
  if (cached !== undefined) return cached
  try {
    const endpoint = `https://graph.instagram.com/${INSTAGRAM_API_VERSION}/${encodeURIComponent(senderId)}?fields=username&access_token=${encodeURIComponent(token)}`
    const res = await fetch(endpoint, {
      headers: { Authorization: `Bearer ${token}` },
      signal,
      redirect: 'error',
    })
    if (!res.ok) {
      await res.body?.cancel()
      return ''
    }
    const data = (await res.json()) as { username?: string }
    const username = typeof data.username === 'string' ? data.username.trim() : ''
    if (username) {
      if (senderCache.size > 500) senderCache.clear()
      senderCache.set(senderId, username)
    }
    return username
  } catch {
    return ''
  }
}

async function sendConfirmationReply(
  igId: string,
  recipientId: string,
  capturedItems: CapturedItem[],
  token: string,
  signal: AbortSignal,
): Promise<void> {
  if (!recipientId || !token || !capturedItems.length) return
  const label =
    capturedItems.length === 1
      ? `Saved to Starlight: ${capturedItems[0].title}`
      : `Saved ${capturedItems.length} links to Starlight.`
  const target = igId ? encodeURIComponent(igId) : 'me'
  try {
    const res = await fetch(`https://graph.instagram.com/${INSTAGRAM_API_VERSION}/${target}/messages`, {
      method: 'POST',
      headers: {
        Authorization: `Bearer ${token}`,
        'content-type': 'application/json',
      },
      body: JSON.stringify({
        recipient: { id: recipientId },
        message: { text: label.slice(0, 500) },
      }),
      signal,
    })
    await res.body?.cancel()
  } catch {
    // Non-blocking best-effort confirmation.
  }
}

async function materializeCandidates(
  candidates: MessageCandidate[],
  options: ProcessWebhookOptions = {},
): Promise<CapturedItem[]> {
  if (!candidates.length) return []
  const auth = getActiveInstagramAuth()
  const token = options.token ?? auth?.accessToken ?? ''
  const igId = options.igId ?? auth?.igId ?? 'me'
  const autoReply = options.autoReply ?? process.env.INSTAGRAM_AUTO_REPLY === 'true'
  const previewFn = options.fetchPreview ?? fetchPreview
  const signal = options.signal ?? AbortSignal.timeout(10000)

  const items: CapturedItem[] = []
  const previews = new Map<string, PreviewMetadata>()
  const repliesBySender = new Map<string, CapturedItem[]>()

  for (const candidate of candidates) {
    let link = candidate.link
    let graphMeta: ResolvedGraphMedia | null = null

    if (!link && candidate.mediaId) {
      graphMeta = await resolveMediaById(candidate.mediaId, token, signal).catch(() => null)
      link = graphMeta?.link || null
    }

    if (!link) continue

    let preview = previews.get(link.key)
    if (!preview) {
      preview = await previewFn(link, signal).catch((): PreviewMetadata => ({}))
      // Providers can also signal a failed lookup with empty metadata.
      if (preview.title || preview.description || preview.image || preview.repository) {
        previews.set(link.key, preview)
      }
    }

    const senderUsername =
      candidate.senderUsername ||
      (candidate.senderId ? await resolveSenderUsername(candidate.senderId, token, signal) : '')

    const title = preview.title || graphMeta?.title || candidate.fallbackTitle || link.title
    const description = preview.description || graphMeta?.description || undefined
    const image = preview.image || graphMeta?.image || candidate.fallbackImage || undefined

    const item: CapturedItem = {
      id: crypto.randomUUID(),
      ...link,
      title,
      ...(description && { description }),
      ...(image && { image }),
      ...(preview.repository && { repository: preview.repository }),
      ...(preview.meta && { meta: preview.meta }),
      limited: !preview.title && !preview.image && !image && !preview.meta && !preview.repository,
      note: candidate.note || '',
      senderId: candidate.senderId,
      ...(senderUsername && { sender: `@${senderUsername.replace(/^@/, '')}` }),
      mid: candidate.mid,
      capturedFrom: 'instagram-dm',
      receivedAt: candidate.timestamp || Date.now(),
    }

    items.push(item)
    if (candidate.senderId) {
      const list = repliesBySender.get(candidate.senderId) || []
      list.push(item)
      repliesBySender.set(candidate.senderId, list)
    }
  }

  const stored = addCaptured(items)

  if (autoReply && token && stored.length) {
    for (const [senderId, senderItems] of repliesBySender) {
      await sendConfirmationReply(igId, senderId, senderItems, token, signal)
    }
  }

  return stored
}

export async function processInstagramWebhook(
  payload: InstagramWebhookPayload | InstagramWebhookPayload[],
  options: ProcessWebhookOptions = {},
): Promise<CapturedItem[]> {
  const candidates = extractInstagramMessages(payload)
  return materializeCandidates(candidates, options)
}

interface ConversationListResponse {
  data?: Array<{ id?: string; updated_time?: string }>
}

interface ConversationMessagesResponse {
  messages?: {
    data?: Array<{ id?: string; created_time?: string }>
  }
}

interface GraphMessageDetail {
  id?: string
  created_time?: string
  message?: string
  from?: { id?: string; username?: string }
  shares?: {
    data?: Array<{ id?: string; link?: string; name?: string; description?: string }>
  }
  attachments?: {
    data?: Array<{
      id?: string
      file_url?: string
      url?: string
      image_data?: { url?: string }
      video_data?: { url?: string; preview_url?: string }
    }>
  }
}

const MESSAGE_BATCH_SIZE = 4

// Pull recent Instagram DMs directly via Instagram API with Instagram Login Conversations API.
export async function syncInstagramConversations(
  options: ProcessWebhookOptions & { maxConversations?: number; maxMessagesPerConversation?: number } = {},
): Promise<CapturedItem[]> {
  const auth = getActiveInstagramAuth()
  const token = options.token ?? auth?.accessToken ?? ''
  const igId = options.igId ?? auth?.igId ?? 'me'
  if (!token) throw Error('Connect an Instagram professional account first.')

  const signal = options.signal ?? AbortSignal.timeout(15000)
  const maxConversations = options.maxConversations ?? 8
  const maxMessages = options.maxMessagesPerConversation ?? 10
  const headers = { Authorization: `Bearer ${token}` }

  const listUrl = `https://graph.instagram.com/${INSTAGRAM_API_VERSION}/${encodeURIComponent(igId)}/conversations?platform=instagram&access_token=${encodeURIComponent(token)}`
  const listRes = await fetch(listUrl, { headers, signal })
  if (!listRes.ok) {
    await listRes.body?.cancel()
    throw Error(`Could not fetch Instagram conversations (HTTP ${listRes.status}).`)
  }
  const listJson = (await listRes.json()) as ConversationListResponse
  const conversations = (listJson.data || []).slice(0, maxConversations)
  const candidates: MessageCandidate[] = []
  const seen = new Set<string>()

  let throttled = false
  async function readMessage({ id }: { id?: string }) {
    if (!id || signal.aborted) return null
    const msgUrl = `https://graph.instagram.com/${INSTAGRAM_API_VERSION}/${encodeURIComponent(id)}?fields=id,created_time,from,message,shares,attachments&access_token=${encodeURIComponent(token)}`
    const res = await fetch(msgUrl, { headers, signal }).catch(() => null)
    if (!res?.ok) {
      if (res?.status === 429) throttled = true
      await res?.body?.cancel()
      return null
    }
    return { id, detail: (await res.json()) as GraphMessageDetail }
  }

  for (const conv of conversations) {
    if (signal.aborted || throttled) break
    if (!conv.id) continue
    const convUrl = `https://graph.instagram.com/${INSTAGRAM_API_VERSION}/${encodeURIComponent(conv.id)}?fields=messages&access_token=${encodeURIComponent(token)}`
    const convRes = await fetch(convUrl, { headers, signal }).catch(() => null)
    if (!convRes?.ok) {
      await convRes?.body?.cancel()
      if (convRes?.status === 429) break
      continue
    }
    const convJson = (await convRes.json()) as ConversationMessagesResponse
    const messages = (convJson.messages?.data || []).slice(0, maxMessages)

    // Keep conversation priority and apply dedupe in Graph order, even when reads finish out of order.
    const details: Array<{ id: string; detail: GraphMessageDetail }> = []
    for (let i = 0; i < messages.length && !signal.aborted && !throttled; i += MESSAGE_BATCH_SIZE) {
      const batch = messages.slice(i, i + MESSAGE_BATCH_SIZE)
      const results = await Promise.all(batch.map(readMessage))
      for (const result of results) {
        if (result) details.push(result)
      }
    }

    for (const { id, detail } of details) {
      const timestamp = detail.created_time ? Date.parse(detail.created_time) || Date.now() : Date.now()
      const senderId = String(detail.from?.id || '')
      const senderUsername = detail.from?.username || ''
      const { links: textLinks, note } = extractLinksFromText(detail.message || '')

      const push = (
        link: ParsedLink | null,
        mediaId: string,
        fallbackTitle: string,
        fallbackImage: string | null,
        attachmentType: string,
      ): void => {
        const key = link?.key || (mediaId ? `ig-media:${mediaId}` : '')
        if (!key || seen.has(key)) return
        seen.add(key)
        candidates.push({
          mid: String(detail.id || id),
          senderId,
          senderUsername,
          recipientId: igId,
          timestamp,
          note,
          link,
          mediaId,
          fallbackTitle,
          fallbackImage,
          attachmentType,
        })
      }

      for (const share of detail.shares?.data || []) {
        const direct = share.link && !isMetaCdnUrl(share.link) ? parseLink(share.link) : null
        if (direct) {
          push(direct, String(share.id || ''), (share.name || '').slice(0, 250), null, 'share')
        } else if (share.id) {
          push(null, String(share.id), (share.name || '').slice(0, 250), null, 'share')
        }
      }

      for (const att of detail.attachments?.data || []) {
        const rawUrl = att.url || att.file_url || ''
        const direct = rawUrl && !isMetaCdnUrl(rawUrl) ? parseLink(rawUrl) : null
        const previewImg = validImageUrl(att.video_data?.preview_url || att.image_data?.url || '')
        if (direct) {
          push(direct, String(att.id || ''), '', previewImg, 'attachment')
        }
      }

      for (const link of textLinks) {
        push(link, '', '', null, 'text')
      }
    }
  }

  return materializeCandidates(candidates, { ...options, token, igId, autoReply: false })
}
