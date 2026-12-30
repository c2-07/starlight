import { parse } from 'parse5'
import type { DefaultTreeAdapterTypes } from 'parse5'
import { instagramMedia, parseLink } from '../library.ts'
import type { ParsedLink, PreviewMetadata } from '../types.ts'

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
]

function isElement(node: DefaultTreeAdapterTypes.ChildNode): node is DefaultTreeAdapterTypes.Element {
  return 'tagName' in node
}

function isTextNode(node: DefaultTreeAdapterTypes.ChildNode): node is DefaultTreeAdapterTypes.TextNode {
  return node.nodeName === '#text'
}

export function validImageUrl(image: string | null | undefined): string | null {
  if (!image || !URL.canParse(image)) return null
  const u = new URL(image)
  if (u.protocol !== 'https:' || u.port || u.username || u.password) return null
  if (!ALLOWED_IMAGE_HOSTS.some((h) => u.hostname === h || u.hostname.endsWith('.' + h))) return null
  if (
    u.hostname === 'static.cdninstagram.com' ||
    u.pathname.includes('/rsrc.php/') ||
    u.pathname.includes('/static/images/ico/')
  ) {
    return null
  }
  return image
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
  const image = validImageUrl(info.thumbnail_url)
  if (!title && !image) return null
  return {
    ...(title && { title }),
    ...(info.author_name && { description: info.author_name.slice(0, 800) }),
    ...(image && { image }),
  }
}

// Only follow redirects on the same supported service. Never forward browser cookies.
async function fetchHtmlMetadata(
  endpoint: string,
  link: ParsedLink,
  signal: AbortSignal,
  headers?: Record<string, string>,
  hops = 0,
): Promise<PreviewMetadata> {
  const init: RequestInit = headers ? { redirect: 'manual', signal, headers } : { redirect: 'manual', signal }
  const res = await fetch(endpoint, init)
  if (res.status >= 300 && res.status < 400 && hops < 3 && res.headers.has('location')) {
    const location = new URL(res.headers.get('location') || '', endpoint)
    await res.body?.cancel()
    if (link.source === 'Instagram' && location.pathname.startsWith('/accounts/login')) return {}
    const next = parseLink(location.href)
    if (next?.source === link.source) {
      const nextEndpoint =
        next.source === 'Instagram' ? instagramMedia(new URL(next.url))?.canonicalUrl || next.url : next.url
      return fetchHtmlMetadata(nextEndpoint, next, signal, headers, hops + 1)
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
  const html = doc.childNodes.find((node): node is DefaultTreeAdapterTypes.Element => isElement(node) && node.tagName === 'html')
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
  const image = validImageUrl(fields.get('og:image') || fields.get('og:image:secure_url') || fields.get('twitter:image'))
  if (image) result.image = image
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

  return fetchHtmlMetadata(link.url, link, signal)
}
