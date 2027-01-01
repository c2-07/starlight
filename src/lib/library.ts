import { defaultTheme, resolveTheme } from './themes.ts'
import type {
  Collection,
  Filters,
  InstagramMediaInfo,
  Library,
  ParsedLink,
  Pin,
  PinType,
  PreviewMetadata,
  SeedLibrary,
  Settings,
  SourceName,
  StorageLike,
} from './types.ts'

export const sources: readonly SourceName[] = ['YouTube', 'Instagram', 'GitHub', 'Notion', 'Medium']

const hosts: Record<SourceName, readonly string[]> = {
  YouTube: ['youtube.com', 'youtu.be', 'm.youtube.com', 'music.youtube.com'],
  Instagram: ['instagram.com', 'm.instagram.com', 'instagr.am'],
  GitHub: ['github.com', 'gist.github.com'],
  Notion: ['notion.so', 'notion.com', 'notion.site'],
  Medium: ['medium.com'],
}

const igReserved = new Set(['share', 'accounts', 'explore', 'stories', 'direct', 'api', 'graphql'])

export function instagramMedia(input: string | URL | null | undefined): InstagramMediaInfo | null {
  const pathname = typeof input === 'string' ? input : input?.pathname || ''
  const parts = pathname.split('/').filter(Boolean)
  let segment: string | undefined
  let id: string | undefined
  if (['p', 'reel', 'reels', 'tv'].includes(parts[0] || '') && parts[1]) {
    ;[segment, id] = parts
  } else if (
    parts[0] &&
    !igReserved.has(parts[0].toLowerCase()) &&
    ['p', 'reel', 'reels', 'tv'].includes(parts[1] || '') &&
    parts[2]
  ) {
    ;[, segment, id] = parts
  }
  if (!id || !/^[\w-]+$/.test(id)) return null
  const kind: 'p' | 'reel' = segment === 'p' ? 'p' : 'reel'
  const type: 'Post' | 'Reel' = kind === 'p' ? 'Post' : 'Reel'
  return { kind, id, type, canonicalUrl: `https://www.instagram.com/${kind}/${id}/` }
}

export function parseLink(input: unknown): ParsedLink | null {
  if (typeof input !== 'string') return null
  const value = input.trim()
  if (!value || value.length > 4096 || /[\s\\]/.test(value)) return null
  let u: URL
  try {
    u = new URL(/^[a-z]+:/i.test(value) ? value : `https://${value}`)
  } catch {
    return null
  }
  if (!['https:', 'http:'].includes(u.protocol) || u.port || u.username || u.password) return null
  u.protocol = 'https:'
  const host = u.hostname.replace(/^www\./, '')
  const source = sources.find(
    (s) =>
      hosts[s].includes(host) ||
      (s === 'Notion' && host.endsWith('.notion.site')) ||
      (s === 'Medium' && host.endsWith('.medium.com')),
  )
  if (!source) return null
  const parts = u.pathname.split('/').filter(Boolean)
  let type: PinType = 'Page'
  let title = parts.at(-1)?.replace(/[-_]+/g, ' ') || source
  let image: string | undefined
  const key = new URL(u)
  key.hostname = host
  for (const param of [...key.searchParams.keys()]) {
    if (/^(utm_|igsh|si$|fbclid$|source$|ref_src$)/i.test(param)) key.searchParams.delete(param)
  }
  key.pathname = key.pathname.replace(/\/$/, '')
  if (source === 'GitHub' && host === 'github.com' && parts.length >= 2) {
    title = parts.slice(0, 2).join('/') + (parts.length > 2 ? ` · ${title}` : '')
    if (parts.length === 2) type = 'Repository'
  }
  if (source === 'Instagram') {
    const media = instagramMedia(u)
    if (media) {
      type = media.type
      title = `Instagram ${type.toLowerCase()} · ${media.id}`
      key.hostname = 'instagram.com'
      key.pathname = `/${media.kind}/${media.id}`
      key.search = ''
    } else {
      type = 'Page'
      title = `Instagram page${parts.length ? ` · ${parts.at(-1)}` : ''}`
    }
  }
  if (source === 'Medium' && parts.length) {
    const slug = parts.at(-1) || ''
    if (/[-][0-9a-f]{8,16}$/i.test(slug)) {
      type = 'Article'
      title = slug.replace(/-[0-9a-f]{8,16}$/i, '').replaceAll('-', ' ')
      title = title.charAt(0).toUpperCase() + title.slice(1)
    }
  }
  if (source === 'Notion') title = title.replace(/\s[a-f0-9]{32}$/i, '')
  if (source === 'YouTube') {
    const id =
      host === 'youtu.be'
        ? parts[0]
        : ['shorts', 'embed', 'live'].includes(parts[0] || '')
          ? parts[1]
          : u.searchParams.get('v')
    if (id && /^[\w-]{11}$/.test(id)) {
      type = 'Video'
      title = `YouTube video · ${id}`
      image = `https://i.ytimg.com/vi/${id}/hqdefault.jpg`
      return { url: u.href, source, type, title, image, key: `youtube:${id}` }
    }
  }
  return { url: u.href, source, type, title, key: key.href }
}

export function matches(pin: Pin, query: string, collections: Collection[]): boolean {
  return createPinMatcher(query, collections)(pin)
}

export function createPinMatcher(query: string, collections: Collection[]): (pin: Pin) => boolean {
  const terms = query.trim().toLowerCase().split(/\s+/)
  // Imported collections can share an ID. Keep every name searchable.
  const names = new Map<string, string>()
  for (const { id, name } of collections) {
    const previous = names.get(id)
    names.set(id, previous ? `${previous} ${name}` : name)
  }
  return (pin) => {
    const text = [
      pin.title,
      pin.source,
      pin.url,
      pin.description,
      pin.note,
      pin.type,
      ...pin.tags,
      ...pin.collections.map((id) => names.get(id)),
    ].join(' ').toLowerCase()
    return terms.every((term) => {
      if (text.includes(term)) return true
      if (term.length < 4 || !/^[a-z]+$/.test(term)) return false
      return text.split(/[^a-z]+/).some((word) => closeWord(word, term))
    })
  }
}

// Accept a single missing, extra, replaced or transposed letter in longer words.
function closeWord(a: string, b: string): boolean {
  if (Math.abs(a.length - b.length) > 1) return false
  if (a.length < b.length) return closeWord(b, a)
  let i = 0
  while (i < b.length && a[i] === b[i]) i++
  if (a.length > b.length) return a.slice(i + 1) === b.slice(i)
  return (
    a.slice(i + 1) === b.slice(i + 1) ||
    (a[i] === b[i + 1] && a[i + 1] === b[i] && a.slice(i + 2) === b.slice(i + 2))
  )
}

export function timeAgo(date: number): string {
  const min = Math.floor((Date.now() - date) / 60000)
  if (min < 1) return 'Just now'
  if (min < 60) return `${min}m ago`
  if (min < 1440) return `${Math.floor(min / 60)}h ago`
  if (min < 10080) return `${Math.floor(min / 1440)}d ago`
  return new Date(date).toLocaleDateString('en-US', { month: 'short', day: 'numeric' })
}

export const storageKey = 'starlight.v1'

export const settingsVersion = 2

export const defaults: Settings = {
  view: 'Cards',
  shape: 'Portrait',
  order: 'Newest first',
  columns: 7,
  gap: 10,
  titles: false,
  tags: false,
  previews: true,
  summary: false,
  counts: false,
  expired: false,
  theme: defaultTheme,
  dmAutoCapture: true,
  dmCollection: '',
  dmTag: 'instagram-dm',
}

export function loadLibrary(storage: StorageLike, seed: () => SeedLibrary): Library {
  const saved = storage.getItem(storageKey)
  const library: SeedLibrary = saved ? (JSON.parse(saved) as SeedLibrary) : seed()
  if (!Array.isArray(library.pins) || !Array.isArray(library.collections)) throw Error('Invalid library')
  if (!library.exampleVersion && library.pins.some((p) => p.sample)) {
    // Older saves can still carry the sample flag after the user adds a note.
    const own = library.pins
      .filter((p) => !p.sample || p.note)
      .map((p) => (p.sample ? { ...p, sample: false } : p))
    const fresh = seed()
    const groups = new Map<string, string>()
    for (const group of fresh.collections) {
      const existing = library.collections.find(
        (c) => c.id === group.id || c.name.toLowerCase() === group.name.toLowerCase(),
      )
      if (!existing) library.collections.push(group)
      groups.set(group.id, existing?.id || group.id)
    }
    const keys = new Set(own.map((p) => p.key))
    const additions = fresh.pins
      .filter((p) => !keys.has(p.key))
      .map((p) => ({
        ...p,
        collections: p.collections.map((id) => groups.get(id) || id),
      }))
    library.pins = [...own, ...additions]
    library.exampleVersion = fresh.exampleVersion
  }
  const rawSettings = (library.settings || {}) as Partial<Settings> & { background?: unknown }
  const { background: legacyBackground, ...savedSettings } = rawSettings
  const settings: Settings = {
    ...defaults,
    view: library.layout === 'list' ? 'List' : 'Cards',
    ...savedSettings,
    theme: resolveTheme(savedSettings.theme, legacyBackground),
  }
  if (!library.settingsVersion || library.settingsVersion < settingsVersion) {
    settings.shape = defaults.shape
    if (!library.settings?.columns || library.settings.columns === 5) {
      settings.columns = defaults.columns
    }
  }
  return {
    ...library,
    settingsVersion,
    settings,
  }
}

export function inScope(pin: Pin, scope: string): boolean {
  if (pin.deleted) return scope === 'Trash'
  if (scope === 'All pins') return true
  if (scope === 'Inbox') return !pin.collections.length
  if (scope === 'Favorites') return pin.favorite
  return pin.source === scope || pin.collections.includes(scope)
}

export function buildScopeIndex(library: Library, pending: readonly string[] = [], includeTrash = false) {
  const counts = new Map<string, number>()
  const visible: Pin[] = []
  const pendingIds = new Set(pending)
  const now = Date.now()
  function increment(key: string) {
    counts.set(key, (counts.get(key) ?? 0) + 1)
  }

  for (const pin of library.pins) {
    if (pin.deleted) {
      increment('Trash')
      if (includeTrash) visible.push(pin)
      continue
    }
    // inScope also accepts a live collection named Trash, which bypasses availability.
    if (pin.collections.includes('Trash')) increment('Trash')
    if (!library.settings.expired && isPinUnavailable(pin, now)) {
      // Pending previews remain searchable but don't affect navigation counts.
      if (pendingIds.has(pin.id)) visible.push(pin)
      continue
    }
    visible.push(pin)
    increment('All pins')
    if (!pin.collections.length) increment('Inbox')
    if (pin.favorite) increment('Favorites')
    increment(pin.source)
    for (const id of pin.collections.length > 1 ? new Set(pin.collections) : pin.collections) {
      if (id === pin.source || id === 'All pins' || id === 'Inbox' || id === 'Favorites' || id === 'Trash') continue
      increment(id)
    }
  }
  return { counts, visible }
}

const BLOCKED_TITLE_RE =
  /^(just a moment|log ?in\b|sign ?in\b|instagram$|notion$|access denied|page not found|404\b|video unavailable|content unavailable)/i

export function isExpiredImageUrl(image: string | undefined, now = Date.now()): boolean {
  if (!image || !image.startsWith('https://')) return false
  let u: URL
  try {
    u = new URL(image)
  } catch {
    return true
  }
  const host = u.hostname.toLowerCase()
  const isMetaCdn =
    host === 'cdninstagram.com' ||
    host.endsWith('.cdninstagram.com') ||
    host === 'fbcdn.net' ||
    host.endsWith('.fbcdn.net')
  if (!isMetaCdn) return false
  const oe = u.searchParams.get('oe')
  if (!oe || !/^[0-9a-f]{7,10}$/i.test(oe)) return false
  const expiresAt = parseInt(oe, 16) * 1000
  return expiresAt > 1577836800000 && expiresAt < now
}

export function isYoutubePlaceholder(src: string | undefined, width: number, height: number): boolean {
  if (width !== 120 || height !== 90) return false
  const value = src || ''
  return /ytimg\.com\/vi\//i.test(value) && !/\/default\.jpg(?:$|\?)/i.test(value)
}

export function isPinUnavailable(pin: Pin, now = Date.now()): boolean {
  return (
    !parseLink(pin.url) ||
    Boolean(pin.invalid || pin.limited) ||
    BLOCKED_TITLE_RE.test((pin.title || '').trim()) ||
    isExpiredImageUrl(pin.image, now)
  )
}

export function findPins(
  library: Library,
  scope: string,
  filters: Filters,
  query: string,
  now = Date.now(),
  pending: readonly string[] = [],
): Pin[] {
  const { pins, collections, settings } = library
  const { source, type, tag, date } = filters
  const match = query ? createPinMatcher(query, collections) : undefined
  const hideUnavailable = scope !== 'Trash' && !settings.expired
  const since =
    date === 'Today'
      ? new Date(now).setHours(0, 0, 0, 0)
      : date === 'Last 7 days'
        ? now - 7 * 86400000
        : date === 'Last 30 days'
          ? now - 30 * 86400000
          : 0
  return pins
    .filter(
      (pin) =>
        inScope(pin, scope) &&
        (!hideUnavailable || pending.includes(pin.id) || !isPinUnavailable(pin, now)) &&
        (!source || pin.source === source) &&
        (!type || pin.type === type) &&
        (!tag || pin.tags.includes(tag)) &&
        pin.date >= since &&
        (!match || match(pin)),
    )
    .sort((a, b) => {
      if (settings.view !== 'Timeline' && settings.order === 'Title A–Z') return a.title.localeCompare(b.title)
      return settings.order === 'Oldest first' ? a.date - b.date : b.date - a.date
    })
}

export function parseTags(text: string): string[] {
  return [...new Set(text.split(',').map((tag) => tag.trim().replace(/^#/, '')).filter(Boolean))]
}

export function withPreview(pin: Pin, original: Pin, metadata: PreviewMetadata): Pin {
  if (pin.url !== original.url || pin.id !== original.id) return pin
  const fallbackTitle = parseLink(original.url)?.title
  const automatic =
    (original.title === fallbackTitle && pin.title === original.title) ||
    /^(log ?in\b|instagram$)/i.test(pin.title || '')
  const limited = !metadata.title && !metadata.image
  const { invalid: existingInvalid, ...rest } = pin
  return {
    ...rest,
    title: automatic && metadata.title ? metadata.title : pin.title,
    image: metadata.image || pin.image,
    ...(metadata.repository && { repository: metadata.repository }),
    description: metadata.description || pin.description,
    limited,
    ...(existingInvalid && limited ? { invalid: true } : {}),
  }
}

export function relatedPins(library: Library, pin: Pin): Pin[] {
  const related: { pin: Pin; score: number }[] = []
  for (const candidate of library.pins) {
    if (candidate.id === pin.id || candidate.deleted) continue

    let score = 0
    for (const tag of candidate.tags) if (pin.tags.includes(tag)) score += 2
    for (const id of candidate.collections) if (pin.collections.includes(id)) score++
    if (!score || (!library.settings.expired && isPinUnavailable(candidate))) continue
    related.push({ pin: candidate, score })
  }
  return related
    .sort((a, b) => b.score - a.score)
    .map((item) => item.pin)
}
