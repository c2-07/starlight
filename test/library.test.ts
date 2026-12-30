import test from 'node:test'
import assert from 'node:assert/strict'
import { parseLink, matches, sources } from '../src/lib/library.ts'
import { examples } from '../src/lib/examples.ts'

test('only supported HTTP(S) pages can be pinned', () => {
  for (const value of [
    'ftp://github.com/',
    'https://notgithub.com',
    'medium.com.example.org',
    'https://youtube.com@localhost',
    'http://127.0.0.1',
    'instagram.com:8888',
    'javascript:alert(1)',
    'https://name:pass@github.com',
    'https://example.com?site=notion.com',
  ]) {
    assert.equal(parseLink(value), null, value)
  }
  assert.equal(parseLink('dev.notion.site/page')?.source, 'Notion')
  assert.equal(parseLink('gist.github.com/abc')?.source, 'GitHub')
  assert.equal(parseLink('instagram.com/reel/example')?.type, 'Reel')
  assert.equal(parseLink('github.com/org/repo')?.type, 'Repository')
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

test('sample links cover exactly the five supported services', () => {
  const { pins } = examples()
  assert.deepEqual(new Set(pins.map((p) => parseLink(p.url)?.source)), new Set(sources))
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
