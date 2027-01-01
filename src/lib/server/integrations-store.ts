import { randomBytes, timingSafeEqual } from 'node:crypto'
import { chmodSync, mkdirSync, readFileSync, renameSync, writeFileSync } from 'node:fs'
import { dirname, resolve } from 'node:path'
import type { IntegrationsPublicConfig } from '../types.ts'
import { getWebhookConfig } from './instagram-inbox.ts'

export interface StoredTelegramConfig {
  botToken?: string
  botUsername?: string
  secretToken?: string
  allowedChatIds?: string[]
  autoReply?: boolean
  lastUpdateId?: number
}

export interface StoredDiscordChannel {
  id: string
  name?: string
  collection?: string
  lastMessageId?: string
}

export interface StoredDiscordConfig {
  botToken?: string
  publicKey?: string
  applicationId?: string
  channels?: StoredDiscordChannel[]
}

export interface StoredSyncConfig {
  githubUsername?: string
  githubToken?: string
  redditFeedUrl?: string
  redditUsername?: string
  redditToken?: string
  youtubePlaylistId?: string
  youtubeApiKey?: string
}

export interface StoredIntegrations {
  captureToken?: string
  telegram?: StoredTelegramConfig
  discord?: StoredDiscordConfig
  sync?: StoredSyncConfig
}

export interface ResolvedTelegramConfig {
  botToken: string
  botUsername?: string
  secretToken: string
  allowedChatIds: string[]
  autoReply: boolean
  lastUpdateId?: number
}

export interface ResolvedDiscordConfig {
  botToken: string
  publicKey: string
  applicationId?: string
  channels: StoredDiscordChannel[]
}

export interface ResolvedSyncConfig {
  githubUsername?: string
  githubToken?: string
  redditFeedUrl?: string
  redditUsername?: string
  redditToken?: string
  youtubePlaylistId?: string
  youtubeApiKey?: string
}

function storePath(): string {
  return resolve(process.env.STARLIGHT_INTEGRATIONS_FILE || '.starlight/integrations.json')
}

function writeSecureJson(file: string, data: unknown): void {
  mkdirSync(dirname(file), { recursive: true })
  const temp = `${file}.${process.pid}.${Date.now()}.tmp`
  writeFileSync(temp, JSON.stringify(data, null, 2), { mode: 0o600 })
  try {
    chmodSync(temp, 0o600)
  } catch {
    // Ignore on filesystems that don't support POSIX modes.
  }
  renameSync(temp, file)
}

export function safeSecretEqual(a: string | null | undefined, b: string | null | undefined): boolean {
  if (typeof a !== 'string' || typeof b !== 'string' || !a || !b) return false
  const left = Buffer.from(a, 'utf8')
  const right = Buffer.from(b, 'utf8')
  return left.length === right.length && timingSafeEqual(left, right)
}

export function readIntegrationsStore(): StoredIntegrations {
  try {
    const raw = readFileSync(storePath(), 'utf8')
    const parsed: unknown = JSON.parse(raw)
    return parsed && typeof parsed === 'object' ? (parsed as StoredIntegrations) : {}
  } catch {
    return {}
  }
}

export function writeIntegrationsStore(data: StoredIntegrations): void {
  writeSecureJson(storePath(), data)
}

function parseCsvList(value: string | undefined): string[] {
  if (!value) return []
  return [...new Set(value.split(',').map((item) => item.trim()).filter(Boolean))]
}

export function getCaptureToken(autoCreate = true): string {
  const envToken = process.env.STARLIGHT_CAPTURE_TOKEN?.trim()
  if (envToken) return envToken
  const stored = readIntegrationsStore()
  if (stored.captureToken?.trim()) return stored.captureToken.trim()
  if (!autoCreate) return ''
  const generated = `sl_cap_${randomBytes(12).toString('hex')}`
  writeIntegrationsStore({ ...stored, captureToken: generated })
  return generated
}

export function regenerateCaptureToken(): string {
  const stored = readIntegrationsStore()
  const generated = `sl_cap_${randomBytes(12).toString('hex')}`
  writeIntegrationsStore({ ...stored, captureToken: generated })
  return generated
}

export function getTelegramSecretToken(autoCreate = true): string {
  const envSecret = process.env.TELEGRAM_WEBHOOK_SECRET?.trim()
  if (envSecret) return envSecret
  const stored = readIntegrationsStore()
  if (stored.telegram?.secretToken?.trim()) return stored.telegram.secretToken.trim()
  if (!autoCreate) return ''
  const generated = `sl_tg_${randomBytes(12).toString('hex')}`
  writeIntegrationsStore({
    ...stored,
    telegram: { ...stored.telegram, secretToken: generated },
  })
  return generated
}

export function getTelegramConfig(autoCreateSecret = true): ResolvedTelegramConfig {
  const stored = readIntegrationsStore().telegram || {}
  const botToken = process.env.TELEGRAM_BOT_TOKEN?.trim() || stored.botToken?.trim() || ''
  const secretToken = getTelegramSecretToken(autoCreateSecret)
  const envAllowed = process.env.TELEGRAM_ALLOWED_CHAT_IDS
  const allowedChatIds =
    envAllowed !== undefined
      ? parseCsvList(envAllowed)
      : Array.isArray(stored.allowedChatIds)
        ? [...new Set(stored.allowedChatIds.map((id) => String(id).trim()).filter(Boolean))]
        : []
  const autoReply =
    process.env.TELEGRAM_AUTO_REPLY !== undefined
      ? process.env.TELEGRAM_AUTO_REPLY === 'true'
      : Boolean(stored.autoReply)
  return {
    botToken,
    ...(stored.botUsername && { botUsername: stored.botUsername }),
    secretToken,
    allowedChatIds,
    autoReply,
    ...(typeof stored.lastUpdateId === 'number' && { lastUpdateId: stored.lastUpdateId }),
  }
}

export function saveTelegramConfig(patch: Partial<StoredTelegramConfig>): StoredTelegramConfig {
  const store = readIntegrationsStore()
  const current: StoredTelegramConfig = { ...store.telegram }
  if (patch.botToken !== undefined) {
    const clean = patch.botToken.trim()
    if (clean) current.botToken = clean
  }
  if (patch.botUsername !== undefined) {
    const clean = patch.botUsername.trim().replace(/^@/, '')
    current.botUsername = clean || undefined
  }
  if (patch.secretToken !== undefined && patch.secretToken.trim()) {
    current.secretToken = patch.secretToken.trim()
  }
  if (patch.allowedChatIds !== undefined) {
    current.allowedChatIds = [...new Set(patch.allowedChatIds.map((id) => String(id).trim()).filter(Boolean))]
  }
  if (patch.autoReply !== undefined) {
    current.autoReply = Boolean(patch.autoReply)
  }
  if (patch.lastUpdateId !== undefined && Number.isFinite(patch.lastUpdateId)) {
    current.lastUpdateId = patch.lastUpdateId
  }
  writeIntegrationsStore({ ...store, telegram: current })
  return current
}

export function setTelegramLastUpdateId(updateId: number): void {
  if (!Number.isFinite(updateId)) return
  const store = readIntegrationsStore()
  const prev = store.telegram?.lastUpdateId
  if (typeof prev === 'number' && prev >= updateId) return
  writeIntegrationsStore({
    ...store,
    telegram: { ...store.telegram, lastUpdateId: updateId },
  })
}

export function clearTelegramConfig(): void {
  const store = readIntegrationsStore()
  const nextTelegram: StoredTelegramConfig = { ...store.telegram }
  delete nextTelegram.botToken
  delete nextTelegram.botUsername
  writeIntegrationsStore({ ...store, telegram: nextTelegram })
}

export function getDiscordConfig(): ResolvedDiscordConfig {
  const stored = readIntegrationsStore().discord || {}
  const botToken = process.env.DISCORD_BOT_TOKEN?.trim() || stored.botToken?.trim() || ''
  const publicKey = process.env.DISCORD_PUBLIC_KEY?.trim() || stored.publicKey?.trim() || ''
  const applicationId = process.env.DISCORD_APPLICATION_ID?.trim() || stored.applicationId?.trim() || undefined
  const storedChannels: StoredDiscordChannel[] = Array.isArray(stored.channels)
    ? stored.channels.filter((ch): ch is StoredDiscordChannel => Boolean(ch && typeof ch.id === 'string' && ch.id.trim()))
    : []
  const byId = new Map<string, StoredDiscordChannel>(storedChannels.map((ch) => [ch.id.trim(), { ...ch, id: ch.id.trim() }]))
  for (const envId of parseCsvList(process.env.DISCORD_CHANNEL_IDS)) {
    if (!byId.has(envId)) byId.set(envId, { id: envId })
  }
  return {
    botToken,
    publicKey,
    ...(applicationId && { applicationId }),
    channels: [...byId.values()],
  }
}

export function saveDiscordConfig(
  patch: Pick<StoredDiscordConfig, 'botToken' | 'publicKey' | 'applicationId'>,
): StoredDiscordConfig {
  const store = readIntegrationsStore()
  const current: StoredDiscordConfig = { ...store.discord }
  if (patch.botToken !== undefined && patch.botToken.trim()) {
    current.botToken = patch.botToken.trim()
  }
  if (patch.publicKey !== undefined && patch.publicKey.trim()) {
    current.publicKey = patch.publicKey.trim()
  }
  if (patch.applicationId !== undefined) {
    current.applicationId = patch.applicationId.trim() || undefined
  }
  writeIntegrationsStore({ ...store, discord: current })
  return current
}

export function addDiscordChannel(channel: {
  id: string
  name?: string
  collection?: string
}): StoredDiscordChannel[] {
  const id = channel.id.trim()
  if (!id) throw new Error('Enter a Discord channel ID.')
  const store = readIntegrationsStore()
  const current: StoredDiscordConfig = { ...store.discord }
  const existing = Array.isArray(current.channels) ? [...current.channels] : []
  const idx = existing.findIndex((ch) => ch.id === id)
  const name = channel.name?.trim() || undefined
  const collection = channel.collection?.trim() || undefined
  if (idx >= 0) {
    existing[idx] = {
      ...existing[idx],
      ...(name !== undefined ? { name } : {}),
      ...(collection !== undefined ? { collection } : {}),
    }
  } else {
    existing.push({
      id,
      ...(name && { name }),
      ...(collection && { collection }),
    })
  }
  current.channels = existing
  writeIntegrationsStore({ ...store, discord: current })
  return existing
}

export function removeDiscordChannel(channelId: string): StoredDiscordChannel[] {
  const id = channelId.trim()
  const store = readIntegrationsStore()
  const current: StoredDiscordConfig = { ...store.discord }
  const next = (current.channels || []).filter((ch) => ch.id !== id)
  current.channels = next
  writeIntegrationsStore({ ...store, discord: current })
  return next
}

export function setDiscordChannelLastMessageId(channelId: string, lastMessageId: string): void {
  const id = channelId.trim()
  const msgId = lastMessageId.trim()
  if (!id || !msgId) return
  const store = readIntegrationsStore()
  const current: StoredDiscordConfig = { ...store.discord }
  const channels = Array.isArray(current.channels) ? [...current.channels] : []
  const idx = channels.findIndex((ch) => ch.id === id)
  if (idx >= 0) {
    channels[idx] = { ...channels[idx], lastMessageId: msgId }
  } else {
    channels.push({ id, lastMessageId: msgId })
  }
  current.channels = channels
  writeIntegrationsStore({ ...store, discord: current })
}

export function clearDiscordConfig(): void {
  const store = readIntegrationsStore()
  const current: StoredDiscordConfig = { ...store.discord }
  delete current.botToken
  delete current.publicKey
  delete current.applicationId
  writeIntegrationsStore({ ...store, discord: current })
}

export function getSyncConfig(): ResolvedSyncConfig {
  const stored = readIntegrationsStore().sync || {}
  const githubUsername = process.env.GITHUB_USERNAME?.trim() || stored.githubUsername?.trim() || undefined
  const githubToken = process.env.GITHUB_TOKEN?.trim() || stored.githubToken?.trim() || undefined
  const redditFeedUrl = process.env.REDDIT_SAVED_FEED_URL?.trim() || stored.redditFeedUrl?.trim() || undefined
  const redditUsername = process.env.REDDIT_USERNAME?.trim() || stored.redditUsername?.trim() || undefined
  const redditToken = process.env.REDDIT_ACCESS_TOKEN?.trim() || stored.redditToken?.trim() || undefined
  const youtubePlaylistId = process.env.YOUTUBE_PLAYLIST_ID?.trim() || stored.youtubePlaylistId?.trim() || undefined
  const youtubeApiKey = process.env.YOUTUBE_API_KEY?.trim() || stored.youtubeApiKey?.trim() || undefined
  return {
    ...(githubUsername && { githubUsername }),
    ...(githubToken && { githubToken }),
    ...(redditFeedUrl && { redditFeedUrl }),
    ...(redditUsername && { redditUsername }),
    ...(redditToken && { redditToken }),
    ...(youtubePlaylistId && { youtubePlaylistId }),
    ...(youtubeApiKey && { youtubeApiKey }),
  }
}

export function saveSyncConfig(patch: Partial<StoredSyncConfig>): StoredSyncConfig {
  const store = readIntegrationsStore()
  const current: StoredSyncConfig = { ...store.sync }
  if (patch.githubUsername !== undefined) {
    current.githubUsername = patch.githubUsername.trim().replace(/^@/, '') || undefined
  }
  if (patch.githubToken !== undefined) {
    const clean = patch.githubToken.trim()
    if (clean) current.githubToken = clean
  }
  if (patch.redditFeedUrl !== undefined) {
    current.redditFeedUrl = patch.redditFeedUrl.trim() || undefined
  }
  if (patch.redditUsername !== undefined) {
    current.redditUsername = patch.redditUsername.trim().replace(/^u\//i, '') || undefined
  }
  if (patch.redditToken !== undefined) {
    const clean = patch.redditToken.trim()
    if (clean) current.redditToken = clean
  }
  if (patch.youtubePlaylistId !== undefined) {
    current.youtubePlaylistId = patch.youtubePlaylistId.trim() || undefined
  }
  if (patch.youtubeApiKey !== undefined) {
    const clean = patch.youtubeApiKey.trim()
    if (clean) current.youtubeApiKey = clean
  }
  writeIntegrationsStore({ ...store, sync: current })
  return current
}

export function getPublicIntegrationsConfig(): IntegrationsPublicConfig {
  const instagram = getWebhookConfig()
  const tg = getTelegramConfig(true)
  const dc = getDiscordConfig()
  const sync = getSyncConfig()
  const captureToken = getCaptureToken(true)

  return {
    instagram,
    telegram: {
      configured: Boolean(tg.botToken),
      ...(tg.botUsername && { botUsername: tg.botUsername }),
      hasSecretToken: Boolean(tg.secretToken),
      allowedChatIds: tg.allowedChatIds,
      autoReply: tg.autoReply,
      ...(tg.lastUpdateId !== undefined && { lastUpdateId: tg.lastUpdateId }),
    },
    discord: {
      configured: Boolean(dc.botToken || dc.publicKey),
      hasBotToken: Boolean(dc.botToken),
      hasPublicKey: Boolean(dc.publicKey),
      ...(dc.applicationId && { applicationId: dc.applicationId }),
      channels: dc.channels.map((ch) => ({
        id: ch.id,
        ...(ch.name && { name: ch.name }),
        ...(ch.collection && { collection: ch.collection }),
      })),
    },
    sync: {
      ...(sync.githubUsername && { githubUsername: sync.githubUsername }),
      hasGithubToken: Boolean(sync.githubToken),
      redditFeedConfigured: Boolean(sync.redditFeedUrl),
      ...(sync.redditUsername && { redditUsername: sync.redditUsername }),
      hasRedditToken: Boolean(sync.redditToken),
      ...(sync.youtubePlaylistId && { youtubePlaylistId: sync.youtubePlaylistId }),
      hasYoutubeApiKey: Boolean(sync.youtubeApiKey),
    },
    capture: {
      token: captureToken,
      enabled: true,
    },
  }
}
