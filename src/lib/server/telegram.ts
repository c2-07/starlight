import { parseLink } from '../library.ts'
import type { CapturedItem, ParsedLink, PreviewMetadata } from '../types.ts'
import { addCaptured } from './capture-inbox.ts'
import { getTelegramConfig, setTelegramLastUpdateId } from './integrations-store.ts'
import { fetchPreview } from './preview.ts'

const URL_RE = /(?:https?:\/\/|www\.)[^\s<>"{}|\\^`[\]]+/gi
const HASHTAG_RE = /(?:^|(?<=\s))#([a-z0-9][a-z0-9_-]{0,48})/gi

export interface TelegramEntity {
  type: string
  offset: number
  length: number
  url?: string
}

export interface TelegramUser {
  id?: number
  username?: string
  first_name?: string
  last_name?: string
}

export interface TelegramChat {
  id: number | string
  type?: string
  title?: string
  username?: string
}

export interface TelegramMessage {
  message_id?: number
  date?: number
  chat?: TelegramChat
  from?: TelegramUser
  text?: string
  caption?: string
  entities?: TelegramEntity[]
  caption_entities?: TelegramEntity[]
}

export interface TelegramUpdate {
  update_id?: number
  message?: TelegramMessage
  edited_message?: TelegramMessage
  channel_post?: TelegramMessage
}

export interface ExtractedTelegramLinks {
  links: ParsedLink[]
  tags: string[]
  note: string
}

export interface TelegramBotInfo {
  id: number
  username: string
  firstName: string
}

export interface ProcessTelegramOptions {
  botToken?: string
  allowedChatIds?: string[]
  autoReply?: boolean
  fetchPreview?: (link: ParsedLink, signal: AbortSignal) => Promise<PreviewMetadata>
  fetchImpl?: typeof fetch
  signal?: AbortSignal
}

function cleanMatchedUrl(raw: string): string {
  return raw.replace(/[),.;!?]+$/, '')
}

export function extractTelegramLinks(message: TelegramMessage | null | undefined): ExtractedTelegramLinks {
  if (!message || typeof message !== 'object') {
    return { links: [], tags: [], note: '' }
  }

  const links: ParsedLink[] = []
  const seenKeys = new Set<string>()
  const tags: string[] = []
  const seenTags = new Set<string>()

  const pushLink = (raw: string | undefined): boolean => {
    if (!raw) return false
    const link = parseLink(cleanMatchedUrl(raw.trim()))
    if (!link) return false
    if (!seenKeys.has(link.key)) {
      seenKeys.add(link.key)
      links.push(link)
    }
    return true
  }

  const pushTag = (raw: string | undefined): void => {
    const clean = (raw || '').trim().replace(/^#/, '')
    if (!clean) return
    const lower = clean.toLowerCase()
    if (!seenTags.has(lower)) {
      seenTags.add(lower)
      tags.push(clean)
    }
  }

  const noteParts: string[] = []

  const processSegment = (sourceText: string | undefined, entities: TelegramEntity[] | undefined): void => {
    if (typeof sourceText !== 'string' || !sourceText.trim()) return

    const spansToStrip: Array<{ start: number; end: number }> = []

    if (Array.isArray(entities)) {
      for (const entity of entities) {
        if (!entity || typeof entity.offset !== 'number' || typeof entity.length !== 'number') continue
        const slice = sourceText.slice(entity.offset, entity.offset + entity.length)
        if (entity.type === 'text_link' && typeof entity.url === 'string') {
          pushLink(entity.url)
        } else if (entity.type === 'url') {
          if (pushLink(slice)) {
            spansToStrip.push({ start: entity.offset, end: entity.offset + entity.length })
          }
        } else if (entity.type === 'hashtag') {
          pushTag(slice)
          spansToStrip.push({ start: entity.offset, end: entity.offset + entity.length })
        }
      }
    }

    let remaining = sourceText
    if (spansToStrip.length) {
      const sorted = [...spansToStrip].sort((a, b) => b.start - a.start)
      for (const span of sorted) {
        remaining = `${remaining.slice(0, span.start)} ${remaining.slice(span.end)}`
      }
    }

    for (const match of remaining.matchAll(URL_RE)) {
      if (pushLink(match[0])) {
        remaining = remaining.replace(match[0], ' ')
      }
    }

    remaining = remaining.replace(HASHTAG_RE, (_, tag: string) => {
      pushTag(tag)
      return ' '
    })

    const cleaned = remaining.replace(/\s+/g, ' ').trim()
    if (cleaned) noteParts.push(cleaned)
  }

  processSegment(message.text, message.entities)
  processSegment(message.caption, message.caption_entities)

  return {
    links,
    tags,
    note: noteParts.join(' ').replace(/\s+/g, ' ').trim().slice(0, 5000),
  }
}

interface TelegramGetMeResponse {
  ok?: boolean
  description?: string
  result?: {
    id?: number
    username?: string
    first_name?: string
  }
}

export async function verifyTelegramBot(
  botToken: string,
  fetchImpl: typeof fetch = fetch,
  signal: AbortSignal = AbortSignal.timeout(8000),
): Promise<TelegramBotInfo> {
  const token = botToken.trim()
  if (!token) throw new Error('Enter a Telegram bot token.')
  const res = await fetchImpl(`https://api.telegram.org/bot${encodeURIComponent(token)}/getMe`, {
    signal,
    redirect: 'error',
  })
  const data = (await res.json().catch(() => ({}))) as TelegramGetMeResponse
  if (!res.ok || !data.ok || !data.result) {
    throw new Error(data.description || 'Telegram rejected that bot token.')
  }
  return {
    id: Number(data.result.id) || 0,
    username: String(data.result.username || ''),
    firstName: String(data.result.first_name || ''),
  }
}

async function sendTelegramReply(
  botToken: string,
  chatId: number | string,
  replyToMessageId: number | undefined,
  count: number,
  fetchImpl: typeof fetch,
  signal: AbortSignal,
): Promise<void> {
  const text = count === 1 ? 'Saved to Starlight ✓' : `Saved ${count} links to Starlight ✓`
  try {
    const res = await fetchImpl(`https://api.telegram.org/bot${encodeURIComponent(botToken)}/sendMessage`, {
      method: 'POST',
      headers: { 'content-type': 'application/json' },
      body: JSON.stringify({
        chat_id: chatId,
        text,
        ...(replyToMessageId !== undefined && { reply_to_message_id: replyToMessageId }),
      }),
      signal,
    })
    await res.body?.cancel()
  } catch {
    // Best-effort confirmation reply.
  }
}

export async function processTelegramUpdate(
  update: TelegramUpdate | null | undefined,
  options: ProcessTelegramOptions = {},
): Promise<CapturedItem[]> {
  if (!update || typeof update !== 'object') return []
  const msg = update.message || update.edited_message || update.channel_post
  if (!msg) return []

  const config = getTelegramConfig(false)
  const allowedChatIds = options.allowedChatIds ?? config.allowedChatIds
  if (allowedChatIds.length > 0) {
    const chatId = msg.chat?.id !== undefined ? String(msg.chat.id) : ''
    if (!chatId || !allowedChatIds.includes(chatId)) return []
  }

  const { links, tags, note } = extractTelegramLinks(msg)
  if (!links.length) return []

  const botToken = options.botToken ?? config.botToken
  const autoReply = options.autoReply ?? config.autoReply
  const previewFn = options.fetchPreview ?? fetchPreview
  const fetchImpl = options.fetchImpl ?? fetch
  const signal = options.signal ?? AbortSignal.timeout(10000)

  const sender = msg.from?.username
    ? `@${msg.from.username.replace(/^@/, '')}`
    : msg.from?.first_name?.trim() || msg.chat?.title?.trim() || undefined
  const senderId =
    msg.from?.id !== undefined
      ? String(msg.from.id)
      : msg.chat?.id !== undefined
        ? String(msg.chat.id)
        : undefined
  const receivedAt =
    typeof msg.date === 'number' && msg.date > 0
      ? msg.date < 1e12
        ? msg.date * 1000
        : msg.date
      : Date.now()

  const items: CapturedItem[] = []
  for (const link of links.slice(0, 10)) {
    const preview = await previewFn(link, signal).catch((): PreviewMetadata => ({}))
    const image = preview.image || link.image
    items.push({
      id: crypto.randomUUID(),
      ...link,
      title: preview.title || link.title,
      ...(preview.description && { description: preview.description }),
      ...(image && { image }),
      ...(preview.repository && { repository: preview.repository }),
      ...(preview.meta && { meta: preview.meta }),
      limited: !preview.title && !image && !preview.meta && !preview.repository,
      note,
      ...(tags.length && { tags }),
      ...(senderId && { senderId }),
      ...(sender && { sender }),
      ...(msg.message_id !== undefined && { mid: `tg:${msg.chat?.id ?? '0'}:${msg.message_id}` }),
      capturedFrom: 'telegram',
      receivedAt,
    })
  }

  const stored = addCaptured(items)

  if (autoReply && botToken && stored.length && msg.chat?.id !== undefined) {
    await sendTelegramReply(botToken, msg.chat.id, msg.message_id, stored.length, fetchImpl, signal)
  }

  return stored
}

interface TelegramGetUpdatesResponse {
  ok?: boolean
  description?: string
  result?: TelegramUpdate[]
}

export async function syncTelegramUpdates(options: ProcessTelegramOptions = {}): Promise<CapturedItem[]> {
  const config = getTelegramConfig(false)
  const botToken = options.botToken ?? config.botToken
  if (!botToken) throw new Error('Configure a Telegram bot token first.')

  const fetchImpl = options.fetchImpl ?? fetch
  const signal = options.signal ?? AbortSignal.timeout(15000)
  const params = new URLSearchParams({ timeout: '0' })
  if (typeof config.lastUpdateId === 'number') {
    params.set('offset', String(config.lastUpdateId + 1))
  }

  const res = await fetchImpl(
    `https://api.telegram.org/bot${encodeURIComponent(botToken)}/getUpdates?${params.toString()}`,
    { signal, redirect: 'error' },
  )
  const data = (await res.json().catch(() => ({}))) as TelegramGetUpdatesResponse
  if (!res.ok || !data.ok) {
    throw new Error(data.description || `Telegram getUpdates failed (HTTP ${res.status}).`)
  }

  const updates = Array.isArray(data.result) ? data.result : []
  const captured: CapturedItem[] = []
  let maxUpdateId: number | undefined

  for (const update of updates) {
    if (typeof update.update_id === 'number') {
      maxUpdateId = maxUpdateId === undefined ? update.update_id : Math.max(maxUpdateId, update.update_id)
    }
    const items = await processTelegramUpdate(update, { ...options, botToken, fetchImpl, signal })
    captured.push(...items)
  }

  if (maxUpdateId !== undefined) {
    setTelegramLastUpdateId(maxUpdateId)
  }

  return captured
}
