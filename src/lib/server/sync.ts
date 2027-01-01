import { parseLink } from '../library.ts'
import type { CapturedItem, PinMeta } from '../types.ts'
import { assertSafePublicUrl } from './ssrf.ts'

export interface SyncGitHubOptions {
  username?: string
  token?: string
  limit?: number
  collection?: string
  fetchImpl?: typeof fetch
  signal?: AbortSignal
}

export interface SyncRedditOptions {
  feedUrl?: string
  username?: string
  token?: string
  limit?: number
  collection?: string
  fetchImpl?: typeof fetch
  signal?: AbortSignal
}

export interface SyncYouTubeOptions {
  playlistId?: string
  apiKey?: string
  token?: string
  limit?: number
  collection?: string
  fetchImpl?: typeof fetch
  signal?: AbortSignal
}

function decodeXmlEntities(input: string): string {
  const unwrapped = input.replace(/^<!\[CDATA\[([\s\S]*?)\]\]>$/i, '$1')
  return unwrapped.replace(/&(?:#x([0-9a-f]+)|#(\d+)|([a-z]+));/gi, (match, hex, dec, named) => {
    if (hex) {
      const code = parseInt(hex, 16)
      return Number.isFinite(code) ? String.fromCodePoint(code) : match
    }
    if (dec) {
      const code = parseInt(dec, 10)
      return Number.isFinite(code) ? String.fromCodePoint(code) : match
    }
    switch (named?.toLowerCase()) {
      case 'amp':
        return '&'
      case 'lt':
        return '<'
      case 'gt':
        return '>'
      case 'quot':
        return '"'
      case 'apos':
        return "'"
      case 'nbsp':
        return ' '
      default:
        return match
    }
  })
}

interface GithubStarredRepo {
  full_name?: string
  html_url?: string
  description?: string | null
  language?: string | null
  stargazers_count?: number
  forks_count?: number
  topics?: string[]
  updated_at?: string
}

export async function syncGitHubStars(options: SyncGitHubOptions): Promise<CapturedItem[]> {
  const token = options.token?.trim() || ''
  const username = options.username?.trim().replace(/^@/, '') || ''
  if (!token && !username) {
    throw new Error('Configure a GitHub username or personal access token first.')
  }

  const limit = Math.min(100, Math.max(1, Math.floor(Number(options.limit) || 30)))
  const fetchImpl = options.fetchImpl ?? fetch
  const signal = options.signal ?? AbortSignal.timeout(12000)
  const collection = options.collection?.trim() || undefined

  const endpoint = token
    ? `https://api.github.com/user/starred?per_page=${limit}`
    : `https://api.github.com/users/${encodeURIComponent(username)}/starred?per_page=${limit}`

  const headers: Record<string, string> = {
    Accept: 'application/vnd.github+json',
    'User-Agent': 'Starlight/1.0',
  }
  if (token) headers.Authorization = `Bearer ${token}`

  const res = await fetchImpl(endpoint, { headers, signal, redirect: 'error' })
  if (!res.ok) {
    await res.body?.cancel()
    throw new Error(`GitHub stars sync failed (HTTP ${res.status}).`)
  }

  const data: unknown = await res.json()
  if (!Array.isArray(data)) return []

  const now = Date.now()
  const items: CapturedItem[] = []
  for (let i = 0; i < data.length; i++) {
    const repo = data[i] as GithubStarredRepo
    const rawUrl = repo.html_url || (repo.full_name ? `https://github.com/${repo.full_name}` : '')
    const link = parseLink(rawUrl)
    if (!link) continue

    const topics = Array.isArray(repo.topics)
      ? [...new Set(repo.topics.filter((t): t is string => typeof t === 'string' && Boolean(t.trim())).map((t) => t.trim()))].slice(0, 8)
      : []

    items.push({
      id: crypto.randomUUID(),
      ...link,
      title: (repo.full_name || link.title).slice(0, 250),
      ...(repo.description && { description: String(repo.description).trim().slice(0, 800) }),
      repository: {
        language: repo.language ?? null,
        stars: typeof repo.stargazers_count === 'number' ? repo.stargazers_count : 0,
        forks: typeof repo.forks_count === 'number' ? repo.forks_count : 0,
      },
      note: '',
      ...(topics.length && { tags: topics }),
      ...(collection && { collectionHint: collection }),
      capturedFrom: 'github-stars',
      receivedAt: now - i,
    })
  }

  return items
}

interface RedditSavedChild {
  kind?: string
  data?: {
    id?: string
    title?: string
    link_title?: string
    selftext?: string
    body?: string
    permalink?: string
    link_permalink?: string
    url?: string
    is_self?: boolean
    subreddit?: string
    author?: string
    ups?: number
    score?: number
    num_comments?: number
    created_utc?: number
  }
}

interface RedditSavedListing {
  data?: {
    children?: RedditSavedChild[]
  }
}

function isRedditOwnedHost(rawUrl: string): boolean {
  try {
    const host = new URL(rawUrl).hostname.toLowerCase().replace(/^www\./, '')
    return (
      host === 'reddit.com' ||
      host.endsWith('.reddit.com') ||
      host === 'redd.it' ||
      host.endsWith('.redd.it')
    )
  } catch {
    return true
  }
}

function parseRedditListingJson(listing: RedditSavedListing, limit: number, collection?: string): CapturedItem[] {
  const children = Array.isArray(listing?.data?.children) ? listing.data.children.slice(0, limit) : []
  const items: CapturedItem[] = []
  const seen = new Set<string>()

  for (const child of children) {
    const d = child?.data
    if (!d) continue

    const permalinkPath = d.permalink || ''
    const permalinkUrl = permalinkPath
      ? permalinkPath.startsWith('http')
        ? permalinkPath
        : `https://www.reddit.com${permalinkPath.startsWith('/') ? '' : '/'}${permalinkPath}`
      : d.link_permalink || ''

    const externalCandidate =
      typeof d.url === 'string' && d.url.trim() && !d.is_self && !isRedditOwnedHost(d.url) ? d.url.trim() : ''

    const link = (externalCandidate ? parseLink(externalCandidate) : null) || (permalinkUrl ? parseLink(permalinkUrl) : null)
    if (!link || seen.has(link.key)) continue
    seen.add(link.key)

    const rawTitle = (d.title || d.link_title || link.title).trim().slice(0, 250)
    const rawSub = d.subreddit?.trim().replace(/^r\//i, '')
    const subreddit = rawSub ? `r/${rawSub}` : undefined
    const author = d.author?.trim() ? `u/${d.author.trim().replace(/^u\//i, '')}` : undefined
    const points = typeof d.ups === 'number' ? d.ups : typeof d.score === 'number' ? d.score : undefined
    const comments = typeof d.num_comments === 'number' ? d.num_comments : undefined
    const description = (d.selftext || d.body || (subreddit && author ? `${subreddit} · by ${author}` : subreddit || ''))
      .trim()
      .slice(0, 800)

    const meta: PinMeta = {
      ...(subreddit && { subreddit }),
      ...(author && { author }),
      ...(points !== undefined && { points }),
      ...(comments !== undefined && { comments }),
    }

    const receivedAt =
      typeof d.created_utc === 'number' && d.created_utc > 0 ? Math.floor(d.created_utc * 1000) : Date.now()

    items.push({
      id: crypto.randomUUID(),
      ...link,
      title: rawTitle || link.title,
      ...(description && { description }),
      ...(Object.keys(meta).length && { meta }),
      note: '',
      ...(rawSub && { tags: [rawSub] }),
      ...(collection && { collectionHint: collection }),
      capturedFrom: 'reddit-saved',
      receivedAt,
    })
  }

  return items
}

function parseRedditXmlFeed(xml: string, limit: number, collection?: string): CapturedItem[] {
  const blocks = [...xml.matchAll(/<(?:entry|item)\b[^>]*>([\s\S]*?)<\/(?:entry|item)>/gi)].slice(0, limit)
  const items: CapturedItem[] = []
  const seen = new Set<string>()

  for (const match of blocks) {
    const block = match[1]
    const linkHref =
      block.match(/<link\b[^>]*\bhref=["']([^"']+)["'][^>]*\/?>/i)?.[1] ||
      block.match(/<link\b[^>]*>([\s\S]*?)<\/link>/i)?.[1] ||
      ''
    const url = decodeXmlEntities(linkHref).trim()
    const link = parseLink(url)
    if (!link || seen.has(link.key)) continue
    seen.add(link.key)

    const rawTitle = block.match(/<title\b[^>]*>([\s\S]*?)<\/title>/i)?.[1]
    const title = rawTitle ? decodeXmlEntities(rawTitle).replace(/\s+/g, ' ').trim().slice(0, 250) : link.title

    const categoryAttr =
      block.match(/<category\b[^>]*\bterm=["']([^"']+)["']/i)?.[1] ||
      block.match(/<category\b[^>]*>([\s\S]*?)<\/category>/i)?.[1]
    const rawSub = categoryAttr ? decodeXmlEntities(categoryAttr).trim().replace(/^r\//i, '') : ''
    const subreddit = rawSub ? `r/${rawSub}` : undefined

    const rawAuthor =
      block.match(/<author>[\s\S]*?<name>([\s\S]*?)<\/name>[\s\S]*?<\/author>/i)?.[1] ||
      block.match(/<dc:creator>([\s\S]*?)<\/dc:creator>/i)?.[1]
    const author = rawAuthor ? decodeXmlEntities(rawAuthor).trim() : undefined

    const rawDate =
      block.match(/<updated>([^<]+)<\/updated>/i)?.[1] ||
      block.match(/<published>([^<]+)<\/published>/i)?.[1] ||
      block.match(/<pubDate>([^<]+)<\/pubDate>/i)?.[1]
    const parsedTime = rawDate ? Date.parse(rawDate) : NaN
    const receivedAt = Number.isFinite(parsedTime) ? parsedTime : Date.now()

    const meta: PinMeta = {
      ...(subreddit && { subreddit }),
      ...(author && { author }),
    }

    items.push({
      id: crypto.randomUUID(),
      ...link,
      title: title || link.title,
      ...(Object.keys(meta).length && { meta }),
      note: '',
      ...(rawSub && { tags: [rawSub] }),
      ...(collection && { collectionHint: collection }),
      capturedFrom: 'reddit-saved',
      receivedAt,
    })
  }

  return items
}

export async function syncRedditSaved(options: SyncRedditOptions): Promise<CapturedItem[]> {
  const token = options.token?.trim() || ''
  const username = options.username?.trim().replace(/^u\//i, '') || ''
  const feedUrl = options.feedUrl?.trim() || ''
  const limit = Math.min(100, Math.max(1, Math.floor(Number(options.limit) || 25)))
  const fetchImpl = options.fetchImpl ?? fetch
  const signal = options.signal ?? AbortSignal.timeout(12000)
  const collection = options.collection?.trim() || undefined

  if (token && username) {
    const endpoint = `https://oauth.reddit.com/user/${encodeURIComponent(username)}/saved?limit=${limit}&raw_json=1`
    const res = await fetchImpl(endpoint, {
      headers: {
        Authorization: `Bearer ${token}`,
        'User-Agent': 'Starlight/1.0 (personal bookmark library)',
        Accept: 'application/json',
      },
      signal,
      redirect: 'error',
    })
    if (!res.ok) {
      await res.body?.cancel()
      throw new Error(`Reddit saved sync failed (HTTP ${res.status}).`)
    }
    const listing = (await res.json()) as RedditSavedListing
    return parseRedditListingJson(listing, limit, collection)
  }

  if (feedUrl) {
    let parsedUrl: URL
    try {
      parsedUrl = new URL(feedUrl)
    } catch {
      throw new Error('Enter a valid Reddit saved feed URL.')
    }
    await assertSafePublicUrl(parsedUrl)
    const res = await fetchImpl(parsedUrl.href, {
      headers: { 'User-Agent': 'Starlight/1.0 (personal bookmark library)' },
      signal,
      redirect: 'manual',
    })
    if (!res.ok) {
      await res.body?.cancel()
      throw new Error(`Reddit feed sync failed (HTTP ${res.status}).`)
    }
    const contentType = (res.headers.get('content-type') || '').toLowerCase()
    const body = await res.text()
    const trimmed = body.trim()
    if (contentType.includes('json') || trimmed.startsWith('{')) {
      const listing = JSON.parse(trimmed) as RedditSavedListing
      return parseRedditListingJson(listing, limit, collection)
    }
    return parseRedditXmlFeed(body, limit, collection)
  }

  throw new Error('Configure a Reddit saved feed URL or Reddit username + access token first.')
}

export function extractPlaylistId(input: string): string {
  if (typeof input !== 'string') return ''
  const value = input.trim()
  if (!value) return ''
  if (/^https?:\/\//i.test(value) || value.includes('youtube.com') || value.includes('youtu.be')) {
    try {
      const u = new URL(/^https?:\/\//i.test(value) ? value : `https://${value}`)
      const list = u.searchParams.get('list')?.trim() || ''
      return /^[A-Za-z0-9_-]{2,64}$/.test(list) ? list : ''
    } catch {
      return ''
    }
  }
  return /^[A-Za-z0-9_-]{2,64}$/.test(value) ? value : ''
}

interface YouTubePlaylistItemsResponse {
  items?: Array<{
    snippet?: {
      title?: string
      channelTitle?: string
      videoOwnerChannelTitle?: string
      publishedAt?: string
      resourceId?: {
        videoId?: string
      }
    }
  }>
}

export async function syncYouTubePlaylist(options: SyncYouTubeOptions): Promise<CapturedItem[]> {
  const id = extractPlaylistId(options.playlistId || '')
  if (!id) throw new Error('Enter a valid YouTube playlist ID or URL.')

  const limit = Math.min(50, Math.max(1, Math.floor(Number(options.limit) || 25)))
  const apiKey = options.apiKey?.trim() || ''
  const token = options.token?.trim() || ''
  const fetchImpl = options.fetchImpl ?? fetch
  const signal = options.signal ?? AbortSignal.timeout(12000)
  const collection = options.collection?.trim() || undefined

  const buildVideoItem = (
    videoId: string,
    title: string,
    channelTitle: string,
    publishedAt?: string,
  ): CapturedItem | null => {
    const cleanId = videoId.trim()
    if (!/^[\w-]{11}$/.test(cleanId)) return null
    if (title === 'Deleted video' || title === 'Private video') return null
    const link = parseLink(`https://www.youtube.com/watch?v=${cleanId}`)
    if (!link) return null
    const parsedTime = publishedAt ? Date.parse(publishedAt) : NaN
    const receivedAt = Number.isFinite(parsedTime) ? parsedTime : Date.now()
    return {
      id: crypto.randomUUID(),
      ...link,
      title: (title || link.title).slice(0, 250),
      ...(channelTitle && { description: channelTitle.slice(0, 800) }),
      image: `https://i.ytimg.com/vi/${cleanId}/hqdefault.jpg`,
      note: '',
      ...(collection && { collectionHint: collection }),
      capturedFrom: 'youtube-sync',
      receivedAt,
    }
  }

  if (apiKey || token) {
    const params = new URLSearchParams({
      part: 'snippet',
      maxResults: String(limit),
      playlistId: id,
    })
    if (apiKey) params.set('key', apiKey)
    const headers: Record<string, string> = {}
    if (token) headers.Authorization = `Bearer ${token}`

    const res = await fetchImpl(`https://www.googleapis.com/youtube/v3/playlistItems?${params.toString()}`, {
      headers,
      signal,
      redirect: 'error',
    })
    if (!res.ok) {
      await res.body?.cancel()
      throw new Error(`YouTube playlist API failed (HTTP ${res.status}).`)
    }
    const data = (await res.json()) as YouTubePlaylistItemsResponse
    const items: CapturedItem[] = []
    for (const entry of data.items || []) {
      const snippet = entry.snippet
      const videoId = snippet?.resourceId?.videoId
      if (!videoId) continue
      const built = buildVideoItem(
        videoId,
        (snippet?.title || '').trim(),
        (snippet?.videoOwnerChannelTitle || snippet?.channelTitle || '').trim(),
        snippet?.publishedAt,
      )
      if (built) items.push(built)
    }
    return items
  }

  // Mode B: Zero-key public YouTube Atom feed fallback.
  const feedRes = await fetchImpl(
    `https://www.youtube.com/feeds/videos.xml?playlist_id=${encodeURIComponent(id)}`,
    { signal, redirect: 'manual' },
  )
  if (!feedRes.ok) {
    await feedRes.body?.cancel()
    throw new Error(`YouTube playlist feed failed (HTTP ${feedRes.status}). Make sure the playlist is Public or Unlisted.`)
  }
  const xml = await feedRes.text()
  const entries = [...xml.matchAll(/<entry>([\s\S]*?)<\/entry>/gi)].slice(0, limit)
  const items: CapturedItem[] = []
  for (const match of entries) {
    const block = match[1]
    const videoId = block.match(/<yt:videoId>([^<]+)<\/yt:videoId>/i)?.[1]
    if (!videoId) continue
    const rawTitle = block.match(/<title>([\s\S]*?)<\/title>/i)?.[1] || ''
    const rawAuthor = block.match(/<author>[\s\S]*?<name>([\s\S]*?)<\/name>[\s\S]*?<\/author>/i)?.[1] || ''
    const published = block.match(/<published>([^<]+)<\/published>/i)?.[1]
    const built = buildVideoItem(
      videoId,
      decodeXmlEntities(rawTitle).replace(/\s+/g, ' ').trim(),
      decodeXmlEntities(rawAuthor).replace(/\s+/g, ' ').trim(),
      published,
    )
    if (built) items.push(built)
  }
  return items
}
