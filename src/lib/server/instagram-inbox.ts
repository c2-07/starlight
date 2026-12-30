import { mkdirSync, readFileSync, renameSync, writeFileSync } from 'node:fs'
import { dirname, resolve } from 'node:path'
import type { CapturedItem, WebhookConfig } from '../types.ts'
import {
  getActiveInstagramAuth,
  getAppId,
  getAppSecret,
  getPublicAccountStatus,
  getVerifyToken,
} from './instagram-auth.ts'

const MAX_PENDING = 200
type Listener = (items: CapturedItem[]) => void
const listeners = new Set<Listener>()

function storePath(): string {
  return resolve(process.env.STARLIGHT_INBOX_FILE || '.starlight/instagram-inbox.json')
}

function readStore(): CapturedItem[] {
  try {
    const raw = readFileSync(storePath(), 'utf8')
    const parsed: unknown = JSON.parse(raw)
    return Array.isArray(parsed) ? (parsed as CapturedItem[]) : []
  } catch {
    return []
  }
}

function writeStore(items: CapturedItem[]): void {
  const file = storePath()
  mkdirSync(dirname(file), { recursive: true })
  const temp = `${file}.${process.pid}.${Date.now()}.tmp`
  writeFileSync(temp, JSON.stringify(items, null, 2))
  renameSync(temp, file)
}

export function listCaptured(): CapturedItem[] {
  return readStore().sort((a, b) => (b.receivedAt || 0) - (a.receivedAt || 0))
}

export function addCaptured(incoming: CapturedItem | CapturedItem[]): CapturedItem[] {
  const batch = Array.isArray(incoming) ? incoming : [incoming]
  if (!batch.length) return []
  const current = readStore()
  const byKey = new Map<string, CapturedItem>(current.map((item) => [item.key, item]))
  const added: CapturedItem[] = []

  for (const item of batch) {
    if (!item?.key || !item?.url) continue
    const existing = byKey.get(item.key)
    const entry: CapturedItem = {
      ...existing,
      ...item,
      id: existing?.id || item.id || crypto.randomUUID(),
      receivedAt: item.receivedAt || Date.now(),
    }
    byKey.set(entry.key, entry)
    added.push(entry)
  }

  if (!added.length) return []
  const next = [...byKey.values()]
    .sort((a, b) => (b.receivedAt || 0) - (a.receivedAt || 0))
    .slice(0, MAX_PENDING)
  writeStore(next)

  for (const notify of listeners) {
    try {
      notify(added)
    } catch {
      // Ignore closed or broken stream listeners.
    }
  }
  return added
}

export function ackCaptured(ids: string[]): number {
  if (!Array.isArray(ids) || !ids.length) return 0
  const remove = new Set(ids)
  const current = readStore()
  const next = current.filter((item) => !remove.has(item.id))
  const removed = current.length - next.length
  if (removed > 0) writeStore(next)
  return removed
}

export function subscribeCaptured(listener: Listener): () => void {
  listeners.add(listener)
  return () => listeners.delete(listener)
}

export function getWebhookConfig(): WebhookConfig {
  const verifyToken = getVerifyToken(true)
  const appId = getAppId()
  const appSecret = getAppSecret()
  const hasVerifyToken = Boolean(verifyToken)
  const hasAppSecret = Boolean(appSecret)
  const oauthConfigured = Boolean(appId && hasAppSecret)
  const account = getPublicAccountStatus()
  const hasAccessToken = Boolean(getActiveInstagramAuth())
  const autoReply = process.env.INSTAGRAM_AUTO_REPLY === 'true'
  return {
    configured: account.connected || oauthConfigured,
    oauthConfigured,
    hasVerifyToken,
    hasAppSecret,
    hasAccessToken,
    autoReply,
    verifyToken,
    ...(appId && { appId }),
    account,
  }
}
