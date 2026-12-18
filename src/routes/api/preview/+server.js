import { json } from '@sveltejs/kit'
import { parse } from 'parse5'
import { parseLink } from '../../../lib/library.js'

async function repositoryInfo(name, signal) {
  const res = await fetch(`https://api.github.com/repos/${name}`, { signal, redirect: 'error' })
  if (!res.ok) {
    await res.body?.cancel()
    return
  }
  const data = await res.json()
  if (data.full_name !== name) return
  return {
    title: name,
    description: data.description || undefined,
    repository: { language: data.language, stars: data.stargazers_count, forks: data.forks_count },
  }
}

// Only follow redirects on the same supported service. Never forward browser cookies.
async function metadata(link, signal, hops = 0) {
  const endpoint =
    link.type === 'Video'
      ? `https://www.youtube.com/oembed?format=json&url=${encodeURIComponent('https://www.youtube.com/watch?v=' + link.key.slice(8))}`
      : link.url
  const res = await fetch(endpoint, { redirect: 'manual', signal })
  if (res.status >= 300 && res.status < 400 && hops < 3 && res.headers.has('location')) {
    const next = parseLink(new URL(res.headers.get('location'), endpoint).href)
    await res.body?.cancel()
    if (next?.source === link.source) return metadata(next, signal, hops + 1)
    return {}
  }
  if (!res.ok) {
    await res.body?.cancel()
    return {}
  }
  if (link.type === 'Video') {
    const info = await res.json()
    return { title: info.title?.slice(0, 250), description: info.author_name?.slice(0, 800) }
  }
  if (!res.headers.get('content-type')?.includes('text/html')) {
    await res.body?.cancel()
    return {}
  }
  const decoder = new TextDecoder()
  let head = ''
  for await (const chunk of res.body) {
    head += decoder.decode(chunk, { stream: true })
    if (head.includes('</head>') || head.length > 384000) break
  }
  const html = parse(head.slice(0, 384000)).childNodes.find(node => node.tagName === 'html')
  const elements = html.childNodes.find(node => node.tagName === 'head').childNodes
  const fields = new Map()
  for (const node of elements) {
    if (node.tagName !== 'meta') continue
    const { name, property, content } = Object.fromEntries(node.attrs.map(attr => [attr.name, attr.value]))
    const key = property || name
    if (content && !fields.has(key)) fields.set(key, content.trim())
  }
  const field = name => fields.get(`og:${name}`) || fields.get(name)
  const fallback = elements.find(node => node.tagName === 'title')?.childNodes[0]?.value
  const title = (field('title') || fallback || '').trim().slice(0, 250)
  if (!title || /^(just a moment|log in|sign in|instagram$|notion$|access denied)/i.test(title))
    return {}
  const result = { title, description: field('description')?.slice(0, 800) }
  const image = field('image')
  if (image && URL.canParse(image)) {
    const u = new URL(image)
    const allowed = [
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
    if (
      u.protocol === 'https:' &&
      !u.port &&
      !u.username &&
      !u.password &&
      allowed.some((h) => u.hostname === h || u.hostname.endsWith('.' + h))
    )
      result.image = image
  }
  const name = fields.get('octolytics-dimension-repository_nwo')
  if (link.type === 'Repository' && /^[a-z\d-]+\/[\w.-]+$/i.test(name || '') &&
      new URL(link.url).pathname.toLowerCase().replace(/\/$/, '') === `/${name.toLowerCase()}`) {
    // Rate limits or slow statistics should never discard a working social image.
    const info = await repositoryInfo(name, signal).catch(() => null)
    if (info) Object.assign(result, info)
  }
  return result
}

export async function POST({ request, url }) {
  const reply = (data, status = 200) => json(data, { status, headers: { 'cache-control': 'no-store' } })
  if (request.headers.get('origin') !== url.origin ||
      !request.headers.get('content-type')?.startsWith('text/plain')) return reply({}, 403)
  if (!request.body) return reply({}, 400)
  try {
    let value = ''
    for await (const chunk of request.body.pipeThrough(new TextDecoderStream())) {
      value += chunk
      if (value.length > 4096) return reply({}, 413)
    }
    const link = parseLink(value)
    if (!link) return reply({}, 400)
    return reply(await metadata(link, AbortSignal.timeout(6500)))
  } catch {
    return reply({})
  }
}
