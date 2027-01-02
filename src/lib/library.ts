import { defaultTheme, resolveTheme } from './themes.ts'
import type {
  CardShape,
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
  SortOrder,
  SourceName,
  StorageLike,
  ViewMode,
} from './types.ts'

export const coreSources: readonly SourceName[] = ['YouTube', 'Instagram', 'GitHub', 'Notion', 'Medium']

export const sources: readonly SourceName[] = [
  'YouTube',
  'Instagram',
  'GitHub',
  'Notion',
  'Medium',
  'X',
  'Bluesky',
  'Reddit',
  'Hacker News',
  'Substack',
  'Spotify',
  'Figma',
  'Dribbble',
  'Pinterest',
  'Letterboxd',
  'Goodreads',
  'arXiv',
  'npm',
  'Discord',
  'Web',
]

const namedSources: readonly Exclude<SourceName, 'Web'>[] = [
  'YouTube',
  'Instagram',
  'GitHub',
  'Notion',
  'Medium',
  'X',
  'Bluesky',
  'Reddit',
  'Hacker News',
  'Substack',
  'Spotify',
  'Figma',
  'Dribbble',
  'Pinterest',
  'Letterboxd',
  'Goodreads',
  'arXiv',
  'npm',
  'Discord',
]

const hosts: Record<Exclude<SourceName, 'Web'>, readonly string[]> = {
  YouTube: ['youtube.com', 'youtu.be', 'm.youtube.com', 'music.youtube.com'],
  Instagram: ['instagram.com', 'm.instagram.com', 'instagr.am'],
  GitHub: ['github.com', 'gist.github.com'],
  Notion: ['notion.so', 'notion.com', 'notion.site'],
  Medium: ['medium.com'],
  X: ['x.com', 'twitter.com', 'mobile.twitter.com', 'mobile.x.com', 'fxtwitter.com', 'vxtwitter.com'],
  Bluesky: ['bsky.app'],
  Reddit: ['reddit.com', 'old.reddit.com', 'np.reddit.com', 'm.reddit.com', 'redd.it'],
  'Hacker News': ['news.ycombinator.com'],
  Substack: ['substack.com'],
  Spotify: ['open.spotify.com', 'spotify.com', 'spotify.link'],
  Figma: ['figma.com'],
  Dribbble: ['dribbble.com'],
  Pinterest: ['pinterest.com', 'pin.it'],
  Letterboxd: ['letterboxd.com', 'boxd.it'],
  Goodreads: ['goodreads.com'],
  arXiv: ['arxiv.org'],
  npm: ['npmjs.com'],
  Discord: ['discord.com', 'discordapp.com', 'discord.gg'],
}

const igReserved = new Set(['share', 'accounts', 'explore', 'stories', 'direct', 'api', 'graphql'])

const TLD_RE = /^(?:[a-z]{2,63}|xn--[a-z0-9-]+)$/i
const LABEL_RE = /^[a-z0-9](?:[a-z0-9-]{0,61}[a-z0-9])?$/i
const IPV4_LIKE_RE = /^(?:0x[0-9a-f]+|0[0-7]*|\d+)(?:\.(?:0x[0-9a-f]+|0[0-7]*|\d+))*$/i

function isPublicHost(hostname: string): boolean {
  const h = hostname.toLowerCase()
  if (!h || h.includes(':') || h.startsWith('[') || h.endsWith(']')) return false
  if (
    h === 'localhost' ||
    h.endsWith('.localhost') ||
    h.endsWith('.local') ||
    h.endsWith('.internal') ||
    h.endsWith('.home.arpa') ||
    h.endsWith('.arpa')
  ) {
    return false
  }
  if (IPV4_LIKE_RE.test(h)) return false
  const labels = h.split('.')
  if (labels.length < 2) return false
  if (!labels.every((label) => LABEL_RE.test(label))) return false
  const tld = labels.at(-1) || ''
  return TLD_RE.test(tld)
}

function readableSlug(raw: string): string {
  let decoded = raw
  try {
    decoded = decodeURIComponent(raw)
  } catch {
    // Keep raw segment if percent-encoding is malformed.
  }
  const cleaned = decoded
    .replace(/\.(html?|php|aspx?)$/i, '')
    .replace(/[-_]+/g, ' ')
    .trim()
  if (!cleaned) return ''
  return cleaned.charAt(0).toUpperCase() + cleaned.slice(1)
}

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
  if (!isPublicHost(u.hostname)) return null
  u.protocol = 'https:'
  const host = u.hostname.toLowerCase().replace(/^www\./, '')
  const matched = namedSources.find(
    (s) =>
      hosts[s].includes(host) ||
      (s === 'Notion' && host.endsWith('.notion.site')) ||
      (s === 'Medium' && host.endsWith('.medium.com')) ||
      (s === 'Substack' && host.endsWith('.substack.com')) ||
      (s === 'Pinterest' && host.endsWith('.pinterest.com')),
  )
  const source: SourceName = matched ?? 'Web'
  const parts = u.pathname.split('/').filter(Boolean)
  let type: PinType = 'Page'
  let title = parts.at(-1)?.replace(/[-_]+/g, ' ') || source
  let image: string | undefined
  const key = new URL(u)
  key.hostname = host
  for (const param of [...key.searchParams.keys()]) {
    if (/^(utm_|igsh|si$|fbclid$|source$|ref_src$|ref$|s$)/i.test(param)) key.searchParams.delete(param)
  }
  if (source === 'X') key.searchParams.delete('t')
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

  if (source === 'X') {
    if (parts.length >= 3 && parts[1] === 'status' && /^\d+$/.test(parts[2])) {
      return { url: u.href, source, type: 'Post', title: `@${parts[0]} on X`, key: `x:${parts[2]}` }
    }
    if (parts[0] === 'i' && parts[1] === 'web' && parts[2] === 'status' && /^\d+$/.test(parts[3] || '')) {
      return { url: u.href, source, type: 'Post', title: 'Post on X', key: `x:${parts[3]}` }
    }
    title = parts[0] ? `@${parts[0]} on X` : 'X'
  }

  if (source === 'Bluesky') {
    if (parts[0] === 'profile' && parts[1] && parts[2] === 'post' && parts[3]) {
      return {
        url: u.href,
        source,
        type: 'Post',
        title: `@${parts[1]} on Bluesky`,
        key: `bsky:${parts[1].toLowerCase()}/${parts[3]}`,
      }
    }
    title = parts[0] === 'profile' && parts[1] ? `@${parts[1]} on Bluesky` : 'Bluesky'
  }

  if (source === 'Reddit') {
    if (parts[0] === 'r' && parts[1] && parts[2] === 'comments' && parts[3]) {
      const slug = parts[4] ? readableSlug(parts[4]) : ''
      return {
        url: u.href,
        source,
        type: 'Post',
        title: slug || `Reddit post · ${parts[3]}`,
        key: `reddit:${parts[3]}`,
      }
    }
    if (host === 'redd.it' && parts[0] && /^[a-z0-9]+$/i.test(parts[0])) {
      return {
        url: u.href,
        source,
        type: 'Post',
        title: `Reddit post · ${parts[0]}`,
        key: `reddit:${parts[0]}`,
      }
    }
    title = parts[0] === 'r' && parts[1] ? `r/${parts[1]}` : 'Reddit'
  }

  if (source === 'Hacker News') {
    type = 'Discussion'
    const id = u.searchParams.get('id')
    if (id && /^\d+$/.test(id)) {
      return { url: u.href, source, type, title: `Hacker News · #${id}`, key: `hn:${id}` }
    }
    title = 'Hacker News'
  }

  if (source === 'Substack') {
    type = 'Article'
    const slug = parts[0] === 'p' && parts[1] ? readableSlug(parts[1]) : parts.length ? readableSlug(parts.at(-1)!) : ''
    title = slug || (host.endsWith('.substack.com') ? host.replace(/\.substack\.com$/, '') : 'Substack')
  }

  if (source === 'Spotify') {
    const sp = parts[0]?.startsWith('intl-') ? parts.slice(1) : parts
    const kind = sp[0]
    const id = sp[1]
    const kindMap: Record<string, PinType> = {
      track: 'Track',
      album: 'Album',
      playlist: 'Playlist',
      episode: 'Podcast',
      show: 'Podcast',
    }
    if (kind && kind in kindMap && id && /^[a-z0-9]+$/i.test(id)) {
      return {
        url: u.href,
        source,
        type: kindMap[kind],
        title: `Spotify ${kind} · ${id}`,
        key: `spotify:${kind}:${id}`,
      }
    }
  }

  if (source === 'Figma') {
    type = 'Design'
    if (['file', 'design', 'proto', 'board', 'slides'].includes(parts[0] || '') && parts[1]) {
      const slug = parts[2] ? readableSlug(parts[2]) : ''
      return {
        url: u.href,
        source,
        type,
        title: slug || `Figma design · ${parts[1]}`,
        key: `figma:${parts[1]}`,
      }
    }
  }

  if (source === 'Dribbble') {
    type = 'Design'
    if (parts[0] === 'shots' && parts[1]) {
      const slug = readableSlug(parts[1].replace(/^\d+-/, ''))
      if (slug) title = slug
    }
  }

  if (source === 'Pinterest') {
    type = 'Pin'
    if (parts[0] === 'pin' && parts[1]) {
      title = `Pinterest pin · ${parts[1]}`
    }
  }

  if (source === 'Letterboxd') {
    type = 'Film'
    if (parts[0] === 'film' && parts[1]) {
      const slug = readableSlug(parts[1])
      if (slug) title = slug
    }
  }

  if (source === 'Goodreads') {
    type = 'Book'
    if (parts[0] === 'book' && parts[1] === 'show' && parts[2]) {
      const slug = readableSlug(parts[2].replace(/^\d+[.-]/, ''))
      if (slug) title = slug
    }
  }

  if (source === 'arXiv') {
    type = 'Paper'
    if ((parts[0] === 'abs' || parts[0] === 'pdf') && parts.length >= 2) {
      const id = parts.slice(1).join('/').replace(/\.pdf$/i, '')
      if (id) {
        return { url: u.href, source, type, title: `arXiv · ${id}`, key: `arxiv:${id}` }
      }
    }
  }

  if (source === 'npm') {
    type = 'Package'
    if (parts[0] === 'package' && parts[1]) {
      const pkg = parts[1].startsWith('@') && parts[2] ? `${parts[1]}/${parts[2]}` : parts[1]
      return { url: u.href, source, type, title: pkg, key: `npm:${pkg}` }
    }
  }

  if (source === 'Discord') {
    if (host === 'discord.gg' && parts[0]) {
      return {
        url: u.href,
        source,
        type: 'Server',
        title: `Discord invite · ${parts[0]}`,
        key: `discord:invite:${parts[0]}`,
      }
    }
    if (parts.length === 2 && parts[0] === 'users' && /^[1-9]\d{0,19}$/.test(parts[1])) {
      const id = parts[1]
      return {
        url: `https://discord.com/users/${id}`,
        source,
        type: 'Profile',
        title: `Discord user · ${id}`,
        key: `discord:user:${id}`,
      }
    }
    if (parts[0] === 'invite' && parts[1]) {
      return {
        url: u.href,
        source,
        type: 'Server',
        title: `Discord invite · ${parts[1]}`,
        key: `discord:invite:${parts[1]}`,
      }
    }
    if (parts[0] === 'channels' && parts[1] && parts[2] && parts[3]) {
      return {
        url: u.href,
        source,
        type: 'Message',
        title: 'Discord message',
        key: `discord:msg:${parts[1]}/${parts[2]}/${parts[3]}`,
      }
    }
    type = 'Server'
  }

  if (source === 'Web') {
    type = 'Link'
    const slug = parts.length ? readableSlug(parts.at(-1)!) : ''
    title = slug || host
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
      pin.meta?.author,
      pin.meta?.handle,
      pin.meta?.discord?.tag,
      pin.meta?.discord?.badges?.join(' '),
      pin.meta?.subreddit,
      pin.meta?.domain,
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

export const viewDefaults: Pick<
  Settings,
  'view' | 'shape' | 'order' | 'columns' | 'gap' | 'titles' | 'tags' | 'previews' | 'summary' | 'expired' | 'theme'
> = {
  view: 'Cards',
  shape: 'Portrait',
  order: 'Newest first',
  columns: 7,
  gap: 10,
  titles: false,
  tags: false,
  previews: true,
  summary: false,
  expired: false,
  theme: defaultTheme,
}

export const defaults: Settings = {
  ...viewDefaults,
  counts: false,
  sidebarCollapsed: false,
  dmAutoCapture: true,
  dmCollection: '',
  dmTag: 'instagram-dm',
  cacheThumbnails: true,
  serverSync: true,
}

const validViews = new Set<ViewMode>(['Cards', 'List', 'Timeline', 'Canvas'])
const validShapes = new Set<CardShape>(['Portrait', 'Original', 'Square', 'Landscape'])
const validOrders = new Set<SortOrder>(['Newest first', 'Oldest first', 'Title A–Z'])

function clampInt(value: unknown, min: number, max: number, fallback: number): number {
  if (typeof value !== 'number' || !Number.isFinite(value)) return fallback
  return Math.min(max, Math.max(min, Math.round(value)))
}

export function normalizeSettings(
  raw: (Partial<Settings> & { background?: unknown }) | undefined,
  legacyLayout?: string,
): Settings {
  const input = raw && typeof raw === 'object' ? raw : {}
  const fallbackView: ViewMode = legacyLayout === 'list' ? 'List' : defaults.view
  return {
    view: validViews.has(input.view as ViewMode) ? (input.view as ViewMode) : fallbackView,
    shape: validShapes.has(input.shape as CardShape) ? (input.shape as CardShape) : defaults.shape,
    order: validOrders.has(input.order as SortOrder) ? (input.order as SortOrder) : defaults.order,
    columns: clampInt(input.columns, 1, 12, defaults.columns),
    gap: clampInt(input.gap, 4, 30, defaults.gap),
    titles: typeof input.titles === 'boolean' ? input.titles : defaults.titles,
    tags: typeof input.tags === 'boolean' ? input.tags : defaults.tags,
    previews: typeof input.previews === 'boolean' ? input.previews : defaults.previews,
    summary: typeof input.summary === 'boolean' ? input.summary : defaults.summary,
    counts: typeof input.counts === 'boolean' ? input.counts : defaults.counts,
    expired: typeof input.expired === 'boolean' ? input.expired : defaults.expired,
    sidebarCollapsed:
      typeof input.sidebarCollapsed === 'boolean' ? input.sidebarCollapsed : defaults.sidebarCollapsed,
    theme: resolveTheme(input.theme, input.background),
    dmAutoCapture:
      typeof input.dmAutoCapture === 'boolean' ? input.dmAutoCapture : defaults.dmAutoCapture,
    dmCollection: typeof input.dmCollection === 'string' ? input.dmCollection : defaults.dmCollection,
    dmTag: typeof input.dmTag === 'string' ? input.dmTag : defaults.dmTag,
    cacheThumbnails:
      typeof input.cacheThumbnails === 'boolean' ? input.cacheThumbnails : defaults.cacheThumbnails,
    serverSync: typeof input.serverSync === 'boolean' ? input.serverSync : defaults.serverSync,
  }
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
  const settings = normalizeSettings(
    library.settings as (Partial<Settings> & { background?: unknown }) | undefined,
    library.layout,
  )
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
  const hasCachedImage = Boolean(pin.cachedImage?.startsWith('/api/media/'))
  return (
    !parseLink(pin.url) ||
    Boolean(pin.invalid || pin.limited) ||
    BLOCKED_TITLE_RE.test((pin.title || '').trim()) ||
    (!hasCachedImage && isExpiredImageUrl(pin.image, now))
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
  if (pin.type === 'Profile' && !metadata.meta?.discord && (pin.meta?.handle || !metadata.title)) return pin
  const fallbackTitle = parseLink(original.url)?.title
  const automatic =
    (original.title === fallbackTitle && pin.title === original.title) ||
    (pin.type === 'Profile' && original.title === original.meta?.author && pin.title === original.title) ||
    /^(log ?in\b|instagram$)/i.test(pin.title || '')
  const hasMeta = Boolean(
    metadata.meta &&
      Object.values(metadata.meta).some((value) =>
        Array.isArray(value) ? value.length > 0 : value !== undefined && value !== '',
      ),
  )
  const mergedMeta = metadata.meta ? { ...pin.meta, ...metadata.meta } : pin.meta
  const limited = !metadata.title && !metadata.image && !hasMeta && !metadata.repository
  const { invalid: existingInvalid, ...rest } = pin
  return {
    ...rest,
    title: automatic && metadata.title ? metadata.title : pin.title,
    image: metadata.image || pin.image,
    ...(pin.type === 'Profile' && metadata.image && metadata.image !== pin.image && { cachedImage: undefined }),
    ...(metadata.repository && { repository: metadata.repository }),
    ...(mergedMeta && { meta: mergedMeta }),
    description: metadata.meta?.discord ? metadata.description : metadata.description || pin.description,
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
