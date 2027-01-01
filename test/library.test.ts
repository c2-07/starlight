import test from 'node:test'
import assert from 'node:assert/strict'
import { coreSources, parseLink, matches } from '../src/lib/library.ts'
import { examples } from '../src/lib/examples.ts'

test('invalid and non-public URLs are rejected while public web links are accepted', () => {
  for (const value of [
    'ftp://github.com/',
    'https://youtube.com@localhost',
    'http://127.0.0.1',
    'instagram.com:8888',
    'javascript:alert(1)',
    'https://name:pass@github.com',
    'http://localhost/secret',
    'http://printer.local',
    'notadomain',
  ]) {
    assert.equal(parseLink(value), null, value)
  }

  for (const value of [
    'https://notgithub.com',
    'https://medium.com.example.org',
    'https://example.com?site=notion.com',
  ]) {
    const parsed = parseLink(value)
    assert.ok(parsed, value)
    assert.equal(parsed.source, 'Web')
    assert.equal(parsed.type, 'Link')
  }

  assert.equal(parseLink('dev.notion.site/page')?.source, 'Notion')
  assert.equal(parseLink('gist.github.com/abc')?.source, 'GitHub')
  assert.equal(parseLink('instagram.com/reel/example')?.type, 'Reel')
  assert.equal(parseLink('github.com/org/repo')?.type, 'Repository')
})

test('parseLink recognizes all 15 additional sources and normalizes keys', () => {
  // X (x.com, twitter.com, fxtwitter.com share the same key)
  const xPost = parseLink('https://x.com/sveltejs/status/1847683920193847291?s=20&t=abc')
  assert.ok(xPost)
  assert.equal(xPost.source, 'X')
  assert.equal(xPost.type, 'Post')
  assert.equal(xPost.key, 'x:1847683920193847291')
  assert.equal(
    parseLink('https://twitter.com/sveltejs/status/1847683920193847291')?.key,
    xPost.key,
  )
  assert.equal(
    parseLink('https://fxtwitter.com/sveltejs/status/1847683920193847291')?.key,
    xPost.key,
  )

  // Bluesky
  const bsky = parseLink('https://bsky.app/profile/Svelte.dev/post/3lbxyz12345')
  assert.ok(bsky)
  assert.equal(bsky.source, 'Bluesky')
  assert.equal(bsky.type, 'Post')
  assert.equal(bsky.key, 'bsky:svelte.dev/3lbxyz12345')

  // Reddit (/r/.../comments/... and redd.it/...)
  const reddit = parseLink('https://www.reddit.com/r/sveltejs/comments/1abcde2/svelte_5_is_out/')
  assert.ok(reddit)
  assert.equal(reddit.source, 'Reddit')
  assert.equal(reddit.type, 'Post')
  assert.equal(reddit.key, 'reddit:1abcde2')
  assert.equal(parseLink('https://redd.it/1abcde2')?.key, reddit.key)

  // Hacker News
  const hn = parseLink('https://news.ycombinator.com/item?id=42000123')
  assert.ok(hn)
  assert.equal(hn.source, 'Hacker News')
  assert.equal(hn.type, 'Discussion')
  assert.equal(hn.key, 'hn:42000123')

  // Substack
  const substack = parseLink('https://foo.substack.com/p/designing-fast-interfaces')
  assert.ok(substack)
  assert.equal(substack.source, 'Substack')
  assert.equal(substack.type, 'Article')
  assert.equal(substack.title, 'Designing fast interfaces')

  // Spotify (track, album, playlist, episode, intl-de/track)
  const spTrack = parseLink('https://open.spotify.com/track/4cOdK2wGLETKBW3PvgPWqT?si=abc')
  assert.ok(spTrack)
  assert.equal(spTrack.source, 'Spotify')
  assert.equal(spTrack.type, 'Track')
  assert.equal(spTrack.key, 'spotify:track:4cOdK2wGLETKBW3PvgPWqT')
  assert.equal(
    parseLink('https://open.spotify.com/intl-de/track/4cOdK2wGLETKBW3PvgPWqT')?.key,
    spTrack.key,
  )
  assert.equal(parseLink('https://open.spotify.com/album/1DFixLWuPkv3KT3TnV35m3')?.type, 'Album')
  assert.equal(parseLink('https://open.spotify.com/playlist/37i9dQZF1DXcBWIGoYBM5M')?.type, 'Playlist')
  assert.equal(parseLink('https://open.spotify.com/episode/512ojhOuo1ktJprKbVcKyQ')?.type, 'Podcast')

  // Figma (/design/... and /file/...)
  const figmaDesign = parseLink('https://www.figma.com/design/AbCdEf12345/Design-System')
  assert.ok(figmaDesign)
  assert.equal(figmaDesign.source, 'Figma')
  assert.equal(figmaDesign.type, 'Design')
  assert.equal(figmaDesign.key, 'figma:AbCdEf12345')
  assert.equal(parseLink('https://www.figma.com/file/AbCdEf12345/Design-System')?.key, figmaDesign.key)

  // Dribbble
  const dribbble = parseLink('https://dribbble.com/shots/24567890-Interactive-Cards')
  assert.ok(dribbble)
  assert.equal(dribbble.source, 'Dribbble')
  assert.equal(dribbble.type, 'Design')

  // Pinterest (pin.it and pinterest.com/pin/...)
  const pinShort = parseLink('https://pin.it/5AbCdEf')
  assert.ok(pinShort)
  assert.equal(pinShort.source, 'Pinterest')
  assert.equal(pinShort.type, 'Pin')
  const pinFull = parseLink('https://www.pinterest.com/pin/123456789012345678/')
  assert.ok(pinFull)
  assert.equal(pinFull.source, 'Pinterest')
  assert.equal(pinFull.type, 'Pin')

  // Letterboxd
  const lb = parseLink('https://letterboxd.com/film/dune-part-two/')
  assert.ok(lb)
  assert.equal(lb.source, 'Letterboxd')
  assert.equal(lb.type, 'Film')
  assert.equal(lb.title, 'Dune part two')

  // Goodreads
  const gr = parseLink('https://www.goodreads.com/book/show/840.The_Design_of_Everyday_Things')
  assert.ok(gr)
  assert.equal(gr.source, 'Goodreads')
  assert.equal(gr.type, 'Book')

  // arXiv (/abs/... and /pdf/...pdf)
  const arxivAbs = parseLink('https://arxiv.org/abs/1706.03762')
  assert.ok(arxivAbs)
  assert.equal(arxivAbs.source, 'arXiv')
  assert.equal(arxivAbs.type, 'Paper')
  assert.equal(arxivAbs.key, 'arxiv:1706.03762')
  assert.equal(parseLink('https://arxiv.org/pdf/1706.03762.pdf')?.key, arxivAbs.key)

  // npm (plain & scoped)
  const npmPlain = parseLink('https://www.npmjs.com/package/svelte')
  assert.ok(npmPlain)
  assert.equal(npmPlain.source, 'npm')
  assert.equal(npmPlain.type, 'Package')
  assert.equal(npmPlain.key, 'npm:svelte')
  const npmScoped = parseLink('https://www.npmjs.com/package/@sveltejs/kit')
  assert.ok(npmScoped)
  assert.equal(npmScoped.source, 'npm')
  assert.equal(npmScoped.type, 'Package')
  assert.equal(npmScoped.key, 'npm:@sveltejs/kit')

  // Discord (invite, message and profile)
  const dcInvite = parseLink('https://discord.gg/svelte')
  assert.ok(dcInvite)
  assert.equal(dcInvite.source, 'Discord')
  assert.equal(dcInvite.type, 'Server')
  assert.equal(dcInvite.key, 'discord:invite:svelte')
  const dcMsg = parseLink('https://discord.com/channels/1/2/3')
  assert.ok(dcMsg)
  assert.equal(dcMsg.source, 'Discord')
  assert.equal(dcMsg.type, 'Message')
  assert.equal(dcMsg.key, 'discord:msg:1/2/3')

  const profile = parseLink('discordapp.com/users/123456789012345678/?ref=share')
  assert.deepEqual(profile, {
    url: 'https://discord.com/users/123456789012345678',
    source: 'Discord',
    type: 'Profile',
    title: 'Discord user · 123456789012345678',
    key: 'discord:user:123456789012345678',
  })
  assert.deepEqual(parseLink(profile.url), profile)
  assert.notEqual(parseLink('discord.com/users/@me')?.type, 'Profile')
  assert.notEqual(parseLink('discord.com/users/123/settings')?.type, 'Profile')

  // Web fallback
  const web = parseLink('https://example.com/post')
  assert.ok(web)
  assert.equal(web.source, 'Web')
  assert.equal(web.type, 'Link')
  assert.equal(web.title, 'Post')
})

test('duplicate keys ignore tracking and YouTube link styles, and keep the original timestamp', () => {
  const video = parseLink('youtu.be/linlz7-Pnvw?t=10')
  assert.ok(video)
  assert.equal(video.key, parseLink('https://www.youtube.com/watch?v=linlz7-Pnvw&si=xyz')?.key)
  assert.ok(video.url.endsWith('?t=10'))
  assert.equal(
    parseLink('www.instagram.com/p/demo/?igsh=abc')?.key,
    parseLink('instagram.com/p/demo')?.key,
  )
  assert.equal(
    parseLink('https://www.instagram.com/reels/DD-KT-OAL_U/')?.key,
    parseLink('https://instagram.com/cristiano/reel/DD-KT-OAL_U/?igsh=xyz')?.key,
  )
  assert.equal(parseLink('https://www.instagram.com/reels/DD-KT-OAL_U/')?.type, 'Reel')
  assert.equal(parseLink('https://m.instagram.com/leomessi/p/CmUv48DLvxd/')?.type, 'Post')
  assert.equal(parseLink('https://instagr.am/p/CmUv48DLvxd/')?.source, 'Instagram')
})

test('Medium URLs can supply a readable fallback heading', () => {
  const pin = parseLink('blog.medium.com/an-intro-to-maps-123456789abc?source=copy')
  assert.ok(pin)
  assert.equal(pin.title, 'An intro to maps')
  assert.equal(pin.type, 'Article')
})

test('sample links cover the core sources and have unique keys', () => {
  const { pins } = examples()
  assert.deepEqual(new Set(pins.map((p) => parseLink(p.url)?.source)), new Set(coreSources))
  assert.equal(new Set(pins.map((p) => p.key)).size, pins.length)
})

test('search combines terms from tags, collections, notes, and title with typo tolerance', () => {
  const { pins, collections } = examples()
  const pin = { ...pins[1], tags: ['react'], title: 'shadcn/ui', note: 'Prototype animation in C++' }
  const firstCollection = collections.find((c) => c.id === pin.collections[0])
  assert.ok(firstCollection)
  firstCollection.name = 'Side projects'
  assert.ok(matches(pin, 'side reatc', collections))
  assert.ok(matches(pin, 'prototpe shad', collections))
  assert.ok(matches(pin, 'C++', collections))
  assert.ok(!matches(pin, 'C#', collections))
  assert.ok(!matches(pin, 'animation photography', collections))
})

test('search matches pin.meta author, handle, subreddit, and domain', () => {
  const { pins, collections } = examples()
  const pin = {
    ...pins[0],
    meta: {
      author: 'Rich Harris',
      handle: '@Rich_Harris',
      subreddit: 'r/sveltejs',
      domain: 'svelte.dev',
    },
  }
  assert.ok(matches(pin, 'rich harris', collections))
  assert.ok(matches(pin, '@rich_harris', collections))
  assert.ok(matches(pin, 'r/sveltejs', collections))
  assert.ok(matches(pin, 'svelte.dev', collections))
  assert.ok(!matches(pin, 'angular.io', collections))
})
