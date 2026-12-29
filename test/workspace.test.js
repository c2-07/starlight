import test from 'node:test'
import assert from 'node:assert/strict'
import { examples } from '../src/lib/examples.js'
import { cardLayout } from '../src/lib/layout.js'
import { existsSync } from 'node:fs'
import { githubInfo, setGithubStyle, thumbnailImage, thumbnailRatio } from '../src/lib/github.js'
import {
  defaults, findPins, inScope, loadLibrary, parseLink, parseTags, relatedPins, storageKey, withPreview,
} from '../src/lib/library.js'

test('an existing library is copied once; a new empty library stays empty', () => {
  const previous = { ...examples(), layout: 'list' }
  const values = new Map([['pinfolio.v1', JSON.stringify(previous)]])
  const storage = { getItem: key => values.get(key) }
  const copy = loadLibrary(storage, examples)
  assert.deepEqual(copy.pins, previous.pins)
  assert.equal(copy.settings.view, 'List')
  copy.pins = []
  values.set(storageKey, JSON.stringify(copy))
  assert.deepEqual(loadLibrary(storage, examples).pins, [])
  assert.deepEqual(JSON.parse(values.get('pinfolio.v1')), previous)
  values.set(storageKey, 'invalid')
  assert.throws(() => loadLibrary(storage, examples))
})

test('tag parsing keeps multiword tags and removes blanks and repeated tags', () => {
  assert.deepEqual(parseTags(' #UX,  side project, , UX,  '), ['UX', 'side project'])
})

test('old sample libraries upgrade once without losing personal pins or duplicating collections', () => {
  for (const key of [storageKey, 'pinfolio.v1']) {
    const personal = { ...parseLink('youtu.be/w7i4amO_zaE?t=37'), note: 'At 37s', id: 'my-pin', collections: ['c1'], tags: [] }
    const previous = {
      pins: [personal, { id: key === storageKey ? 'demo-portrait' : 'sample1', sample: true }],
      collections: [{ id: 'c1', name: 'Development' }, { id: 'mine', name: 'My links' }],
      settings: { gap: 15 },
    }
    const values = new Map([[key, JSON.stringify(previous)]])
    const storage = { getItem: k => values.get(k) }
    const upgraded = loadLibrary(storage, examples)
    assert.deepEqual(upgraded.pins.filter(p => p.key === personal.key), [personal])
    assert.ok(upgraded.pins.every(p => p.url && !p.image?.startsWith('/art/')))
    assert.equal(upgraded.collections.filter(c => c.name === 'Development').length, 1)
    assert.ok(upgraded.pins.find(p => p.title === 'ThePrimeagen/harpoon').collections.includes('c1'))
    assert.equal(upgraded.settings.gap, 15)
    assert.deepEqual(upgraded.collections[1], previous.collections[1])
    upgraded.pins.pop()
    values.set(storageKey, JSON.stringify(upgraded))
    assert.deepEqual(loadLibrary(storage, examples), upgraded)
    values.set(storageKey, JSON.stringify({ ...previous, pins: [personal] }))
    assert.deepEqual(loadLibrary(storage, examples).pins, [personal])
  }
})

test('starter pins link directly to posts and videos and each thumbnail exists locally', () => {
  const { pins } = examples()
  for (const pin of pins) {
    assert.ok(existsSync(`static${pin.image}`), pin.title)
    if (pin.avatar) assert.ok(existsSync(`static${pin.avatar}`))
    if (pin.source === 'Instagram') assert.ok(['Reel', 'Post'].includes(pin.type))
    if (pin.source === 'YouTube') assert.equal(pin.type, 'Video')
    if (pin.source === 'Medium') assert.equal(pin.type, 'Article')
  }
  for (const creator of ['ThePrimeagen', 'Marques Brownlee', '@leomessi', '@cristiano']) {
    assert.ok(pins.some(p => p.description.includes(creator)))
  }
})

test('GitHub choices can apply to one pin or all repositories and survive late metadata', () => {
  const data = examples()
  const repo = data.pins.find(p => p.source === 'GitHub')
  const single = setGithubStyle(data, 'Avatar', repo.id)
  const changed = single.pins.find(p => p.id === repo.id)
  assert.equal(single.pins.filter(p => p.githubStyle).length, 1)
  assert.equal(thumbnailImage(changed), repo.avatar)
  assert.equal(thumbnailRatio(changed), 1)
  const fresh = withPreview(changed, repo, { image: 'https://opengraph.githubassets.com/1/ThePrimeagen/harpoon' })
  assert.equal(thumbnailImage(fresh), repo.avatar)
  const all = setGithubStyle(single, 'Social')
  assert.equal(all.githubStyle, 'Social')
  assert.ok(all.pins.every(p => p.source === 'GitHub' ? p.githubStyle === 'Social' : !p.githubStyle))
  assert.equal(thumbnailImage(all.pins.find(p => p.id === repo.id)), repo.image)
  assert.equal(githubInfo(parseLink('github.com/sveltejs/kit')).avatar, 'https://github.com/sveltejs.png?size=400')
  assert.equal(githubInfo(parseLink('github.com/sveltejs/kit')).name, 'kit')
})

test('a late preview preserves edits and cannot overwrite a replacement URL', () => {
  const pin = { id: '1', ...parseLink('github.com/sveltejs/kit') }
  const preview = { title: 'Kit', description: 'Framework' }
  assert.equal(withPreview(pin, pin, preview).title, 'Kit')
  const edited = { ...pin, title: 'Research', favorite: true, note: 'Review later' }
  assert.deepEqual(withPreview(edited, pin, preview), {
    ...edited, image: undefined, description: 'Framework', limited: false,
  })
  const changed = { ...pin, url: 'https://github.com/sveltejs/svelte' }
  assert.equal(withPreview(changed, pin, preview), changed)
  assert.equal(withPreview(pin, pin, {}).limited, true)
})

test('Trash hides pins from all other views and related pins until restored', () => {
  const data = examples()
  const [first, second] = data.pins
  second.tags = [...first.tags]
  assert.ok(relatedPins(data, first).includes(second))
  second.deleted = true
  second.favorite = true
  assert.ok(inScope(second, 'Trash'))
  for (const key of ['Favorites', 'All pins', second.source, ...second.collections]) {
    assert.equal(inScope(second, key), false)
  }
  assert.ok(!relatedPins(data, first).includes(second))
  second.deleted = false
  assert.ok(inScope(second, 'Favorites'))
  assert.ok(!inScope(second, 'Trash'))
})

test('source, tag, date, search and collection filters intersect', () => {
  const data = { ...examples(), settings: defaults }
  const first = data.pins[0]
  const filters = { tag: 'world cup', source: 'Instagram', date: 'Last 7 days' }
  assert.deepEqual(findPins(data, 'football', filters, 'campeones'), [first])
  assert.deepEqual(findPins(data, 'football', filters, 'campeones', first.date + 8 * 86400000), [])
  assert.equal(findPins(data, 'Inbox', {}, '').every(p => !p.collections.length), true)
})

test('masonry preserves order, spacing and caption bounds on narrow and wide screens', () => {
  const { pins } = examples()
  for (const width of [298, 390, 710, 850, 1120, 1660]) {
    const settings = { ...defaults, titles: true, tags: true, gap: 13 }
    const { cards, height, size } = cardLayout(pins, width, settings)
    const ends = new Map()
    assert.deepEqual(cards.map(card => card.pin), pins)
    for (const { x, y, imageHeight, captionHeight } of cards) {
      assert.ok(x >= 0 && x + size <= width + .001)
      assert.equal(y, ends.get(x) ?? 0)
      ends.set(x, y + imageHeight + captionHeight + settings.gap)
    }
    assert.equal(height, Math.max(...ends.values()) - settings.gap)
  }
})
