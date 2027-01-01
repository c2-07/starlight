import { createPublicKey, verify } from 'node:crypto'
import { parseLink } from '../library.ts'
import type { CapturedItem, ParsedLink, PreviewMetadata } from '../types.ts'
import { addCaptured } from './capture-inbox.ts'
import {
  getDiscordConfig,
  setDiscordChannelLastMessageId,
  type StoredDiscordChannel,
} from './integrations-store.ts'
import { fetchDiscordProfile, type DiscordUser } from './discord-profile.ts'
export type { DiscordUser } from './discord-profile.ts'
import { fetchPreview } from './preview.ts'

const URL_RE = /(?:https?:\/\/|www\.)[^\s<>"{}|\\^`[\]]+/gi
const HASHTAG_RE = /(?:^|(?<=\s))#([a-z0-9][a-z0-9_-]{0,48})/gi
const ED25519_SPKI_PREFIX = Buffer.from('302a300506032b6570032100', 'hex')

export interface DiscordEmbed {
  url?: string
  title?: string
  description?: string
  thumbnail?: { url?: string }
  image?: { url?: string }
}

export interface DiscordMessage {
  id?: string
  type?: number
  content?: string
  timestamp?: string
  author?: DiscordUser
  embeds?: DiscordEmbed[]
}

export interface DiscordInteractionOption {
  name: string
  type?: number
  value?: string | number | boolean
}

export interface DiscordInteraction {
  id?: string
  type?: number
  data?: {
    name?: string
    target_id?: string
    options?: DiscordInteractionOption[]
    resolved?: {
      messages?: Record<string, DiscordMessage>
      users?: Record<string, DiscordUser>
    }
  }
  member?: {
    user?: DiscordUser
  }
  user?: DiscordUser
}

export interface DiscordInteractionResponse {
  type: number
  data?: {
    content: string
    flags?: number
  }
}

export interface ExtractedDiscordLinks {
  links: ParsedLink[]
  tags: string[]
  note: string
  sender?: string
  collectionHint?: string
}

export interface ProcessDiscordOptions {
  botToken?: string
  channels?: StoredDiscordChannel[]
  fetchPreview?: (link: ParsedLink, signal: AbortSignal) => Promise<PreviewMetadata>
  fetchImpl?: typeof fetch
  signal?: AbortSignal
}

function cleanMatchedUrl(raw: string): string {
  return raw.replace(/[),.;!?]+$/, '')
}

export function verifyDiscordSignature(
  rawBody: string,
  signatureHex: string,
  timestamp: string,
  publicKeyHex: string,
): boolean {
  if (
    typeof rawBody !== 'string' ||
    typeof signatureHex !== 'string' ||
    typeof timestamp !== 'string' ||
    typeof publicKeyHex !== 'string'
  ) {
    return false
  }
  if (!timestamp || !/^[0-9a-f]{128}$/i.test(signatureHex) || !/^[0-9a-f]{64}$/i.test(publicKeyHex)) {
    return false
  }
  try {
    const spki = Buffer.concat([ED25519_SPKI_PREFIX, Buffer.from(publicKeyHex, 'hex')])
    const key = createPublicKey({ key: spki, format: 'der', type: 'spki' })
    return verify(null, Buffer.from(timestamp + rawBody, 'utf8'), key, Buffer.from(signatureHex, 'hex'))
  } catch {
    return false
  }
}

export function extractDiscordMessageLinks(
  msg: DiscordMessage | null | undefined,
  channelHint?: string,
): ExtractedDiscordLinks {
  if (!msg || typeof msg !== 'object') {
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

  let remaining = typeof msg.content === 'string' ? msg.content : ''
  if (remaining) {
    for (const match of remaining.matchAll(URL_RE)) {
      if (pushLink(match[0])) {
        remaining = remaining.replace(match[0], ' ')
      }
    }
    remaining = remaining.replace(HASHTAG_RE, (_, tag: string) => {
      pushTag(tag)
      return ' '
    })
  }

  if (Array.isArray(msg.embeds)) {
    for (const embed of msg.embeds) {
      if (typeof embed?.url === 'string') pushLink(embed.url)
    }
  }

  const note = remaining.replace(/\s+/g, ' ').trim().slice(0, 5000)
  const sender = msg.author?.username ? `@${msg.author.username.replace(/^@/, '')}` : undefined
  const hint = channelHint?.trim() || undefined

  return {
    links,
    tags,
    note,
    ...(sender && { sender }),
    ...(hint && { collectionHint: hint }),
  }
}

async function captureDiscordLinks(
  extracted: ExtractedDiscordLinks,
  meta: { senderId?: string; mid?: string; receivedAt?: number },
  options: ProcessDiscordOptions = {},
): Promise<CapturedItem[]> {
  if (!extracted.links.length) return []
  const previewFn = options.fetchPreview ?? fetchPreview
  const signal = options.signal ?? AbortSignal.timeout(10000)

  const items: CapturedItem[] = []
  for (const link of extracted.links.slice(0, 10)) {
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
      note: extracted.note,
      ...(extracted.tags.length && { tags: extracted.tags }),
      ...(extracted.collectionHint && { collectionHint: extracted.collectionHint }),
      ...(meta.senderId && { senderId: meta.senderId }),
      ...(extracted.sender && { sender: extracted.sender }),
      ...(meta.mid && { mid: meta.mid }),
      capturedFrom: 'discord',
      receivedAt: meta.receivedAt || Date.now(),
    })
  }

  return addCaptured(items)
}

export async function processDiscordInteraction(
  interaction: DiscordInteraction | null | undefined,
  options: ProcessDiscordOptions = {},
): Promise<DiscordInteractionResponse> {
  if (!interaction || typeof interaction !== 'object') {
    return { type: 4, data: { content: 'Invalid interaction payload.', flags: 64 } }
  }

  // Discord PING verification.
  if (interaction.type === 1) {
    return { type: 1 }
  }

  if (interaction.type === 2) {
    const actor = interaction.member?.user || interaction.user
    const actorHandle = actor?.username ? `@${actor.username.replace(/^@/, '')}` : undefined
    const data = interaction.data

    // User context commands already include the profile, even without a bot token.
    const target = data?.target_id && data.resolved?.users?.[data.target_id]
    if (target && target.id === data?.target_id && target.id) {
      const profile = parseLink(`https://discord.com/users/${target.id}`)
      if (profile?.type === 'Profile') {
        const [saved] = await captureDiscordLinks(
          { links: [profile], tags: [], note: '', sender: actorHandle },
          { senderId: actor?.id, mid: interaction.id ? `dc:int:${interaction.id}` : undefined },
          { ...options, fetchPreview: (_, signal) => fetchDiscordProfile(target.id!, AbortSignal.any([signal, AbortSignal.timeout(1500)]), target) },
        )
        return { type: 4, data: { content: `Saved to Starlight: ${saved?.title || profile.title}`, flags: 64 } }
      }
    }

    // Message context menu command.
    if (data?.target_id && data.resolved?.messages?.[data.target_id]) {
      const targetMsg = data.resolved.messages[data.target_id]
      const extracted = extractDiscordMessageLinks(targetMsg)
      if (!extracted.sender && actorHandle) extracted.sender = actorHandle
      if (!extracted.links.length) {
        return { type: 4, data: { content: 'No supported link found in that message.', flags: 64 } }
      }
      const receivedAt = targetMsg.timestamp ? Date.parse(targetMsg.timestamp) || Date.now() : Date.now()
      const stored = await captureDiscordLinks(
        extracted,
        {
          senderId: targetMsg.author?.id || actor?.id,
          mid: targetMsg.id ? `dc:${targetMsg.id}` : undefined,
          receivedAt,
        },
        options,
      )
      return {
        type: 4,
        data: {
          content:
            stored.length === 1
              ? `Saved to Starlight: ${stored[0].title}`
              : `Saved ${stored.length} links to Starlight.`,
          flags: 64,
        },
      }
    }

    // Slash command options: url, note, tags, collection.
    const opts = new Map<string, string>()
    for (const opt of data?.options || []) {
      if (opt?.name && opt.value !== undefined) {
        opts.set(opt.name.toLowerCase(), String(opt.value))
      }
    }

    const rawUrl = (opts.get('url') || '').trim()
    const rawNote = (opts.get('note') || '').trim()
    const rawTags = (opts.get('tags') || '').trim()
    const collection = (opts.get('collection') || '').trim() || undefined

    const combinedText = [rawUrl, rawNote].filter(Boolean).join(' ')
    const extracted = extractDiscordMessageLinks({ content: combinedText, author: actor }, collection)

    if (rawUrl) {
      const direct = parseLink(cleanMatchedUrl(rawUrl))
      if (direct && !extracted.links.some((l) => l.key === direct.key)) {
        extracted.links.unshift(direct)
      }
    }

    if (rawTags) {
      const seen = new Set(extracted.tags.map((t) => t.toLowerCase()))
      for (const piece of rawTags.split(/[,\s]+/)) {
        const clean = piece.trim().replace(/^#/, '')
        if (clean && !seen.has(clean.toLowerCase())) {
          seen.add(clean.toLowerCase())
          extracted.tags.push(clean)
        }
      }
    }

    if (!extracted.links.length) {
      return { type: 4, data: { content: 'Provide a valid public link to save to Starlight.', flags: 64 } }
    }

    const stored = await captureDiscordLinks(
      extracted,
      {
        senderId: actor?.id,
        mid: interaction.id ? `dc:int:${interaction.id}` : undefined,
        receivedAt: Date.now(),
      },
      options,
    )

    return {
      type: 4,
      data: {
        content:
          stored.length === 1
            ? `Saved to Starlight: ${stored[0].title}`
            : `Saved ${stored.length} links to Starlight.`,
        flags: 64,
      },
    }
  }

  return { type: 4, data: { content: 'Unsupported Discord interaction type.', flags: 64 } }
}

interface DiscordChannelResponse {
  id?: string
  name?: string
  message?: string
}

export async function verifyDiscordChannel(
  botToken: string,
  channelId: string,
  fetchImpl: typeof fetch = fetch,
  signal: AbortSignal = AbortSignal.timeout(8000),
): Promise<{ id: string; name: string }> {
  const token = botToken.trim()
  const id = channelId.trim()
  if (!token) throw new Error('Configure a Discord bot token first.')
  if (!/^\d{5,25}$/.test(id)) throw new Error('Enter a valid numeric Discord channel ID.')

  const res = await fetchImpl(`https://discord.com/api/v10/channels/${encodeURIComponent(id)}`, {
    headers: { Authorization: `Bot ${token}` },
    signal,
    redirect: 'error',
  })
  const data = (await res.json().catch(() => ({}))) as DiscordChannelResponse
  if (!res.ok) {
    throw new Error(data.message || `Discord rejected channel lookup (HTTP ${res.status}).`)
  }
  return {
    id: String(data.id || id),
    name: String(data.name || id),
  }
}

function compareSnowflake(a: string, b: string): number {
  try {
    const ba = BigInt(a)
    const bb = BigInt(b)
    return ba < bb ? -1 : ba > bb ? 1 : 0
  } catch {
    return a.localeCompare(b)
  }
}

export async function syncDiscordChannels(options: ProcessDiscordOptions = {}): Promise<CapturedItem[]> {
  const config = getDiscordConfig()
  const botToken = options.botToken ?? config.botToken
  const channels = options.channels ?? config.channels

  if (!botToken) throw new Error('Configure a Discord bot token first.')
  if (!channels.length) throw new Error('Add at least one Discord channel to sync.')

  const fetchImpl = options.fetchImpl ?? fetch
  const signal = options.signal ?? AbortSignal.timeout(15000)
  const captured: CapturedItem[] = []

  for (const ch of channels) {
    if (!ch.id || !/^\d{5,25}$/.test(ch.id)) continue
    const params = new URLSearchParams({ limit: '50' })
    if (ch.lastMessageId && /^\d+$/.test(ch.lastMessageId)) {
      params.set('after', ch.lastMessageId)
    }

    const res = await fetchImpl(
      `https://discord.com/api/v10/channels/${encodeURIComponent(ch.id)}/messages?${params.toString()}`,
      {
        headers: { Authorization: `Bot ${botToken}` },
        signal,
        redirect: 'error',
      },
    )
    if (!res.ok) {
      await res.body?.cancel()
      throw new Error(`Could not fetch Discord channel ${ch.name || ch.id} (HTTP ${res.status}).`)
    }

    const rawMessages: unknown = await res.json()
    if (!Array.isArray(rawMessages) || !rawMessages.length) continue
    const messages = rawMessages as DiscordMessage[]

    let newestId: string | undefined = ch.lastMessageId
    for (const msg of messages) {
      if (msg.id && /^\d+$/.test(msg.id)) {
        if (!newestId || compareSnowflake(msg.id, newestId) > 0) {
          newestId = msg.id
        }
      }
    }

    // Process oldest -> newest so newer messages appear at the top.
    const ordered = [...messages].reverse()
    const channelHint = ch.collection || ch.name

    for (const msg of ordered) {
      // Skip system messages (allow default=0, reply=19, or undefined in mocks).
      if (msg.type !== undefined && msg.type !== 0 && msg.type !== 19) continue
      const hasContent = Boolean(msg.content?.trim())
      const hasEmbedUrls = Array.isArray(msg.embeds) && msg.embeds.some((e) => Boolean(e?.url))
      if (!hasContent && !hasEmbedUrls) continue
      if (msg.author?.bot && !hasEmbedUrls && !/(?:https?:\/\/|www\.)/i.test(msg.content || '')) continue

      const extracted = extractDiscordMessageLinks(msg, channelHint)
      if (!extracted.links.length) continue
      const receivedAt = msg.timestamp ? Date.parse(msg.timestamp) || Date.now() : Date.now()
      const items = await captureDiscordLinks(
        extracted,
        {
          senderId: msg.author?.id,
          mid: msg.id ? `dc:${ch.id}:${msg.id}` : undefined,
          receivedAt,
        },
        { ...options, fetchImpl, signal },
      )
      captured.push(...items)
    }

    if (newestId && newestId !== ch.lastMessageId) {
      setDiscordChannelLastMessageId(ch.id, newestId)
    }
  }

  return captured
}
