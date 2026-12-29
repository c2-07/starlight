import test from 'node:test'
import assert from 'node:assert/strict'
import { POST } from '../src/routes/api/preview/+server.js'

const url = new URL('https://starlight.test/api/preview')
function send(body, origin = url.origin) {
  const request = new Request(url, { method: 'POST', body, headers: { origin, 'content-type': 'text/plain' } })
  return POST({ request, url })
}

test('preview rejects invalid, cross-origin and oversized requests before fetching', async t => {
  const fetch = t.mock.method(globalThis, 'fetch', () => { throw Error('Unexpected fetch') })
  assert.equal((await send('https://example.com')).status, 400)
  assert.equal((await send('github.com', 'https://example.com')).status, 403)
  assert.equal((await send('a'.repeat(4097))).status, 413)
  assert.equal(fetch.mock.callCount(), 0)
})

test('public HTML previews decode entities and prefer Open Graph fields', async t => {
  t.mock.method(globalThis, 'fetch', async () => new Response(
    '<head><title>Old title</title><meta property="og:title" content="Svelte &amp; Kit">' +
    '<meta name="description" content="Example"><meta property="og:image" content="https://example.com/pic.jpg"></head>',
    { headers: { 'content-type': 'text/html' } },
  ))
  const result = await send('github.com/sveltejs/kit')
  assert.deepEqual(await result.json(), { title: 'Svelte & Kit', description: 'Example' })
  assert.equal(result.headers.get('cache-control'), 'no-store')
})

test('preview redirects stay on the same service', async t => {
  const fetch = t.mock.method(globalThis, 'fetch', async () => Response.redirect('https://medium.com'))
  assert.deepEqual(await (await send('github.com/sveltejs/kit')).json(), {})
  assert.equal(fetch.mock.callCount(), 1)
})

test('GitHub repository metadata includes the official cover and degrades when statistics are unavailable', async t => {
  const image = 'https://repository-images.githubusercontent.com/1/cover'
  const html = '<title>Kit</title><meta name="octolytics-dimension-repository_nwo" content="sveltejs/kit">' +
    `<meta property="og:image" content="${image}">`
  let rateLimited = false
  const fetch = t.mock.method(globalThis, 'fetch', async target => {
    if (target === 'https://api.github.com/repos/sveltejs/kit') {
      return rateLimited ? new Response('', { status: 403 }) : Response.json({
        full_name: 'sveltejs/kit', language: 'JavaScript', stargazers_count: 12, forks_count: 2, description: 'Framework',
      })
    }
    return new Response(html, { headers: { 'content-type': 'text/html' } })
  })
  assert.deepEqual(await (await send('github.com/sveltejs/kit')).json(), {
    title: 'sveltejs/kit', description: 'Framework', image, repository: { language: 'JavaScript', stars: 12, forks: 2 },
  })
  rateLimited = true
  assert.deepEqual(await (await send('github.com/sveltejs/kit')).json(), { title: 'Kit', image })
  await send('github.com/different/repo')
  assert.equal(fetch.mock.callCount(), 5)
})

test('YouTube metadata comes from oEmbed and unavailable previews degrade gracefully', async t => {
  const fetch = t.mock.method(globalThis, 'fetch', async () => Response.json({ title: 'Clip', author_name: 'Author' }))
  assert.deepEqual(await (await send('youtu.be/linlz7-Pnvw')).json(), { title: 'Clip', description: 'Author' })
  assert.equal(new URL(fetch.mock.calls[0].arguments[0]).pathname, '/oembed')
  fetch.mock.mockImplementation(async () => { throw Error('Offline') })
  assert.deepEqual(await (await send('notion.com/templates')).json(), {})
})
