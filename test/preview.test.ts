import test from 'node:test'
import assert from 'node:assert/strict'
import { POST } from '../src/routes/api/preview/+server.ts'

const url = new URL('https://starlight.test/api/preview')
function send(body: string, origin = url.origin): Promise<Response> {
  const request = new Request(url, { method: 'POST', body, headers: { origin, 'content-type': 'text/plain' } })
  return POST({ request, url })
}

test('preview rejects invalid, cross-origin and oversized requests before fetching', async (t) => {
  const fetch = t.mock.method(globalThis, 'fetch', () => {
    throw Error('Unexpected fetch')
  })
  assert.equal((await send('https://example.com')).status, 400)
  assert.equal((await send('github.com', 'https://example.com')).status, 403)
  assert.equal((await send('a'.repeat(4097))).status, 413)
  assert.equal(fetch.mock.callCount(), 0)
})

test('public HTML previews decode entities and prefer Open Graph fields', async (t) => {
  t.mock.method(
    globalThis,
    'fetch',
    async () =>
      new Response(
        '<head><title>Old title</title><meta property="og:title" content="Svelte &amp; Kit">' +
          '<meta name="description" content="Example"><meta property="og:image" content="https://example.com/pic.jpg"></head>',
        { headers: { 'content-type': 'text/html' } },
      ),
  )
  const result = await send('github.com/sveltejs/kit')
  assert.deepEqual(await result.json(), { title: 'Svelte & Kit', description: 'Example' })
  assert.equal(result.headers.get('cache-control'), 'no-store')
})

test('preview redirects stay on the same service', async (t) => {
  const fetch = t.mock.method(globalThis, 'fetch', async () => Response.redirect('https://medium.com'))
  assert.deepEqual(await (await send('github.com/sveltejs/kit')).json(), {})
  assert.equal(fetch.mock.callCount(), 1)
})

test('GitHub repository metadata includes the official cover and degrades when statistics are unavailable', async (t) => {
  const image = 'https://repository-images.githubusercontent.com/1/cover'
  const html =
    '<title>Kit</title><meta name="octolytics-dimension-repository_nwo" content="sveltejs/kit">' +
    `<meta property="og:image" content="${image}">`
  let rateLimited = false
  const fetch = t.mock.method(globalThis, 'fetch', async (target: string | URL | Request) => {
    if (target === 'https://api.github.com/repos/sveltejs/kit') {
      return rateLimited
        ? new Response('', { status: 403 })
        : Response.json({
            full_name: 'sveltejs/kit',
            language: 'JavaScript',
            stargazers_count: 12,
            forks_count: 2,
            description: 'Framework',
          })
    }
    return new Response(html, { headers: { 'content-type': 'text/html' } })
  })
  assert.deepEqual(await (await send('github.com/sveltejs/kit')).json(), {
    title: 'sveltejs/kit',
    description: 'Framework',
    image,
    repository: { language: 'JavaScript', stars: 12, forks: 2 },
  })
  rateLimited = true
  assert.deepEqual(await (await send('github.com/sveltejs/kit')).json(), { title: 'Kit', image })
  await send('github.com/different/repo')
  assert.equal(fetch.mock.callCount(), 5)
})

test('YouTube metadata comes from oEmbed and unavailable previews degrade gracefully', async (t) => {
  const fetch = t.mock.method(globalThis, 'fetch', async () => Response.json({ title: 'Clip', author_name: 'Author' }))
  assert.deepEqual(await (await send('youtu.be/linlz7-Pnvw')).json(), { title: 'Clip', description: 'Author' })
  assert.equal(new URL(String(fetch.mock.calls[0].arguments[0])).pathname, '/oembed')
  fetch.mock.mockImplementation(async () => {
    throw Error('Offline')
  })
  assert.deepEqual(await (await send('notion.com/templates')).json(), {})
})

test('Instagram previews normalize reel URLs, use crawler User-Agent fallback, and filter login walls and static icons', async (t) => {
  const realThumb = 'https://scontent.cdninstagram.com/v/t51.71878-15/real-thumb.jpg'
  const seenUAs: string[] = []
  const seenTargets: string[] = []
  t.mock.method(globalThis, 'fetch', async (target: string | URL | Request, init?: RequestInit) => {
    seenTargets.push(String(target))
    const headers = (init?.headers || {}) as Record<string, string>
    seenUAs.push(headers['user-agent'] || '')
    if (seenUAs.length === 1) {
      return new Response(
        '<head><title>Login • Instagram</title><meta property="og:title" content="Login • Instagram">' +
          '<meta property="og:image" content="https://static.cdninstagram.com/rsrc.php/v3/yt/r/30PrGfR3xhB.png"></head>',
        { headers: { 'content-type': 'text/html' } },
      )
    }
    return new Response(
      `<head><meta property="og:title" content="Cristiano Ronaldo on Instagram: &quot;Cold&quot;">` +
        `<meta property="og:description" content="34M likes"><meta property="og:image" content="${realThumb}"></head>`,
      { headers: { 'content-type': 'text/html' } },
    )
  })
  const result = await send('https://www.instagram.com/reels/DD-KT-OAL_U/?igsh=abc')
  assert.deepEqual(await result.json(), {
    title: 'Cristiano Ronaldo on Instagram: "Cold"',
    description: '34M likes',
    image: realThumb,
  })
  assert.equal(seenTargets[0], 'https://www.instagram.com/reel/DD-KT-OAL_U/')
  assert.match(seenUAs[0], /facebookexternalhit/i)
  assert.match(seenUAs[1], /Discordbot/i)
})
