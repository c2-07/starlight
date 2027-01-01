import { existsSync, mkdirSync, readFileSync, renameSync, writeFileSync } from 'node:fs'
import { dirname, resolve } from 'node:path'
import type { CapturedItem } from '../types.ts'
import { appendPinsToServerLibrary } from './library-store.ts'

const MAX_PENDING = 300
type Listener = (items: CapturedItem[]) => void
const listeners = new Set<Listener>()

function primaryStorePath(): string {
  return resolve(process.env.STARLIGHT_INBOX_FILE || '.starlight/capture-inbox.json')
}

function legacyStorePath(): string | null {
  if (process.env.STARLIGHT_INBOX_FILE) return null
  return resolve('.starlight/instagram-inbox.json')
}

function readJsonArray(file: string): CapturedItem[] {
  try {
    const raw = readFileSync(file, 'utf8')
    const parsed: unknown = JSON.parse(raw)
    return Array.isArray(parsed) ? (parsed as CapturedItem[]) : []
  } catch {
    return []
  }
}

function writeJsonArray(file: string, items: CapturedItem[]): void {
  mkdirSync(dirname(file), { recursive: true })
  const temp = `${file}.${process.pid}.${Date.now()}.tmp`
  writeFileSync(temp, JSON.stringify(items, null, 2))
  renameSync(temp, file)
}

function readMergedStore(): CapturedItem[] {
  const primary = readJsonArray(primaryStorePath())
  const legacyPath = legacyStorePath()
  if (!legacyPath || !existsSync(legacyPath)) return primary
  const legacy = readJsonArray(legacyPath)
  if (!legacy.length) return primary
  const byKey = new Map<string, CapturedItem>()
  for (const item of legacy) {
    if (item?.key) byKey.set(item.key, item)
  }
  for (const item of primary) {
    if (item?.key) byKey.set(item.key, item)
  }
  return [...byKey.values()]
}

export function listCaptured(): CapturedItem[] {
  return readMergedStore().sort((a, b) => (b.receivedAt || 0) - (a.receivedAt || 0))
}

export function addCaptured(incoming: CapturedItem | CapturedItem[]): CapturedItem[] {
  const batch = Array.isArray(incoming) ? incoming : [incoming]
  if (!batch.length) return []
  const current = readMergedStore()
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
  writeJsonArray(primaryStorePath(), next)

  try {
    appendPinsToServerLibrary(added)
  } catch {
    // Missing or unreadable server library is a safe no-op.
  }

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
  const removedIds = new Set<string>()

  const primaryPath = primaryStorePath()
  const primary = readJsonArray(primaryPath)
  if (primary.length) {
    const nextPrimary = primary.filter((item) => {
      if (remove.has(item.id)) {
        removedIds.add(item.id)
        return false
      }
      return true
    })
    if (nextPrimary.length !== primary.length) {
      writeJsonArray(primaryPath, nextPrimary)
    }
  }

  const legacyPath = legacyStorePath()
  if (legacyPath && existsSync(legacyPath)) {
    const legacy = readJsonArray(legacyPath)
    if (legacy.length) {
      const nextLegacy = legacy.filter((item) => {
        if (remove.has(item.id)) {
          removedIds.add(item.id)
          return false
        }
        return true
      })
      if (nextLegacy.length !== legacy.length) {
        writeJsonArray(legacyPath, nextLegacy)
      }
    }
  }

  return removedIds.size
}

export function subscribeCaptured(listener: Listener): () => void {
  listeners.add(listener)
  return () => listeners.delete(listener)
}
