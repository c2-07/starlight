import { mkdirSync, readFileSync, renameSync, writeFileSync } from 'node:fs'
import { dirname, resolve } from 'node:path'
import type { CapturedItem, Library, Pin } from '../types.ts'

export function libraryStorePath(): string {
  return resolve(process.env.STARLIGHT_LIBRARY_FILE || '.starlight/library.json')
}

export function readServerLibrary(): Library | null {
  try {
    const raw = readFileSync(libraryStorePath(), 'utf8')
    const parsed: unknown = JSON.parse(raw)
    if (
      !parsed ||
      typeof parsed !== 'object' ||
      !Array.isArray((parsed as Library).pins) ||
      !Array.isArray((parsed as Library).collections)
    ) {
      return null
    }
    return parsed as Library
  } catch {
    return null
  }
}

export function writeServerLibrary(lib: Library): Library {
  if (!lib || typeof lib !== 'object' || !Array.isArray(lib.pins) || !Array.isArray(lib.collections)) {
    throw new Error('Invalid library')
  }
  const updatedAt =
    typeof lib.updatedAt === 'number' && Number.isFinite(lib.updatedAt) && lib.updatedAt > 0
      ? lib.updatedAt
      : Date.now()
  const next: Library = { ...lib, updatedAt }
  const file = libraryStorePath()
  mkdirSync(dirname(file), { recursive: true })
  const temp = `${file}.${process.pid}.${Date.now()}.tmp`
  writeFileSync(temp, JSON.stringify(next, null, 2))
  renameSync(temp, file)
  return next
}

export function appendPinsToServerLibrary(
  items: CapturedItem[],
  defaults?: { collectionId?: string; defaultTags?: string[] },
): number {
  const lib = readServerLibrary()
  if (!lib || !Array.isArray(items) || !items.length) return 0

  const existingKeys = new Set(lib.pins.filter((p) => !p.sample).map((p) => p.key))
  const addedKeys = new Set<string>()
  const additions: Pin[] = []

  const resolveCollection = (hint: string | undefined): string | undefined => {
    const target = hint?.trim()
    if (!target) return undefined
    const lower = target.toLowerCase()
    return lib.collections.find((c) => c.id === target || c.name.toLowerCase() === lower)?.id
  }

  const fallbackCollection = resolveCollection(defaults?.collectionId)

  for (const item of items) {
    if (!item?.key || !item?.url || existingKeys.has(item.key)) continue
    const collectionId = resolveCollection(item.collectionHint) ?? fallbackCollection
    const rawTags = [...(item.tags || []), ...(defaults?.defaultTags || [])]
    const tags = [...new Set(rawTags.map((t) => t.trim().replace(/^#/, '')).filter(Boolean))]
    const pin: Pin = {
      id: item.id || crypto.randomUUID(),
      url: item.url,
      source: item.source,
      type: item.type,
      title: item.title,
      key: item.key,
      ...(item.image && { image: item.image }),
      ...(item.description && { description: item.description }),
      ...(item.repository && { repository: item.repository }),
      ...(item.meta && { meta: item.meta }),
      ...(item.limited && { limited: true }),
      note: item.note || '',
      favorite: false,
      tags,
      collections: collectionId ? [collectionId] : [],
      date: item.receivedAt || Date.now(),
      capturedFrom: item.capturedFrom,
      ...(item.sender && { sender: item.sender }),
    }
    existingKeys.add(item.key)
    addedKeys.add(item.key)
    additions.push(pin)
  }

  if (!additions.length) return 0

  const remaining = lib.pins.filter((p) => !(p.sample && addedKeys.has(p.key)))
  writeServerLibrary({
    ...lib,
    pins: [...additions, ...remaining],
    updatedAt: Date.now(),
  })
  return additions.length
}
