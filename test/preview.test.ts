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
  assert.equal((await send('http://127.0.0.1/secret')).status, 400)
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

test('X previews fetch api.fxtwitter.com metadata and engagement metrics', async (t) => {
  t.mock.method(globalThis, 'fetch', async (target: string | URL | Request) => {
    assert.equal(String(target), 'https://api.fxtwitter.com/sveltejs/status/1847683920193847291')
    return Response.json({
      tweet: {
        text: 'Svelte 5 is officially out!',
        author: { name: 'Svelte', screen_name: 'sveltejs' },
        likes: 4200,
        retweets: 810,
        replies: 190,
        media: { photos: [{ url: 'https://pbs.twimg.com/media/svelte5.jpg' }] },
      },
    })
  })
  const res = await send('https://x.com/sveltejs/status/1847683920193847291')
  assert.deepEqual(await res.json(), {
    title: 'Svelte: Svelte 5 is officially out!',
    description: 'Svelte 5 is officially out!',
    image: 'https://pbs.twimg.com/media/svelte5.jpg',
    meta: {
      author: 'Svelte',
      handle: '@sveltejs',
      likes: 4200,
      reposts: 810,
      comments: 190,
    },
  })
})

test('Hacker News previews fetch Firebase item API with domain, points, comments and author', async (t) => {
  t.mock.method(globalThis, 'fetch', async (target: string | URL | Request) => {
    assert.equal(String(target), 'https://hacker-news.firebaseio.com/v0/item/42000123.json')
    return Response.json({
      title: 'Show HN: Starlight',
      url: 'https://www.svelte.dev/blog/starlight',
      by: 'pg',
      score: 312,
      descendants: 94,
    })
  })
  const res = await send('https://news.ycombinator.com/item?id=42000123')
  assert.deepEqual(await res.json(), {
    title: 'Show HN: Starlight',
    description: 'https://www.svelte.dev/blog/starlight',
    meta: {
      author: 'pg',
      points: 312,
      comments: 94,
      domain: 'svelte.dev',
    },
  })
})

test('Spotify previews use oEmbed and include embedUrl metadata', async (t) => {
  t.mock.method(globalThis, 'fetch', async (target: string | URL | Request) => {
    assert.ok(String(target).startsWith('https://open.spotify.com/oembed?url='))
    return Response.json({
      title: 'Midnight City',
      thumbnail_url: 'https://i.scdn.co/image/ab67616d0000b273cover',
    })
  })
  const res = await send('https://open.spotify.com/track/4cOdK2wGLETKBW3PvgPWqT')
  assert.deepEqual(await res.json(), {
    title: 'Midnight City',
    image: 'https://i.scdn.co/image/ab67616d0000b273cover',
    meta: {
      mediaKind: 'track',
      embedUrl: 'https://open.spotify.com/embed/track/4cOdK2wGLETKBW3PvgPWqT',
    },
  })
})

test('arXiv previews parse Atom XML for title, authors, year, category and description', async (t) => {
  const xml = `<?xml version="1.0" encoding="UTF-8"?>
    <feed xmlns="http://www.w3.org/2005/Atom" xmlns:arxiv="http://arxiv.org/schemas/atom">
      <entry>
        <title>Attention Is All You Need</title>
        <summary>The dominant sequence transduction models are based on complex recurrent or convolutional neural networks.</summary>
        <published>2017-06-12T17:57:34Z</published>
        <author><name>Ashish Vaswani</name></author>
        <author><name>Noam Shazeer</name></author>
        <arxiv:primary_category term="cs.CL"/>
      </entry>
    </feed>`
  t.mock.method(globalThis, 'fetch', async (target: string | URL | Request) => {
    assert.equal(String(target), 'https://export.arxiv.org/api/query?id_list=1706.03762')
    return new Response(xml, { headers: { 'content-type': 'application/atom+xml' } })
  })
  const res = await send('https://arxiv.org/abs/1706.03762')
  assert.deepEqual(await res.json(), {
    title: 'Attention Is All You Need',
    description:
      'The dominant sequence transduction models are based on complex recurrent or convolutional neural networks.',
    meta: {
      authors: ['Ashish Vaswani', 'Noam Shazeer'],
      year: '2017',
      category: 'cs.CL',
    },
  })
})

test('npm previews combine registry metadata and weekly download counts', async (t) => {
  t.mock.method(globalThis, 'fetch', async (target: string | URL | Request) => {
    const href = String(target)
    if (href === 'https://registry.npmjs.org/%40sveltejs%2Fkit') {
      return Response.json({
        name: '@sveltejs/kit',
        description: 'Web development, streamlined',
        'dist-tags': { latest: '2.15.0' },
        license: 'MIT',
      })
    }
    if (href === 'https://api.npmjs.org/downloads/point/last-week/%40sveltejs%2Fkit') {
      return Response.json({ downloads: 987654 })
    }
    throw new Error(`Unexpected URL: ${href}`)
  })
  const res = await send('https://www.npmjs.com/package/@sveltejs/kit')
  assert.deepEqual(await res.json(), {
    title: '@sveltejs/kit',
    description: 'Web development, streamlined',
    meta: {
      version: '2.15.0',
      downloads: 987654,
      license: 'MIT',
    },
  })
})

test('Reddit previews read JSON listing with subreddit, points, comments and author', async (t) => {
  t.mock.method(globalThis, 'fetch', async (target: string | URL | Request) => {
    assert.equal(String(target), 'https://www.reddit.com/r/sveltejs/comments/1abcde2/svelte_5.json?raw_json=1')
    return Response.json([
      {
        data: {
          children: [
            {
              data: {
                title: 'Svelte 5 Runes Deep Dive',
                selftext: 'Runes simplify reactivity across modules.',
                subreddit: 'sveltejs',
                author: 'rich',
                score: 540,
                num_comments: 72,
              },
            },
          ],
        },
      },
    ])
  })
  const res = await send('https://www.reddit.com/r/sveltejs/comments/1abcde2/svelte_5/')
  assert.deepEqual(await res.json(), {
    title: 'Svelte 5 Runes Deep Dive',
    description: 'Runes simplify reactivity across modules.',
    meta: {
      subreddit: 'r/sveltejs',
      author: 'u/rich',
      points: 540,
      comments: 72,
    },
  })
})

test('Discord invite previews return guild name, description, icon URL and member counts', async (t) => {
  t.mock.method(globalThis, 'fetch', async (target: string | URL | Request) => {
    assert.equal(String(target), 'https://discord.com/api/v10/invites/svelte?with_counts=true')
    return Response.json({
      guild: {
        id: '457912077277855764',
        name: 'Svelte',
        description: 'Official Svelte community server',
        icon: 'a_iconhash123',
      },
      approximate_member_count: 68000,
      approximate_presence_count: 4200,
    })
  })
  const res = await send('https://discord.gg/svelte')
  assert.deepEqual(await res.json(), {
    title: 'Svelte',
    description: 'Official Svelte community server',
    image: 'https://cdn.discordapp.com/icons/457912077277855764/a_iconhash123.png?size=256',
    meta: {
      members: 68000,
      online: 4200,
      domain: 'discord.com',
    },
  })
})

test('Web previews resolve relative og:image, link icon favicon and meta.domain', async (t) => {
  t.mock.method(
    globalThis,
    'fetch',
    async () =>
      new Response(
        '<head>' +
          '<meta property="og:title" content="Example Guide">' +
          '<meta property="og:description" content="A helpful web guide">' +
          '<meta property="og:image" content="/assets/cover.png">' +
          '<link rel="icon" href="/favicon.ico">' +
          '</head>',
        { headers: { 'content-type': 'text/html' } },
      ),
  )
  const res = await send('https://www.example.com/guides/start')
  assert.deepEqual(await res.json(), {
    title: 'Example Guide',
    description: 'A helpful web guide',
    image: 'https://www.example.com/assets/cover.png',
    meta: {
      domain: 'example.com',
      favicon: 'https://www.example.com/favicon.ico',
    },
  })
})

test('Discord profile previews use the configured bot and fall back to the ID', async (t) => {
  const id = '123456789012345678'
  const profile = `https://discord.com/users/${id}`
  const fallback = { title: `Discord user · ${id}`, meta: { domain: 'discord.com' } }
  const previous = process.env
  process.env = { ...previous, DISCORD_BOT_TOKEN: '', DISCORD_PUBLIC_LOOKUP: 'false', STARLIGHT_INTEGRATIONS_FILE: '/dev/null' }
  t.after(() => { process.env = previous })
  const lookup = t.mock.method(globalThis, 'fetch', async (target: string, init: RequestInit) => {
    assert.equal(target, `https://discord.com/api/v10/users/${id}`)
    assert.equal(init.redirect, 'error')
    assert.equal(new Headers(init.headers).get('authorization'), 'Bot test-token')
    return Response.json({ id, username: 'sam', global_name: 'Sam Lee', avatar: 'abc123' })
  })
  assert.deepEqual(await (await send(profile)).json(), fallback)
  assert.equal(lookup.mock.callCount(), 0)
  process.env.DISCORD_BOT_TOKEN = 'test-token'
  assert.deepEqual(await (await send(profile)).json(), {
    title: 'Sam Lee',
    image: `https://cdn.discordapp.com/avatars/${id}/abc123.png?size=512`,
    meta: {
      domain: 'discord.com', author: 'Sam Lee', handle: '@sam',
      discord: { id, created: '2015-12-07T16:13:12.216Z', badges: [] },
    },
  })
  lookup.mock.mockImplementation(async () => new Response(null, { status: 404 }))
  assert.deepEqual(await (await send(profile)).json(), fallback)
})

test('Discord profiles without credentials use only the ID and retain only public fields', async (t) => {
  const previous = process.env
  process.env = { ...previous, DISCORD_BOT_TOKEN: '', DISCORD_PUBLIC_LOOKUP: 'true', STARLIGHT_INTEGRATIONS_FILE: '/dev/null' }
  t.after(() => { process.env = previous })
  const id = '123456789012345678'
  const lookup = t.mock.method(globalThis, 'fetch', async (target: string, init: RequestInit) => {
    assert.equal(target, `https://japi.rest/discord/v1/user/${id}`)
    assert.equal(init.headers, undefined)
    assert.equal(init.redirect, 'error')
    return Response.json({ data: {
      id, username: 'sam', global_name: null, avatar: null, public_flags: 576, banner: 'a_abc123',
      accent_color: 42, bio: 'Building things', email: 'private@example.org', locale: 'en-US',
      primary_guild: { identity_enabled: true, tag: 'TEAM' },
      avatar_decoration_data: { asset: 'a_test' },
    } })
  })
  const profile = `https://discord.com/users/${id}?ref=example`
  assert.deepEqual(await (await send(profile)).json(), {
    title: '@sam', description: 'Building things',
    image: `https://cdn.discordapp.com/embed/avatars/${Number((BigInt(id) >> 22n) % 6n)}.png`,
    meta: {
      domain: 'discord.com', author: '@sam', handle: '@sam',
      discord: {
        id, created: '2015-12-07T16:13:12.216Z', badges: ['House Bravery', 'Early Supporter'],
        tag: 'TEAM', accent: '#00002a', banner: `https://cdn.discordapp.com/banners/${id}/a_abc123.gif?size=1024`,
        decoration: 'https://cdn.discordapp.com/avatar-decoration-presets/a_test.png?size=160',
      },
    },
  })
  lookup.mock.mockImplementation(async () => Response.json({ data: { id: '98765', username: 'wrong' } }))
  assert.deepEqual(await (await send(profile)).json(), { title: `Discord user · ${id}`, meta: { domain: 'discord.com' } })
})
