import { fetchDiscordProfile } from './discord-profile.ts'
import { parse } from 'parse5'
import type { DefaultTreeAdapterTypes } from 'parse5'
import { instagramMedia, parseLink } from '../library.ts'
import type { ParsedLink, PinMeta, PreviewMetadata, SourceName } from '../types.ts'
import { assertSafePublicUrl, isPublicHostname } from './ssrf.ts'

export const INSTAGRAM_USER_AGENTS: readonly string[] = [
  'facebookexternalhit/1.1 (+http://www.facebook.com/externalhit_uatext.php)',
  'Mozilla/5.0 (compatible; Discordbot/2.0; +https://discordapp.com)',
  'Twitterbot/1.0',
]

const ALLOWED_IMAGE_HOSTS: readonly string[] = [
  'githubusercontent.com',
  'githubassets.com',
  'github.com',
  'cdninstagram.com',
  'fbcdn.net',
  'medium.com',
  'notion.so',
  'notion.com',
  'ytimg.com',
  'pbs.twimg.com',
  'video.twimg.com',
  'cdn.bsky.app',
  'i.redd.it',
  'preview.redd.it',
  'external-preview.redd.it',
  'i.scdn.co',
  'image-cdn-ak.spotifycdn.com',
  'image-cdn-fa.spotifycdn.com',
  'mosaic.scdn.co',
  'substackcdn.com',
  's3-alpha.figma.com',
  'figma.com',
  'cdn.dribbble.com',
  'i.pinimg.com',
  'a.ltrbxd.com',
  'images.gr-assets.com',
  'm.media-amazon.com',
  'cdn.discordapp.com',
]

const META_HTML_SOURCES = new Set<SourceName>([
  'Substack',
  'Dribbble',
  'Pinterest',
  'Letterboxd',
  'Goodreads',
  'Web',
])

function isElement(node: DefaultTreeAdapterTypes.ChildNode): node is DefaultTreeAdapterTypes.Element {
  return 'tagName' in node
}

function isTextNode(node: DefaultTreeAdapterTypes.ChildNode): node is DefaultTreeAdapterTypes.TextNode {
  return node.nodeName === '#text'
}

export function validImageUrl(
  image: string | null | undefined,
  source?: SourceName,
  baseUrl?: string,
): string | null {
  if (!image) return null
  let u: URL
  try {
    u = baseUrl ? new URL(image, baseUrl) : new URL(image)
  } catch {
    return null
  }
  if (u.protocol !== 'https:' || u.port || u.username || u.password) return null
  if (source === 'Web') {
    if (!isPublicHostname(u.hostname)) return null
    return u.href
  }
  if (!ALLOWED_IMAGE_HOSTS.some((h) => u.hostname === h || u.hostname.endsWith('.' + h))) return null
  if (
    u.hostname === 'static.cdninstagram.com' ||
    u.pathname.includes('/rsrc.php/') ||
    u.pathname.includes('/static/images/ico/')
  ) {
    return null
  }
  return u.href
}

function validPublicHttpsUrl(raw: string | null | undefined, baseUrl?: string): string | null {
  if (!raw) return null
  let u: URL
  try {
    u = baseUrl ? new URL(raw, baseUrl) : new URL(raw)
  } catch {
    return null
  }
  if (u.protocol !== 'https:' || u.port || u.username || u.password) return null
  if (!isPublicHostname(u.hostname)) return null
  return u.href
}

function decodeEntities(input: string): string {
  return input.replace(/&(?:#x([0-9a-f]+)|#(\d+)|([a-z]+));/gi, (match, hex, dec, named) => {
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

function stripHtml(html: string): string {
  return decodeEntities(html.replace(/<br\s*\/?>/gi, ' ').replace(/<\/p>/gi, ' ').replace(/<[^>]+>/g, ''))
    .replace(/\s+/g, ' ')
    .trim()
}

function isBlockedTitle(title: string): boolean {
  return !title || /^(just a moment|log ?in|sign ?in|instagram$|notion$|access denied|page not found)/i.test(title)
}

interface GithubRepoResponse {
  full_name?: string
  description?: string | null
  language?: string | null
  stargazers_count?: number
  forks_count?: number
}

async function repositoryInfo(name: string, signal: AbortSignal): Promise<PreviewMetadata | undefined> {
  const res = await fetch(`https://api.github.com/repos/${name}`, { signal, redirect: 'error' })
  if (!res.ok) {
    await res.body?.cancel()
    return
  }
  const data = (await res.json()) as GithubRepoResponse
  if (data.full_name !== name) return
  return {
    title: name,
    description: data.description || undefined,
    repository: {
      language: data.language,
      stars: data.stargazers_count ?? 0,
      forks: data.forks_count ?? 0,
    },
  }
}

interface InstagramOembedResponse {
  title?: string
  author_name?: string
  thumbnail_url?: string
}

async function instagramOembed(targetUrl: string, signal: AbortSignal): Promise<PreviewMetadata | null> {
  const token = process.env.INSTAGRAM_OEMBED_TOKEN?.trim()
  if (!token) return null
  const endpoint = `https://graph.facebook.com/v21.0/instagram_oembed?url=${encodeURIComponent(targetUrl)}&access_token=${encodeURIComponent(token)}`
  const res = await fetch(endpoint, { signal, redirect: 'error' })
  if (!res.ok) {
    await res.body?.cancel()
    return null
  }
  const info = (await res.json()) as InstagramOembedResponse
  const title = (info.title || (info.author_name ? `${info.author_name} on Instagram` : '')).trim().slice(0, 250)
  const image = validImageUrl(info.thumbnail_url, 'Instagram')
  if (!title && !image) return null
  return {
    ...(title && { title }),
    ...(info.author_name && { description: info.author_name.slice(0, 800) }),
    ...(image && { image }),
  }
}

function extractFavicon(elements: DefaultTreeAdapterTypes.ChildNode[], baseUrl: string): string | undefined {
  let fallback: string | undefined
  for (const node of elements) {
    if (!isElement(node) || node.tagName !== 'link') continue
    const attrs = Object.fromEntries(node.attrs.map((attr) => [attr.name.toLowerCase(), attr.value]))
    const rel = (attrs.rel || '').toLowerCase().trim()
    const href = attrs.href?.trim()
    if (!rel || !href) continue
    const tokens = rel.split(/\s+/)
    if (tokens.includes('icon')) {
      const resolved = validPublicHttpsUrl(href, baseUrl)
      if (resolved) return resolved
    } else if (!fallback && tokens.includes('apple-touch-icon')) {
      fallback = validPublicHttpsUrl(href, baseUrl) ?? undefined
    }
  }
  return fallback
}

// Named sources stay on the same service; Web pins allow up to 3 verified HTTPS hops. Never forward browser cookies.
async function fetchHtmlMetadata(
  endpoint: string,
  link: ParsedLink,
  signal: AbortSignal,
  headers?: Record<string, string>,
  hops = 0,
  includeMeta = false,
): Promise<PreviewMetadata> {
  if (includeMeta) {
    await assertSafePublicUrl(new URL(endpoint))
  }
  const init: RequestInit = headers ? { redirect: 'manual', signal, headers } : { redirect: 'manual', signal }
  const res = await fetch(endpoint, init)
  if (res.status >= 300 && res.status < 400 && hops < 3 && res.headers.has('location')) {
    const location = new URL(res.headers.get('location') || '', endpoint)
    await res.body?.cancel()
    if (link.source === 'Web') {
      if (location.protocol !== 'https:') return {}
      const next = parseLink(location.href)
      if (!next) return {}
      await assertSafePublicUrl(location)
      return fetchHtmlMetadata(location.href, { ...next, source: 'Web' }, signal, headers, hops + 1, true)
    }
    if (link.source === 'Instagram' && location.pathname.startsWith('/accounts/login')) return {}
    const next = parseLink(location.href)
    if (next?.source === link.source) {
      const nextEndpoint =
        next.source === 'Instagram' ? instagramMedia(new URL(next.url))?.canonicalUrl || next.url : next.url
      return fetchHtmlMetadata(nextEndpoint, next, signal, headers, hops + 1, includeMeta)
    }
    return {}
  }
  if (!res.ok) {
    await res.body?.cancel()
    return {}
  }
  if (!res.headers.get('content-type')?.includes('text/html') || !res.body) {
    await res.body?.cancel()
    return {}
  }
  const decoder = new TextDecoder()
  let head = ''
  for await (const chunk of res.body) {
    head += decoder.decode(chunk, { stream: true })
    if (head.includes('</head>') || head.length > 512000) break
  }
  const doc = parse(head.slice(0, 512000))
  const html = doc.childNodes.find(
    (node): node is DefaultTreeAdapterTypes.Element => isElement(node) && node.tagName === 'html',
  )
  const headNode = html?.childNodes.find(
    (node): node is DefaultTreeAdapterTypes.Element => isElement(node) && node.tagName === 'head',
  )
  const elements = headNode?.childNodes || []
  const fields = new Map<string, string>()
  for (const node of elements) {
    if (!isElement(node) || node.tagName !== 'meta') continue
    const attrs = Object.fromEntries(node.attrs.map((attr) => [attr.name, attr.value]))
    const key = attrs.property || attrs.name
    if (key && attrs.content && !fields.has(key)) fields.set(key, attrs.content.trim())
  }
  const field = (name: string): string | undefined =>
    fields.get(`og:${name}`) || fields.get(`twitter:${name}`) || fields.get(name)
  const titleEl = elements.find(
    (node): node is DefaultTreeAdapterTypes.Element => isElement(node) && node.tagName === 'title',
  )
  const firstChild = titleEl?.childNodes[0]
  const fallback = firstChild && isTextNode(firstChild) ? firstChild.value : undefined
  const title = (field('title') || fallback || '').trim().slice(0, 250)
  if (isBlockedTitle(title)) return {}
  const result: PreviewMetadata = { title, description: field('description')?.slice(0, 800) }
  const rawImage = fields.get('og:image') || fields.get('og:image:secure_url') || fields.get('twitter:image')
  const image = validImageUrl(rawImage, link.source, includeMeta ? endpoint : undefined)
  if (image) result.image = image
  if (includeMeta) {
    const domain = new URL(endpoint).hostname.toLowerCase().replace(/^www\./, '')
    const favicon = extractFavicon(elements, endpoint)
    result.meta = {
      domain,
      ...(favicon && { favicon }),
    }
  }
  const name = fields.get('octolytics-dimension-repository_nwo')
  if (
    link.type === 'Repository' &&
    name &&
    /^[a-z\d-]+\/[\w.-]+$/i.test(name) &&
    new URL(link.url).pathname.toLowerCase().replace(/\/$/, '') === `/${name.toLowerCase()}`
  ) {
    // Rate limits or slow statistics should never discard a working social image.
    const info = await repositoryInfo(name, signal).catch(() => null)
    if (info) Object.assign(result, info)
  }
  return result
}

interface FxTwitterResponse {
  tweet?: {
    text?: string
    author?: { name?: string; screen_name?: string }
    likes?: number
    retweets?: number
    replies?: number
    media?: {
      photos?: Array<{ url?: string }>
      videos?: Array<{ thumbnail_url?: string }>
      mosaic?: { formats?: { jpeg?: string; webp?: string } }
    }
  }
}

interface OembedHtmlResponse {
  title?: string
  author_name?: string
  author_url?: string
  thumbnail_url?: string
  html?: string
}

async function fetchXPreview(link: ParsedLink, signal: AbortSignal): Promise<PreviewMetadata> {
  if (link.key.startsWith('x:')) {
    const id = link.key.slice(2)
    const parts = new URL(link.url).pathname.split('/').filter(Boolean)
    const user = parts.length >= 3 && parts[1] === 'status' ? parts[0] : 'i'
    const fx = await fetch(`https://api.fxtwitter.com/${encodeURIComponent(user)}/status/${encodeURIComponent(id)}`, {
      signal,
      redirect: 'error',
    })
      .then(async (res) => {
        if (!res.ok) {
          await res.body?.cancel()
          return null
        }
        return (await res.json()) as FxTwitterResponse
      })
      .catch(() => null)
    const tweet = fx?.tweet
    if (tweet) {
      const author = tweet.author?.name?.trim()
      const screen = tweet.author?.screen_name?.trim().replace(/^@/, '')
      const handle = screen ? `@${screen}` : undefined
      const text = tweet.text?.trim()
      const title = (author && text ? `${author}: ${text}` : text || (handle ? `${handle} on X` : '')).slice(0, 250)
      const image = validImageUrl(
        tweet.media?.mosaic?.formats?.jpeg ||
          tweet.media?.mosaic?.formats?.webp ||
          tweet.media?.photos?.[0]?.url ||
          tweet.media?.videos?.[0]?.thumbnail_url,
        'X',
      )
      const meta: PinMeta = {
        ...(author && { author }),
        ...(handle && { handle }),
        ...(typeof tweet.likes === 'number' && { likes: tweet.likes }),
        ...(typeof tweet.retweets === 'number' && { reposts: tweet.retweets }),
        ...(typeof tweet.replies === 'number' && { comments: tweet.replies }),
      }
      return {
        ...(title && { title }),
        ...(text && { description: text.slice(0, 800) }),
        ...(image && { image }),
        ...(Object.keys(meta).length && { meta }),
      }
    }
  }

  const res = await fetch(
    `https://publish.twitter.com/oembed?url=${encodeURIComponent(link.url)}&omit_script=true`,
    { signal, redirect: 'manual' },
  ).catch(() => null)
  if (!res || !res.ok) {
    await res?.body?.cancel()
    return {}
  }
  const info = (await res.json()) as OembedHtmlResponse
  const text = info.html ? stripHtml(info.html) : ''
  const author = info.author_name?.trim()
  const title = (author && text ? `${author}: ${text}` : text || (author ? `${author} on X` : '')).slice(0, 250)
  return {
    ...(title && { title }),
    ...(text && { description: text.slice(0, 800) }),
    ...(author && { meta: { author } }),
  }
}

interface BskyThreadResponse {
  thread?: {
    post?: {
      author?: { displayName?: string; handle?: string }
      record?: { text?: string }
      embed?: {
        images?: Array<{ fullsize?: string; thumb?: string }>
        thumbnail?: string
        external?: { thumb?: string }
        media?: { images?: Array<{ fullsize?: string; thumb?: string }>; thumbnail?: string }
      }
      likeCount?: number
      repostCount?: number
      replyCount?: number
    }
  }
}

async function fetchBlueskyPreview(link: ParsedLink, signal: AbortSignal): Promise<PreviewMetadata> {
  if (link.key.startsWith('bsky:')) {
    const [handlePart, rkey] = link.key.slice(5).split('/')
    if (handlePart && rkey) {
      const uri = `at://${handlePart}/app.bsky.feed.post/${rkey}`
      const data = await fetch(
        `https://public.api.bsky.app/xrpc/app.bsky.feed.getPostThread?uri=${encodeURIComponent(uri)}&depth=0`,
        { signal, redirect: 'error' },
      )
        .then(async (res) => {
          if (!res.ok) {
            await res.body?.cancel()
            return null
          }
          return (await res.json()) as BskyThreadResponse
        })
        .catch(() => null)
      const post = data?.thread?.post
      if (post) {
        const author = (post.author?.displayName || post.author?.handle || '').trim()
        const handle = post.author?.handle ? `@${post.author.handle.replace(/^@/, '')}` : undefined
        const text = post.record?.text?.trim()
        const rawImage =
          post.embed?.images?.[0]?.fullsize ||
          post.embed?.images?.[0]?.thumb ||
          post.embed?.thumbnail ||
          post.embed?.external?.thumb ||
          post.embed?.media?.images?.[0]?.fullsize ||
          post.embed?.media?.thumbnail
        const image = validImageUrl(rawImage, 'Bluesky')
        const title = (author && text ? `${author}: ${text}` : text || (handle ? `${handle} on Bluesky` : '')).slice(
          0,
          250,
        )
        const meta: PinMeta = {
          ...(author && { author }),
          ...(handle && { handle }),
          ...(typeof post.likeCount === 'number' && { likes: post.likeCount }),
          ...(typeof post.repostCount === 'number' && { reposts: post.repostCount }),
          ...(typeof post.replyCount === 'number' && { comments: post.replyCount }),
        }
        return {
          ...(title && { title }),
          ...(text && { description: text.slice(0, 800) }),
          ...(image && { image }),
          ...(Object.keys(meta).length && { meta }),
        }
      }
    }
  }

  const res = await fetch(`https://embed.bsky.app/oembed?url=${encodeURIComponent(link.url)}`, {
    signal,
    redirect: 'manual',
  }).catch(() => null)
  if (!res || !res.ok) {
    await res?.body?.cancel()
    return {}
  }
  const info = (await res.json()) as OembedHtmlResponse
  const text = info.html ? stripHtml(info.html) : ''
  const author = info.author_name?.trim()
  const title = (author && text ? `${author}: ${text}` : text || (author ? `${author} on Bluesky` : '')).slice(0, 250)
  return {
    ...(title && { title }),
    ...(text && { description: text.slice(0, 800) }),
    ...(author && { meta: { author } }),
  }
}

interface RedditListing {
  data?: {
    children?: Array<{
      data?: {
        title?: string
        selftext?: string
        subreddit?: string
        subreddit_name_prefixed?: string
        author?: string
        score?: number
        num_comments?: number
        url?: string
        preview?: { images?: Array<{ source?: { url?: string } }> }
      }
    }>
  }
}

async function fetchRedditPreview(link: ParsedLink, signal: AbortSignal): Promise<PreviewMetadata> {
  const u = new URL(link.url)
  const host = u.hostname.toLowerCase().replace(/^www\./, '')
  let jsonEndpoint: string
  if (host === 'redd.it' && link.key.startsWith('reddit:')) {
    jsonEndpoint = `https://www.reddit.com/comments/${encodeURIComponent(link.key.slice(7))}.json?raw_json=1`
  } else {
    const cleanPath = u.pathname.replace(/\/$/, '')
    jsonEndpoint = `https://www.reddit.com${cleanPath}.json?raw_json=1`
  }

  const headers = {
    'user-agent': 'Starlight/1.0 (personal bookmark library)',
    accept: 'application/json',
  }

  const fetchJson = async (endpoint: string, hops = 0): Promise<RedditListing[] | null> => {
    const res = await fetch(endpoint, { signal, redirect: 'manual', headers })
    if (res.status >= 300 && res.status < 400 && hops < 2 && res.headers.has('location')) {
      const next = new URL(res.headers.get('location') || '', endpoint)
      await res.body?.cancel()
      if (next.hostname === 'www.reddit.com' || next.hostname === 'reddit.com') {
        return fetchJson(next.href, hops + 1)
      }
      return null
    }
    if (!res.ok) {
      await res.body?.cancel()
      return null
    }
    const parsed: unknown = await res.json()
    return Array.isArray(parsed) ? (parsed as RedditListing[]) : null
  }

  const listings = await fetchJson(jsonEndpoint).catch(() => null)
  const post = listings?.[0]?.data?.children?.[0]?.data
  if (post) {
    const title = post.title?.trim().slice(0, 250)
    const subreddit = post.subreddit ? `r/${post.subreddit.replace(/^r\//, '')}` : undefined
    const author = post.author ? `u/${post.author.replace(/^u\//, '')}` : undefined
    const description = (
      post.selftext?.trim() ||
      (subreddit && author ? `${subreddit} · by ${author}` : subreddit || '')
    ).slice(0, 800)
    const directImage =
      typeof post.url === 'string' && /\.(jpe?g|png|webp|gif)(\?|$)/i.test(post.url) ? post.url : undefined
    const rawImage = post.preview?.images?.[0]?.source?.url?.replaceAll('&amp;', '&') || directImage
    const image = validImageUrl(rawImage, 'Reddit')
    const meta: PinMeta = {
      ...(subreddit && { subreddit }),
      ...(author && { author }),
      ...(typeof post.score === 'number' && { points: post.score }),
      ...(typeof post.num_comments === 'number' && { comments: post.num_comments }),
    }
    if (title || image || Object.keys(meta).length) {
      return {
        ...(title && { title }),
        ...(description && { description }),
        ...(image && { image }),
        ...(Object.keys(meta).length && { meta }),
      }
    }
  }

  return fetchHtmlMetadata(link.url, link, signal, { 'user-agent': headers['user-agent'] }, 0, true)
}

interface HnItemResponse {
  title?: string
  text?: string
  url?: string
  by?: string
  score?: number
  descendants?: number
}

async function fetchHackerNewsPreview(link: ParsedLink, signal: AbortSignal): Promise<PreviewMetadata> {
  const id = link.key.startsWith('hn:') ? link.key.slice(3) : new URL(link.url).searchParams.get('id')
  if (!id || !/^\d+$/.test(id)) return {}
  const res = await fetch(`https://hacker-news.firebaseio.com/v0/item/${id}.json`, {
    signal,
    redirect: 'error',
  })
  if (!res.ok) {
    await res.body?.cancel()
    return {}
  }
  const item = (await res.json()) as HnItemResponse | null
  if (!item) return {}
  let domain: string | undefined
  if (item.url && URL.canParse(item.url)) {
    domain = new URL(item.url).hostname.toLowerCase().replace(/^www\./, '')
  }
  const description = item.text ? stripHtml(item.text).slice(0, 800) : item.url?.slice(0, 800)
  const meta: PinMeta = {
    ...(item.by && { author: item.by }),
    ...(typeof item.score === 'number' && { points: item.score }),
    ...(typeof item.descendants === 'number' && { comments: item.descendants }),
    ...(domain && { domain }),
  }
  return {
    ...(item.title && { title: item.title.trim().slice(0, 250) }),
    ...(description && { description }),
    ...(Object.keys(meta).length && { meta }),
  }
}

async function fetchSpotifyPreview(link: ParsedLink, signal: AbortSignal): Promise<PreviewMetadata> {
  const res = await fetch(`https://open.spotify.com/oembed?url=${encodeURIComponent(link.url)}`, {
    signal,
    redirect: 'manual',
  })
  if (!res.ok) {
    await res.body?.cancel()
    return {}
  }
  const info = (await res.json()) as OembedHtmlResponse
  const title = info.title?.trim().slice(0, 250)
  const image = validImageUrl(info.thumbnail_url, 'Spotify')
  const meta: PinMeta = {}
  if (link.key.startsWith('spotify:')) {
    const [, kind, id] = link.key.split(':')
    if (kind) meta.mediaKind = kind
    if (kind && id) meta.embedUrl = `https://open.spotify.com/embed/${kind}/${id}`
  }
  return {
    ...(title && { title }),
    ...(image && { image }),
    ...(Object.keys(meta).length && { meta }),
  }
}

async function fetchFigmaPreview(link: ParsedLink, signal: AbortSignal): Promise<PreviewMetadata> {
  const oembed = await fetch(`https://www.figma.com/api/oembed?url=${encodeURIComponent(link.url)}`, {
    signal,
    redirect: 'manual',
  })
    .then(async (res) => {
      if (!res.ok) {
        await res.body?.cancel()
        return null
      }
      return (await res.json()) as OembedHtmlResponse
    })
    .catch(() => null)
  if (oembed) {
    const title = oembed.title?.trim().slice(0, 250)
    const image = validImageUrl(oembed.thumbnail_url, 'Figma')
    const author = oembed.author_name?.trim()
    if (title || image) {
      return {
        ...(title && { title }),
        ...(author && { description: `Figma by ${author}`.slice(0, 800) }),
        ...(image && { image }),
        ...(author && { meta: { author } }),
      }
    }
  }
  return fetchHtmlMetadata(link.url, link, signal, undefined, 0, true)
}

async function fetchArxivPreview(link: ParsedLink, signal: AbortSignal): Promise<PreviewMetadata> {
  const id = link.key.startsWith('arxiv:') ? link.key.slice(6) : ''
  if (!id) return {}
  const res = await fetch(`https://export.arxiv.org/api/query?id_list=${encodeURIComponent(id)}`, {
    signal,
    redirect: 'manual',
  })
  if (!res.ok) {
    await res.body?.cancel()
    return {}
  }
  const xml = await res.text()
  const entryMatch = xml.match(/<entry>([\s\S]*?)<\/entry>/i)
  if (!entryMatch) return {}
  const entry = entryMatch[1]
  const rawTitle = entry.match(/<title[^>]*>([\s\S]*?)<\/title>/i)?.[1]
  const rawSummary = entry.match(/<summary[^>]*>([\s\S]*?)<\/summary>/i)?.[1]
  const title = rawTitle ? decodeEntities(rawTitle).replace(/\s+/g, ' ').trim().slice(0, 250) : undefined
  const description = rawSummary ? decodeEntities(rawSummary).replace(/\s+/g, ' ').trim().slice(0, 800) : undefined
  const authors: string[] = []
  for (const match of entry.matchAll(/<author>\s*<name>([\s\S]*?)<\/name>/gi)) {
    const name = decodeEntities(match[1]).replace(/\s+/g, ' ').trim()
    if (name && authors.length < 12) authors.push(name)
  }
  const year = entry.match(/<published>(\d{4})-/i)?.[1]
  const category =
    entry.match(/<arxiv:primary_category[^>]*term="([^"]+)"/i)?.[1] ||
    entry.match(/<category[^>]*term="([^"]+)"/i)?.[1]
  const meta: PinMeta = {
    ...(authors.length && { authors }),
    ...(year && { year }),
    ...(category && { category }),
  }
  return {
    ...(title && { title }),
    ...(description && { description }),
    ...(Object.keys(meta).length && { meta }),
  }
}

interface NpmRegistryResponse {
  name?: string
  description?: string
  'dist-tags'?: { latest?: string }
  license?: string | { type?: string }
  author?: string | { name?: string }
}

interface NpmDownloadsResponse {
  downloads?: number
}

async function fetchNpmPreview(link: ParsedLink, signal: AbortSignal): Promise<PreviewMetadata> {
  const pkg = link.key.startsWith('npm:') ? link.key.slice(4) : ''
  if (!pkg) return {}
  const encoded = encodeURIComponent(pkg)
  const [regResult, dlResult] = await Promise.allSettled([
    fetch(`https://registry.npmjs.org/${encoded}`, { signal, redirect: 'error' }).then(async (res) => {
      if (!res.ok) {
        await res.body?.cancel()
        return null
      }
      return (await res.json()) as NpmRegistryResponse
    }),
    fetch(`https://api.npmjs.org/downloads/point/last-week/${encoded}`, { signal, redirect: 'error' }).then(
      async (res) => {
        if (!res.ok) {
          await res.body?.cancel()
          return null
        }
        return (await res.json()) as NpmDownloadsResponse
      },
    ),
  ])

  const reg = regResult.status === 'fulfilled' ? regResult.value : null
  const dl = dlResult.status === 'fulfilled' ? dlResult.value : null
  if (!reg && !dl) return {}
  const description = reg?.description?.trim().slice(0, 800)
  const version = reg?.['dist-tags']?.latest
  const license = typeof reg?.license === 'string' ? reg.license : reg?.license?.type
  const author = typeof reg?.author === 'string' ? reg.author : reg?.author?.name
  const downloads = typeof dl?.downloads === 'number' ? dl.downloads : undefined
  const meta: PinMeta = {
    ...(version && { version }),
    ...(downloads !== undefined && { downloads }),
    ...(license && { license }),
    ...(author && { author }),
  }
  return {
    title: (reg?.name || pkg).slice(0, 250),
    ...(description && { description }),
    ...(Object.keys(meta).length && { meta }),
  }
}

interface DiscordInviteResponse {
  guild?: {
    id?: string
    name?: string
    description?: string | null
    icon?: string | null
  }
  approximate_member_count?: number
  approximate_presence_count?: number
}

async function fetchDiscordPreview(link: ParsedLink, signal: AbortSignal): Promise<PreviewMetadata> {
  if (link.type === 'Profile') {
    return fetchDiscordProfile(link.key.slice('discord:user:'.length), signal)
  }
  if (link.key.startsWith('discord:invite:')) {
    const code = link.key.slice('discord:invite:'.length)
    const res = await fetch(`https://discord.com/api/v10/invites/${encodeURIComponent(code)}?with_counts=true`, {
      signal,
      redirect: 'error',
    })
    if (!res.ok) {
      await res.body?.cancel()
      return {}
    }
    const data = (await res.json()) as DiscordInviteResponse
    const title = data.guild?.name?.trim().slice(0, 250)
    const description = data.guild?.description?.trim().slice(0, 800)
    const image =
      data.guild?.id && data.guild?.icon
        ? validImageUrl(`https://cdn.discordapp.com/icons/${data.guild.id}/${data.guild.icon}.png?size=256`, 'Discord')
        : null
    const meta: PinMeta = {
      ...(typeof data.approximate_member_count === 'number' && { members: data.approximate_member_count }),
      ...(typeof data.approximate_presence_count === 'number' && { online: data.approximate_presence_count }),
      domain: 'discord.com',
    }
    return {
      ...(title && { title }),
      ...(description && { description }),
      ...(image && { image }),
      meta,
    }
  }
  return { title: link.title, meta: { domain: 'discord.com' } }
}

interface YoutubeOembedResponse {
  title?: string
  author_name?: string
}

export async function fetchPreview(link: ParsedLink, signal: AbortSignal): Promise<PreviewMetadata> {
  if (link.type === 'Video') {
    const endpoint = `https://www.youtube.com/oembed?format=json&url=${encodeURIComponent('https://www.youtube.com/watch?v=' + link.key.slice(8))}`
    const res = await fetch(endpoint, { redirect: 'manual', signal })
    if (!res.ok) {
      await res.body?.cancel()
      return {}
    }
    const info = (await res.json()) as YoutubeOembedResponse
    return { title: info.title?.slice(0, 250), description: info.author_name?.slice(0, 800) }
  }

  if (link.source === 'Instagram') {
    const targetUrl = instagramMedia(new URL(link.url))?.canonicalUrl || link.url
    const oembed = await instagramOembed(targetUrl, signal).catch(() => null)
    if (oembed?.image) return oembed

    let best: PreviewMetadata = oembed || {}
    for (const ua of INSTAGRAM_USER_AGENTS) {
      try {
        const result = await fetchHtmlMetadata(targetUrl, link, signal, {
          'user-agent': ua,
          accept: 'text/html,application/xhtml+xml,application/xml;q=0.9,*/*;q=0.8',
          'accept-language': 'en-US,en;q=0.9',
        })
        if (result.image) return result
        if (result.title && !best.title) best = result
      } catch {
        // Try next crawler User-Agent if this request fails.
      }
    }
    return best
  }

  if (link.source === 'X') return fetchXPreview(link, signal)
  if (link.source === 'Bluesky') return fetchBlueskyPreview(link, signal)
  if (link.source === 'Reddit') return fetchRedditPreview(link, signal)
  if (link.source === 'Hacker News') return fetchHackerNewsPreview(link, signal)
  if (link.source === 'Spotify') return fetchSpotifyPreview(link, signal)
  if (link.source === 'Figma') return fetchFigmaPreview(link, signal)
  if (link.source === 'arXiv') return fetchArxivPreview(link, signal)
  if (link.source === 'npm') return fetchNpmPreview(link, signal)
  if (link.source === 'Discord') return fetchDiscordPreview(link, signal)

  return fetchHtmlMetadata(link.url, link, signal, undefined, 0, META_HTML_SOURCES.has(link.source))
}
