import test from 'node:test'
import assert from 'node:assert/strict'
import { parseLink, matches, sources } from '../src/lib/library.js'
import { examples } from '../src/lib/examples.js'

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
  assert.equal(parseLink('dev.notion.site/page').source, 'Notion')
  assert.equal(parseLink('gist.github.com/abc').source, 'GitHub')
  assert.equal(parseLink('instagram.com/reel/example').type, 'Reel')
  assert.equal(parseLink('github.com/org/repo').type, 'Repository')
})
test('duplicate keys ignore tracking and YouTube link styles, and keep the original timestamp', () => {
  const video = parseLink('youtu.be/linlz7-Pnvw?t=10')
  assert.equal(video.key, parseLink('https://www.youtube.com/watch?v=linlz7-Pnvw&si=xyz').key)
  assert.ok(video.url.endsWith('?t=10'))
  assert.equal(
    parseLink('www.instagram.com/p/demo/?igsh=abc').key,
    parseLink('instagram.com/p/demo').key,
  )
})
test('Medium URLs can supply a readable fallback heading', () => {
  const pin = parseLink('blog.medium.com/an-intro-to-maps-123456789abc?source=copy')
  assert.equal(pin.title, 'An intro to maps')
  assert.equal(pin.type, 'Article')
})
test('sample links cover exactly the five supported services', () => {
  const { pins } = examples()
  assert.deepEqual(new Set(pins.map((p) => parseLink(p.url).source)), new Set(sources))
  assert.equal(new Set(pins.map((p) => p.key)).size, pins.length)
})
test('search combines terms from tags, collections, notes, and title with typo tolerance', () => {
  const { pins, collections } = examples()
  const pin = { ...pins[1], tags: ['react'], title: 'shadcn/ui', note: 'Prototype animation in C++' }
  collections.find(c => c.id === pin.collections[0]).name = 'Side projects'
  assert.ok(matches(pin, 'side reatc', collections))
  assert.ok(matches(pin, 'prototpe shad', collections))
  assert.ok(matches(pin, 'C++', collections))
  assert.ok(!matches(pin, 'C#', collections))
  assert.ok(!matches(pin, 'animation photography', collections))
})
