import { json } from '@sveltejs/kit'
import type { CapturedItem, PreviewMetadata } from '../../../lib/types.ts'
import { parseBookmarksHtml } from '../../../lib/server/bookmarks-import.ts'
import { addCaptured } from '../../../lib/server/capture-inbox.ts'
import {
  extractDiscordMessageLinks,
  syncDiscordChannels,
  verifyDiscordChannel,
} from '../../../lib/server/discord.ts'
import {
  addDiscordChannel,
  clearDiscordConfig,
  clearTelegramConfig,
  getDiscordConfig,
  getPublicIntegrationsConfig,
  getTelegramSecretToken,
  regenerateCaptureToken,
  removeDiscordChannel,
  saveDiscordConfig,
  saveSyncConfig,
  saveTelegramConfig,
} from '../../../lib/server/integrations-store.ts'
import { fetchPreview } from '../../../lib/server/preview.ts'
import {
  processTelegramUpdate,
  syncTelegramUpdates,
  verifyTelegramBot,
  type TelegramUpdate,
} from '../../../lib/server/telegram.ts'

export async function GET(): Promise<Response> {
  return json(getPublicIntegrationsConfig(), { headers: { 'cache-control': 'no-store' } })
}

interface IntegrationsPostBody {
  action?: string
  botToken?: unknown
  allowedChatIds?: unknown
  autoReply?: unknown
  text?: unknown
  sender?: unknown
  publicKey?: unknown
  applicationId?: unknown
  channelId?: unknown
  name?: unknown
  collection?: unknown
  url?: unknown
  channelName?: unknown
  note?: unknown
  githubUsername?: unknown
  githubToken?: unknown
  redditFeedUrl?: unknown
  redditUsername?: unknown
  redditToken?: unknown
  youtubePlaylistId?: unknown
  youtubeApiKey?: unknown
  html?: unknown
}

function parseChatIds(value: unknown): string[] | undefined {
  if (Array.isArray(value)) {
    return [...new Set(value.map((item) => String(item).trim()).filter(Boolean))]
  }
  if (typeof value === 'string') {
    return [...new Set(value.split(',').map((item) => item.trim()).filter(Boolean))]
  }
  return undefined
}

export async function POST({ request, url }: { request: Request; url: URL }): Promise<Response> {
  const reply = (data: unknown, status = 200): Response =>
    json(data, { status, headers: { 'cache-control': 'no-store' } })

  if (request.headers.get('origin') !== url.origin) return reply({ error: 'Forbidden' }, 403)

  let body: IntegrationsPostBody
  try {
    body = (await request.json()) as IntegrationsPostBody
  } catch {
    return reply({ error: 'Invalid JSON' }, 400)
  }

  try {
    switch (body?.action) {
      case 'save_telegram': {
        const botToken = typeof body.botToken === 'string' ? body.botToken.trim() : ''
        let botUsername: string | undefined
        if (botToken) {
          const info = await verifyTelegramBot(botToken)
          botUsername = info.username || info.firstName || undefined
        }
        const allowedChatIds = parseChatIds(body.allowedChatIds)
        const autoReply = typeof body.autoReply === 'boolean' ? body.autoReply : undefined
        saveTelegramConfig({
          ...(botToken && { botToken }),
          ...(botUsername !== undefined && { botUsername }),
          ...(allowedChatIds !== undefined && { allowedChatIds }),
          ...(autoReply !== undefined && { autoReply }),
        })
        getTelegramSecretToken(true)
        return reply({ ok: true, config: getPublicIntegrationsConfig() })
      }

      case 'sync_telegram': {
        const items = await syncTelegramUpdates()
        return reply({ ok: true, items, config: getPublicIntegrationsConfig() })
      }

      case 'simulate_telegram': {
        const text = typeof body.text === 'string' ? body.text.trim() : ''
        if (!text) return reply({ error: 'Enter a message containing a link.' }, 400)
        const sender = typeof body.sender === 'string' ? body.sender.trim().replace(/^@/, '') : ''
        const simulated: TelegramUpdate = {
          message: {
            message_id: Date.now(),
            date: Math.floor(Date.now() / 1000),
            chat: { id: 0, type: 'private' },
            from: { id: 0, ...(sender ? { username: sender } : { first_name: 'You' }) },
            text,
          },
        }
        const items = await processTelegramUpdate(simulated, {
          botToken: '',
          allowedChatIds: [],
          autoReply: false,
        })
        if (!items.length) return reply({ error: 'No valid public link found in message.' }, 400)
        return reply({ ok: true, items, config: getPublicIntegrationsConfig() })
      }

      case 'disconnect_telegram': {
        clearTelegramConfig()
        return reply({ ok: true, config: getPublicIntegrationsConfig() })
      }

      case 'save_discord': {
        const botToken = typeof body.botToken === 'string' ? body.botToken.trim() : ''
        const publicKey = typeof body.publicKey === 'string' ? body.publicKey.trim() : ''
        const applicationId = typeof body.applicationId === 'string' ? body.applicationId.trim() : undefined
        if (publicKey && !/^[0-9a-f]{64}$/i.test(publicKey)) {
          return reply({ error: 'Discord public key must be a 64-character hex string.' }, 400)
        }
        saveDiscordConfig({
          ...(botToken && { botToken }),
          ...(publicKey && { publicKey }),
          ...(applicationId !== undefined && { applicationId }),
        })
        return reply({ ok: true, config: getPublicIntegrationsConfig() })
      }

      case 'add_discord_channel': {
        const channelId = typeof body.channelId === 'string' ? body.channelId.trim() : ''
        if (!/^\d{5,25}$/.test(channelId)) {
          return reply({ error: 'Enter a valid numeric Discord channel ID.' }, 400)
        }
        let name = typeof body.name === 'string' ? body.name.trim() : ''
        const collection = typeof body.collection === 'string' ? body.collection.trim() : ''
        if (!name) {
          const dc = getDiscordConfig()
          if (dc.botToken) {
            const resolved = await verifyDiscordChannel(dc.botToken, channelId).catch(() => null)
            if (resolved?.name) name = resolved.name
          }
        }
        addDiscordChannel({
          id: channelId,
          ...(name && { name }),
          ...(collection && { collection }),
        })
        return reply({ ok: true, config: getPublicIntegrationsConfig() })
      }

      case 'remove_discord_channel': {
        const channelId = typeof body.channelId === 'string' ? body.channelId.trim() : ''
        if (!channelId) return reply({ error: 'Missing channelId.' }, 400)
        removeDiscordChannel(channelId)
        return reply({ ok: true, config: getPublicIntegrationsConfig() })
      }

      case 'sync_discord': {
        const items = await syncDiscordChannels()
        return reply({ ok: true, items, config: getPublicIntegrationsConfig() })
      }

      case 'simulate_discord': {
        const rawUrl = typeof body.url === 'string' ? body.url.trim() : ''
        const rawText = typeof body.text === 'string' ? body.text.trim() : ''
        const rawNote = typeof body.note === 'string' ? body.note.trim() : ''
        const channelName = typeof body.channelName === 'string' ? body.channelName.trim() : ''
        const content = [rawUrl, rawText, rawNote].filter(Boolean).join(' ')
        if (!content) return reply({ error: 'Enter a link or message to simulate.' }, 400)

        const extracted = extractDiscordMessageLinks(
          { content, author: { username: 'discord-test' } },
          channelName || undefined,
        )
        if (!extracted.links.length) return reply({ error: 'No valid public link found.' }, 400)

        const pending: CapturedItem[] = []
        const now = Date.now()
        for (const link of extracted.links.slice(0, 10)) {
          const preview = await fetchPreview(link, AbortSignal.timeout(7000)).catch((): PreviewMetadata => ({}))
          const image = preview.image || link.image
          pending.push({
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
            ...(extracted.sender && { sender: extracted.sender }),
            capturedFrom: 'discord',
            receivedAt: now,
          })
        }
        const items = addCaptured(pending)
        return reply({ ok: true, items, config: getPublicIntegrationsConfig() })
      }

      case 'disconnect_discord': {
        clearDiscordConfig()
        return reply({ ok: true, config: getPublicIntegrationsConfig() })
      }

      case 'save_sync': {
        saveSyncConfig({
          ...(typeof body.githubUsername === 'string' && { githubUsername: body.githubUsername }),
          ...(typeof body.githubToken === 'string' && { githubToken: body.githubToken }),
          ...(typeof body.redditFeedUrl === 'string' && { redditFeedUrl: body.redditFeedUrl }),
          ...(typeof body.redditUsername === 'string' && { redditUsername: body.redditUsername }),
          ...(typeof body.redditToken === 'string' && { redditToken: body.redditToken }),
          ...(typeof body.youtubePlaylistId === 'string' && { youtubePlaylistId: body.youtubePlaylistId }),
          ...(typeof body.youtubeApiKey === 'string' && { youtubeApiKey: body.youtubeApiKey }),
        })
        return reply({ ok: true, config: getPublicIntegrationsConfig() })
      }

      case 'regenerate_capture_token': {
        regenerateCaptureToken()
        return reply({ ok: true, config: getPublicIntegrationsConfig() })
      }

      case 'import_bookmarks': {
        const html = typeof body.html === 'string' ? body.html : ''
        if (!html.trim()) return reply({ error: 'Provide a bookmarks HTML file.' }, 400)
        if (html.length > 10 * 1024 * 1024) {
          return reply({ error: 'Bookmarks HTML file exceeds 10 MB limit.' }, 400)
        }
        const bookmarks = parseBookmarksHtml(html)
        return reply({
          ok: true,
          bookmarks,
          count: bookmarks.length,
          config: getPublicIntegrationsConfig(),
        })
      }

      default:
        return reply({ error: 'Unknown action' }, 400)
    }
  } catch (err) {
    const message = err instanceof Error ? err.message : 'Integration request failed.'
    return reply({ error: message }, 400)
  }
}
