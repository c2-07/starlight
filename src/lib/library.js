export const sources = ['YouTube', 'Instagram', 'GitHub', 'Notion', 'Medium']
const hosts = {
  YouTube: ['youtube.com', 'youtu.be', 'm.youtube.com', 'music.youtube.com'],
  Instagram: ['instagram.com'],
  GitHub: ['github.com', 'gist.github.com'],
  Notion: ['notion.so', 'notion.com', 'notion.site'],
  Medium: ['medium.com'],
}

export function parseLink(input) {
  if (typeof input !== 'string') return null
  const value = input.trim()
  if (!value || value.length > 4096 || /[\s\\]/.test(value)) return null
  let u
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
  let type = 'Page'
  let title = parts.at(-1)?.replace(/[-_]+/g, ' ') || source
  let image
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
    type = parts[0] === 'reel' ? 'Reel' : parts[0] === 'p' ? 'Post' : 'Page'
    title = `Instagram ${type.toLowerCase()}${parts.length ? ` · ${parts.at(-1)}` : ''}`
  }
  if (source === 'Medium' && parts.length) {
    const slug = parts.at(-1)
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
        : ['shorts', 'embed', 'live'].includes(parts[0])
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

export function matches(pin, query, collections) {
  const text = [
    pin.title,
    pin.source,
    pin.url,
    pin.description,
    pin.note,
    pin.type,
    ...pin.tags,
    ...collections.filter((c) => pin.collections.includes(c.id)).map((c) => c.name),
  ]
    .join(' ')
    .toLowerCase()
  return query
    .trim()
    .toLowerCase()
    .split(/\s+/)
    .every((term) => {
      if (text.includes(term)) return true
      if (term.length < 4 || !/^[a-z]+$/.test(term)) return false
      return text.split(/[^a-z]+/).some((word) => closeWord(word, term))
    })
}

// Accept a single missing, extra, replaced or transposed letter in longer words.
function closeWord(a, b) {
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

export function timeAgo(date) {
  const min = Math.floor((Date.now() - date) / 60000)
  if (min < 1) return 'Just now'
  if (min < 60) return `${min}m ago`
  if (min < 1440) return `${Math.floor(min / 60)}h ago`
  if (min < 10080) return `${Math.floor(min / 1440)}d ago`
  return new Date(date).toLocaleDateString('en-US', { month: 'short', day: 'numeric' })
}

export const storageKey = 'starlight.v1'
export const defaults = {
  view: 'Cards', shape: 'Original', order: 'Newest first', columns: 5, gap: 10,
  titles: false, tags: false, previews: true, summary: false, counts: false, background: '#ffffff',
}

// A one-time copy protects a library created with the React prototype.
export function loadLibrary(storage, seed) {
  const saved = storage.getItem(storageKey) ?? storage.getItem('pinfolio.v1')
  const library = saved ? JSON.parse(saved) : seed()
  if (!Array.isArray(library.pins) || !Array.isArray(library.collections)) throw Error('Invalid library')
  if (!library.exampleVersion && library.pins.some(p => p.sample)) {
    // Older React saves can still carry the sample flag after the user adds a note.
    const own = library.pins.filter(p => !p.sample || p.note).map(p => p.sample ? { ...p, sample: false } : p)
    const fresh = seed()
    const groups = new Map()
    for (const group of fresh.collections) {
      const existing = library.collections.find(c => c.id === group.id || c.name.toLowerCase() === group.name.toLowerCase())
      if (!existing) library.collections.push(group)
      groups.set(group.id, existing?.id || group.id)
    }
    const keys = new Set(own.map(p => p.key))
    const additions = fresh.pins.filter(p => !keys.has(p.key)).map(p => ({
      ...p, collections: p.collections.map(id => groups.get(id)),
    }))
    library.pins = [...own, ...additions]
    library.exampleVersion = fresh.exampleVersion
  }
  return {
    ...library,
    settings: { ...defaults, view: library.layout === 'list' ? 'List' : 'Cards', ...library.settings },
  }
}

export function inScope(pin, scope) {
  if (pin.deleted) return scope === 'Trash'
  if (scope === 'All pins') return true
  if (scope === 'Inbox') return !pin.collections.length
  if (scope === 'Favorites') return pin.favorite
  return pin.source === scope || pin.collections.includes(scope)
}

export function findPins(library, scope, filters, query, now = Date.now()) {
  const { pins, collections, settings } = library
  const { source, type, tag, date } = filters
  const since = date === 'Today' ? new Date(now).setHours(0, 0, 0, 0)
    : date === 'Last 7 days' ? now - 7 * 86400000 : date === 'Last 30 days' ? now - 30 * 86400000 : 0
  return pins.filter((pin) =>
    inScope(pin, scope) && (!source || pin.source === source) && (!type || pin.type === type) &&
    (!tag || pin.tags.includes(tag)) && pin.date >= since && (!query || matches(pin, query, collections))
  ).sort((a, b) => {
    if (settings.view !== 'Timeline' && settings.order === 'Title A–Z') return a.title.localeCompare(b.title)
    return settings.order === 'Oldest first' ? a.date - b.date : b.date - a.date
  })
}

export function parseTags(text) {
  return [...new Set(text.split(',').map(tag => tag.trim().replace(/^#/, '')).filter(Boolean))]
}

export function withPreview(pin, original, metadata) {
  if (pin.url !== original.url || pin.id !== original.id) return pin
  const automatic = original.title === parseLink(original.url).title && pin.title === original.title
  return {
    ...pin,
    title: automatic && metadata.title ? metadata.title : pin.title,
    image: metadata.image || pin.image,
    ...(metadata.repository && { repository: metadata.repository }),
    description: metadata.description || pin.description,
    limited: !metadata.title,
  }
}

export function relatedPins(library, pin) {
  return library.pins.filter(p => p.id !== pin.id && !p.deleted).map(p => ({
    pin: p,
    score: p.tags.filter(t => pin.tags.includes(t)).length * 2 +
      p.collections.filter(id => pin.collections.includes(id)).length,
  })).filter(item => item.score).sort((a, b) => b.score - a.score).map(item => item.pin)
}
