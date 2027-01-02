import test from 'node:test'
import assert from 'node:assert/strict'
import { existsSync } from 'node:fs'
import { examples } from '../src/lib/examples.ts'
import { cardLayout, frameMode, PORTRAIT_RATIO } from '../src/lib/layout.ts'
import { githubInfo, thumbnailImage, thumbnailRatio } from '../src/lib/github.ts'
import { defaultTheme, resolveTheme, themes } from '../src/lib/themes.ts'
import {
  defaults,
  findPins,
  inScope,
  isExpiredImageUrl,
  isPinUnavailable,
  isYoutubePlaceholder,
  loadLibrary,
  parseLink,
  parseTags,
  relatedPins,
  settingsVersion,
  storageKey,
  withPreview,
} from '../src/lib/library.ts'
import type { Pin } from '../src/lib/types.ts'

test('an existing library is loaded; a new empty library stays empty', () => {
  const previous = { ...examples(), layout: 'list' }
  const values = new Map<string, string>([[storageKey, JSON.stringify(previous)]])
  const storage = { getItem: (key: string) => values.get(key) }
  const copy = loadLibrary(storage, examples)
  assert.deepEqual(copy.pins, previous.pins)
  assert.equal(copy.settings.view, 'List')
  copy.pins = []
  values.set(storageKey, JSON.stringify(copy))
  assert.deepEqual(loadLibrary(storage, examples).pins, [])
  values.set(storageKey, 'invalid')
  assert.throws(() => loadLibrary(storage, examples))
})

test('tag parsing keeps multiword tags and removes blanks and repeated tags', () => {
  assert.deepEqual(parseTags(' #UX,  side project, , UX,  '), ['UX', 'side project'])
})

test('old sample libraries upgrade once without losing personal pins or duplicating collections', () => {
  const parsedPersonal = parseLink('youtu.be/w7i4amO_zaE?t=37')
  assert.ok(parsedPersonal)
  const personal: Pin = {
    ...parsedPersonal,
    note: 'At 37s',
    id: 'my-pin',
    collections: ['c1'],
    tags: [],
    favorite: false,
    date: Date.now(),
  }
  const previous = {
    pins: [personal, { id: 'demo-portrait', sample: true }],
    collections: [
      { id: 'c1', name: 'Development' },
      { id: 'mine', name: 'My links' },
    ],
    settings: { gap: 15 },
  }
  const values = new Map<string, string>([[storageKey, JSON.stringify(previous)]])
  const storage = { getItem: (k: string) => values.get(k) }
  const upgraded = loadLibrary(storage, examples)
  assert.deepEqual(
    upgraded.pins.filter((p) => p.key === personal.key),
    [personal],
  )
  assert.ok(upgraded.pins.every((p) => p.url && !p.image?.startsWith('/art/')))
  assert.equal(upgraded.collections.filter((c) => c.name === 'Development').length, 1)
  assert.ok(upgraded.pins.find((p) => p.title === 'ThePrimeagen/harpoon')?.collections.includes('c1'))
  assert.equal(upgraded.settings.gap, 15)
  assert.deepEqual(upgraded.collections[1], previous.collections[1])
  upgraded.pins.pop()
  values.set(storageKey, JSON.stringify(upgraded))
  assert.deepEqual(loadLibrary(storage, examples), upgraded)
  values.set(storageKey, JSON.stringify({ ...previous, pins: [personal] }))
  assert.deepEqual(loadLibrary(storage, examples).pins, [personal])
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
    assert.ok(pins.some((p) => p.description?.includes(creator)))
  }
})

test('GitHub repositories render Overview cards with owner metadata', () => {
  const data = examples()
  const repo = data.pins.find((p) => p.source === 'GitHub')
  assert.ok(repo)
  assert.equal(thumbnailImage(repo), undefined)
  assert.equal(thumbnailRatio(repo), 0.72)
  const kit = parseLink('github.com/sveltejs/kit')
  assert.ok(kit)
  assert.equal(githubInfo(kit).avatar, 'https://github.com/sveltejs.png?size=400')
  assert.equal(githubInfo(kit).name, 'kit')
})

test('a late preview preserves edits and cannot overwrite a replacement URL', () => {
  const parsed = parseLink('github.com/sveltejs/kit')
  assert.ok(parsed)
  const pin: Pin = { id: '1', ...parsed, note: '', favorite: false, tags: [], collections: [], date: 1 }
  const preview = { title: 'Kit', description: 'Framework' }
  assert.equal(withPreview(pin, pin, preview).title, 'Kit')
  const edited: Pin = { ...pin, title: 'Research', favorite: true, note: 'Review later' }
  assert.deepEqual(withPreview(edited, pin, preview), {
    ...edited,
    image: undefined,
    description: 'Framework',
    limited: false,
  })
  const changed: Pin = { ...pin, url: 'https://github.com/sveltejs/svelte' }
  assert.equal(withPreview(changed, pin, preview), changed)
  assert.equal(withPreview(pin, pin, {}).limited, true)
})

test('Trash hides pins from all other views and related pins until restored', () => {
  const data = { ...examples(), settings: defaults }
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
  const filters = { tag: 'world cup', source: 'Instagram' as const, date: 'Last 7 days' as const }
  assert.deepEqual(findPins(data, 'football', filters, 'campeones'), [first])
  assert.deepEqual(findPins(data, 'football', filters, 'campeones', first.date + 8 * 86400000), [])
  assert.equal(
    findPins(data, 'Inbox', {}, '').every((p) => !p.collections.length),
    true,
  )
})

test('masonry preserves order, spacing and caption bounds on narrow and wide screens', () => {
  const { pins } = examples()
  for (const width of [298, 390, 710, 850, 1120, 1660]) {
    const settings = { ...defaults, titles: true, tags: true, gap: 13 }
    const { cards, height, size } = cardLayout(pins, width, settings)
    const ends = new Map<number, number>()
    assert.deepEqual(
      cards.map((card) => card.pin),
      pins,
    )
    for (const { x, y, imageHeight, captionHeight } of cards) {
      assert.ok(x >= 0 && x + size <= width + 0.001)
      assert.equal(y, ends.get(x) ?? 0)
      ends.set(x, y + imageHeight + captionHeight + settings.gap)
    }
    assert.equal(height, Math.max(...ends.values()) - settings.gap)
  }
})

test('Portrait shape gives uniform 3:4 cards and supports denser column counts', () => {
  const { pins } = examples()
  const desktop = cardLayout(pins, 1120, { ...defaults, shape: 'Portrait', columns: 7 })
  assert.equal(new Set(desktop.cards.filter((c) => c.y === 0).map((c) => c.x)).size, 7)
  for (const card of desktop.cards) {
    assert.equal(card.imageHeight, Math.round(PORTRAIT_RATIO * desktop.size))
  }
  const wide = cardLayout(pins, 1660, { ...defaults, shape: 'Portrait', columns: 12 })
  assert.equal(new Set(wide.cards.filter((c) => c.y === 0).map((c) => c.x)).size, 12)
  const original = cardLayout(pins, 1120, { ...defaults, shape: 'Original', columns: 7 }, {
    [pins[1].id]: 1.2,
  })
  assert.equal(original.cards[1].imageHeight, Math.round(1.2 * original.size))
})

test('frameMode smart-frames wide and tall media without cropping text-heavy thumbnails', () => {
  // In 3:4 Portrait cards: Reels, 4:5 Posts, 1:1 Posts, 3:4 portraits fill edge-to-edge
  assert.equal(frameMode(16 / 9, PORTRAIT_RATIO), 'cover')
  assert.equal(frameMode(1.25, PORTRAIT_RATIO), 'cover')
  assert.equal(frameMode(1, PORTRAIT_RATIO), 'cover')
  assert.equal(frameMode(PORTRAIT_RATIO, PORTRAIT_RATIO), 'cover')
  // Wide thumbnails fit cleanly inside Portrait cards over ambient blur
  assert.equal(frameMode(9 / 16, PORTRAIT_RATIO), 'wide')
  assert.equal(frameMode(0.625, PORTRAIT_RATIO), 'wide')
  assert.equal(frameMode(0.75, PORTRAIT_RATIO), 'wide')
  assert.equal(frameMode(0.353, PORTRAIT_RATIO), 'wide')
  // Vertical Reels fit cleanly inside Landscape/Square cards
  assert.equal(frameMode(16 / 9, 0.625), 'tall')
  assert.equal(frameMode(16 / 9, 1), 'tall')
  // Missing/invalid ratios default to cover
  assert.equal(frameMode(undefined, PORTRAIT_RATIO), 'cover')
  assert.equal(frameMode(1, 0), 'cover')
})

test('thumbnailRatio provides sensible defaults for unmeasured social and video pins', () => {
  assert.equal(thumbnailRatio({ source: 'Instagram', type: 'Reel' }), 4 / 3)
  assert.equal(thumbnailRatio({ source: 'Instagram', type: 'Post' }), 1)
  assert.equal(thumbnailRatio({ source: 'YouTube', type: 'Video', image: 'https://i.ytimg.com/vi/x/hqdefault.jpg' }), 9 / 16)
  assert.equal(thumbnailRatio({ source: 'Instagram', type: 'Reel', ratio: 1.25 }), 1.25)
  assert.equal(thumbnailRatio({ source: 'GitHub', type: 'Repository' }), 0.72)
})

test('loadLibrary migrates legacy settings once to Portrait 7-column layout', () => {
  const legacy = {
    ...examples(),
    settings: { shape: 'Square' as const, columns: 5, gap: 16, titles: true },
  }
  const values = new Map<string, string>([[storageKey, JSON.stringify(legacy)]])
  const storage = { getItem: (key: string) => values.get(key) }
  const migrated = loadLibrary(storage, examples)
  assert.equal(migrated.settingsVersion, settingsVersion)
  assert.equal(migrated.settings.shape, 'Portrait')
  assert.equal(migrated.settings.columns, 7)
  assert.equal(migrated.settings.gap, 16)
  assert.equal(migrated.settings.titles, true)

  // Re-loading an already migrated library respects subsequent user choices.
  const customized = {
    ...migrated,
    settings: { ...migrated.settings, shape: 'Square' as const, columns: 5 },
  }
  values.set(storageKey, JSON.stringify(customized))
  const reloaded = loadLibrary(storage, examples)
  assert.equal(reloaded.settings.shape, 'Square')
  assert.equal(reloaded.settings.columns, 5)
})

test('isExpiredImageUrl detects expired Meta CDN signed URLs and ignores others', () => {
  const now = Date.UTC(2026, 11, 30)
  const pastHex = Math.floor((now - 86400000) / 1000).toString(16).toUpperCase()
  const futureHex = Math.floor((now + 86400000) / 1000).toString(16).toUpperCase()
  assert.equal(isExpiredImageUrl(`https://scontent.cdninstagram.com/v/pic.jpg?oe=${pastHex}`, now), true)
  assert.equal(isExpiredImageUrl(`https://lookaside.fbcdn.net/v/pic.jpg?oe=${pastHex}`, now), true)
  assert.equal(isExpiredImageUrl(`https://scontent.cdninstagram.com/v/pic.jpg?oe=${futureHex}`, now), false)
  assert.equal(isExpiredImageUrl(`https://i.ytimg.com/vi/abc/hqdefault.jpg?oe=${pastHex}`, now), false)
  assert.equal(isExpiredImageUrl('/pins/CmUv48DLvxd.webp', now), false)
  assert.equal(isExpiredImageUrl(undefined, now), false)
  assert.equal(isExpiredImageUrl('https://[broken', now), true)
})

test('isYoutubePlaceholder detects 120x90 deleted video thumbnails only', () => {
  assert.equal(isYoutubePlaceholder('https://i.ytimg.com/vi/abcdefghijk/hqdefault.jpg', 120, 90), true)
  assert.equal(isYoutubePlaceholder('https://i.ytimg.com/vi/abcdefghijk/hqdefault.jpg', 480, 360), false)
  assert.equal(isYoutubePlaceholder('https://i.ytimg.com/vi/abcdefghijk/default.jpg', 120, 90), false)
  assert.equal(isYoutubePlaceholder('/pins/I0wufgGa6VI.webp', 120, 90), false)
})

test('isPinUnavailable catches invalid, limited, blocked, and expired pins without false positives', () => {
  const now = Date.UTC(2026, 11, 30)
  const pastHex = Math.floor((now - 86400000) / 1000).toString(16).toUpperCase()
  const data = examples()
  assert.ok(data.pins.every((pin) => !isPinUnavailable(pin, now)))
  const base = data.pins[0]
  assert.equal(isPinUnavailable({ ...base, url: 'http://127.0.0.1/bad' }, now), true)
  assert.equal(isPinUnavailable({ ...base, invalid: true }, now), true)
  assert.equal(isPinUnavailable({ ...base, limited: true }, now), true)
  assert.equal(isPinUnavailable({ ...base, title: 'Login · Instagram' }, now), true)
  assert.equal(isPinUnavailable({ ...base, title: 'Login • Instagram' }, now), true)
  assert.equal(isPinUnavailable({ ...base, title: 'Page not found' }, now), true)
  assert.equal(isPinUnavailable({ ...base, title: 'Video unavailable' }, now), true)
  assert.equal(
    isPinUnavailable({ ...base, image: `https://scontent.cdninstagram.com/v/p.jpg?oe=${pastHex}` }, now),
    true,
  )
  assert.equal(
    isPinUnavailable(
      {
        ...base,
        image: `https://scontent.cdninstagram.com/v/p.jpg?oe=${pastHex}`,
        cachedImage: '/api/media/0123456789abcdef0123456789abcdef.jpg',
      },
      now,
    ),
    false,
  )
})

test('relatedPins weights tags twice, preserves ties and skips validation for unrelated pins', () => {
  const library = examples()
  const pin = { ...library.pins[0], tags: ['shared'], collections: ['a', 'b'] }
  const one = { ...pin, id: 'one', tags: [], collections: ['a'] }
  const two = { ...one, id: 'two', collections: ['a', 'b'] }
  const tag = { ...pin, id: 'tag', collections: [] }
  const unrelated = {
    ...one,
    id: 'unrelated',
    collections: [],
    get url(): string {
      throw new Error('Unrelated pins should skip URL validation')
    },
  }
  const pins = [pin, one, unrelated, two, tag, { ...pin, id: 'deleted', deleted: true }]
  assert.deepEqual(relatedPins({ ...library, pins, settings: defaults }, pin), [two, tag, one])
})

test('findPins and relatedPins hide expired/invalid pins by default and honor settings.expired', () => {
  const now = Date.UTC(2026, 11, 30)
  const base = { ...examples(), settings: { ...defaults, expired: false } }
  const good = { ...base.pins[0], id: 'good', tags: ['shared'] }
  const bad = { ...base.pins[1], id: 'bad', tags: ['shared'], limited: true }
  const expired = { ...base.pins[2], id: 'expired', tags: ['shared'], title: 'Login · Instagram' }
  const pendingPin = { ...base.pins[3], id: 'pending', tags: ['shared'], invalid: true }
  const trashedBad = { ...base.pins[4], id: 'trashed-bad', deleted: true, invalid: true }
  const lib = { ...base, pins: [good, bad, expired, pendingPin, trashedBad] }

  assert.deepEqual(
    findPins(lib, 'All pins', {}, '', now, ['pending']).map((p) => p.id),
    ['good', 'pending'],
  )
  assert.deepEqual(
    findPins(lib, 'Trash', {}, '', now).map((p) => p.id),
    ['trashed-bad'],
  )
  assert.deepEqual(relatedPins(lib, good), [])

  const shown = { ...lib, settings: { ...defaults, expired: true } }
  assert.equal(findPins(shown, 'All pins', {}, '', now).length, 4)
  assert.equal(relatedPins(shown, good).length, 3)
})

test('withPreview clears invalid flag on successful refresh and keeps it when still unavailable', () => {
  const parsed = parseLink('www.instagram.com/p/demo/')
  assert.ok(parsed)
  const broken: Pin = {
    id: 'b1',
    ...parsed,
    title: 'Login · Instagram',
    note: '',
    favorite: false,
    tags: [],
    collections: [],
    date: 1,
    limited: true,
    invalid: true,
  }
  const recovered = withPreview(broken, broken, {
    title: 'Actual Post',
    image: 'https://scontent.cdninstagram.com/v/ok.jpg',
  })
  assert.equal(recovered.title, 'Actual Post')
  assert.equal(recovered.limited, false)
  assert.equal('invalid' in recovered, false)

  const stillBroken = withPreview(broken, broken, {})
  assert.equal(stillBroken.limited, true)
  assert.equal(stillBroken.invalid, true)
})

test('withPreview merges meta and marks limited false when meta is returned without an image', () => {
  const parsed = parseLink('https://news.ycombinator.com/item?id=42000123')
  assert.ok(parsed)
  const pin: Pin = {
    id: 'hn-1',
    ...parsed,
    note: '',
    favorite: false,
    tags: [],
    collections: [],
    date: 1,
    meta: { author: 'initial' },
  }
  const updated = withPreview(pin, pin, {
    meta: { points: 245, comments: 88, domain: 'svelte.dev' },
  })
  assert.equal(updated.limited, false)
  assert.equal(updated.image, undefined)
  assert.deepEqual(updated.meta, {
    author: 'initial',
    points: 245,
    comments: 88,
    domain: 'svelte.dev',
  })
})

test('themes catalog defines 6 cohesive light and dark palettes', () => {
  assert.equal(themes.length, 6)
  assert.equal(new Set(themes.map((t) => t.id)).size, 6)
  assert.ok(themes.some((t) => t.scheme === 'light'))
  assert.ok(themes.some((t) => t.scheme === 'dark'))
  assert.equal(defaultTheme, 'daylight')
})

test('resolveTheme handles valid IDs, unknown values, and legacy background hex colors', () => {
  assert.equal(resolveTheme('matcha'), 'matcha')
  assert.equal(resolveTheme('slate', '#ffffff'), 'slate')
  assert.equal(resolveTheme('unknown-theme'), 'daylight')
  assert.equal(resolveTheme(undefined, '#18181b'), 'charcoal')
  assert.equal(resolveTheme(undefined, '#000'), 'charcoal')
  assert.equal(resolveTheme(undefined, '#fafafa'), 'daylight')
  assert.equal(resolveTheme(undefined, 'not-a-color'), 'daylight')
})

test('loadLibrary migrates legacy background setting to theme and strips background key', () => {
  const darkLegacy = {
    ...examples(),
    settingsVersion: 2,
    settings: { background: '#121212' },
  }
  const values = new Map<string, string>([[storageKey, JSON.stringify(darkLegacy)]])
  const storage = { getItem: (key: string) => values.get(key) }
  const migratedDark = loadLibrary(storage, examples)
  assert.equal(migratedDark.settings.theme, 'charcoal')
  assert.equal('background' in migratedDark.settings, false)

  const lightLegacy = {
    ...examples(),
    settingsVersion: 2,
    settings: { background: '#ffffff' },
  }
  values.set(storageKey, JSON.stringify(lightLegacy))
  assert.equal(loadLibrary(storage, examples).settings.theme, 'daylight')

  const valid = {
    ...migratedDark,
    settings: { ...migratedDark.settings, theme: 'dusk' as const },
  }
  values.set(storageKey, JSON.stringify(valid))
  assert.equal(loadLibrary(storage, examples).settings.theme, 'dusk')
})

test('Discord refresh preserves custom titles and retains the last good profile on lookup failure', () => {
  const parsed = parseLink('discord.com/users/123456789012345678')
  assert.ok(parsed)
  const discord = { id: '123456789012345678', created: '2015-12-07T16:13:12.216Z', badges: [] }
  const pin: Pin = {
    ...parsed, id: '1', note: '', favorite: false, tags: [], collections: [], date: 1,
    title: 'Sam', meta: { author: 'Sam', handle: '@sam', discord }, cachedImage: '/api/media/old',
  }
  assert.equal(withPreview(pin, pin, { title: parsed.title, meta: { domain: 'discord.com' } }), pin)
  assert.equal(withPreview(pin, pin, {}), pin)
  const preview = { title: 'Sam Lee', image: 'https://cdn.discordapp.com/new.png', meta: { author: 'Sam Lee', discord } }
  assert.equal(withPreview(pin, pin, preview).title, 'Sam Lee')
  assert.equal(withPreview(pin, pin, preview).cachedImage, undefined)
  assert.equal(withPreview({ ...pin, title: 'My friend' }, pin, preview).title, 'My friend')
})
