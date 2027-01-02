import test from 'node:test'
import assert from 'node:assert/strict'
import { buildCommandItems, commandPlaceholders, dockPlaceholders, PLACEHOLDER_INTERVAL_MS } from '../src/lib/command.ts'
import { examples } from '../src/lib/examples.ts'
import { defaults, findPins } from '../src/lib/library.ts'
import type { Library } from '../src/lib/types.ts'

function makeLibrary(): Library {
  const seed = examples()
  return {
    pins: seed.pins,
    collections: seed.collections,
    settings: { ...defaults },
  }
}

test('empty command center lists actions, scopes, recent pins, views, and themes', () => {
  const library = makeLibrary()
  const items = buildCommandItems({
    input: '',
    library,
    scope: 'All pins',
    filters: {},
    activeQuery: '',
  })
  assert.equal(items[0].kind, 'action')
  if (items[0].kind === 'action') assert.equal(items[0].action, 'add-pin')

  assert.ok(items.some((i) => i.kind === 'switch-scope' && i.scope === 'Favorites'))
  assert.ok(items.some((i) => i.kind === 'switch-scope' && i.scope === 'code'))
  assert.ok(items.some((i) => i.kind === 'switch-scope' && i.scope === 'YouTube'))
  assert.equal(items.filter((i) => i.section === 'Recent pins').length, 5)
  assert.equal(items.filter((i) => i.kind === 'switch-view').length, 4)
  assert.equal(items.filter((i) => i.kind === 'switch-theme').length, 6)
})

test('supported URLs offer quick save scoped to active collection and details', () => {
  const library = makeLibrary()
  const items = buildCommandItems({
    input: 'github.com/vitejs/vite',
    library,
    scope: 'code',
    filters: {},
    activeQuery: '',
  })
  assert.equal(items[0].kind, 'save-url')
  if (items[0].kind === 'save-url') {
    assert.equal(items[0].collectionId, 'code')
    assert.equal(items[0].parsed.source, 'GitHub')
    assert.match(items[0].subtitle, /Development/)
  }
  assert.equal(items[1].kind, 'save-url-details')
})

test('generic Web URLs offer save-url with Web source', () => {
  const library = makeLibrary()
  const items = buildCommandItems({
    input: 'https://example.com/docs',
    library,
    scope: 'All pins',
    filters: {},
    activeQuery: '',
  })
  assert.equal(items[0].kind, 'save-url')
  if (items[0].kind === 'save-url') {
    assert.equal(items[0].parsed.source, 'Web')
    assert.equal(items[0].parsed.type, 'Link')
  }
  assert.equal(items[1].kind, 'save-url-details')
})

test('duplicate active and trashed URLs offer preview or restore & preview', () => {
  const library = makeLibrary()
  const existing = {
    ...library.pins[0],
    id: 'own-active',
    key: 'https://github.com/vitejs/vite',
    url: 'https://github.com/vitejs/vite',
    source: 'GitHub' as const,
    type: 'Repository' as const,
    title: 'vitejs/vite',
    sample: false,
    deleted: false,
  }
  library.pins = [existing, ...library.pins]
  const activeItems = buildCommandItems({
    input: 'https://github.com/vitejs/vite',
    library,
    scope: 'All pins',
    filters: {},
    activeQuery: '',
  })
  assert.equal(activeItems[0].kind, 'pin')
  if (activeItems[0].kind === 'pin') {
    assert.equal(activeItems[0].badge, 'Saved')
    assert.equal(activeItems[0].restoreFirst, undefined)
  }

  library.pins = [{ ...existing, deleted: true }, ...library.pins.slice(1)]
  const trashedItems = buildCommandItems({
    input: 'https://github.com/vitejs/vite',
    library,
    scope: 'All pins',
    filters: {},
    activeQuery: '',
  })
  assert.equal(trashedItems[0].kind, 'pin')
  if (trashedItems[0].kind === 'pin') {
    assert.equal(trashedItems[0].badge, 'In Trash')
    assert.equal(trashedItems[0].restoreFirst, true)
  }
})

test('invalid URL-like text offers Add pin details prompt with universal link subtitle', () => {
  const library = makeLibrary()
  const items = buildCommandItems({
    input: 'http://127.0.0.1/test',
    library,
    scope: 'All pins',
    filters: {},
    activeQuery: '',
  })
  assert.equal(items[0].kind, 'save-url-details')
  if (items[0].kind === 'save-url-details') {
    assert.equal(items[0].title, 'Add pin…')
    assert.match(items[0].subtitle, /valid public http\(s\) link/i)
  }
})

test('pin search ranks matching pins first with typo tolerance and appends filter action', () => {
  const library = makeLibrary()
  const items = buildCommandItems({
    input: 'harpon',
    library,
    scope: 'All pins',
    filters: {},
    activeQuery: '',
  })
  assert.equal(items[0].kind, 'pin')
  if (items[0].kind === 'pin') {
    assert.equal(items[0].pin.title, 'ThePrimeagen/harpoon')
  }
  const filterAction = items.find((i) => i.kind === 'action' && i.action === 'filter-view')
  assert.ok(filterAction && filterAction.kind === 'action')
  assert.equal(filterAction.shortcut, '⇧ ↵')
  assert.match(filterAction.subtitle, /^1 pin in this view$/)
})

test('switch queries prioritize matching scopes, collections, sources, views, and themes', () => {
  const library = makeLibrary()
  const cases: Array<[string, (item: ReturnType<typeof buildCommandItems>[number]) => boolean]> = [
    ['favorites', (i) => i.kind === 'switch-scope' && i.scope === 'Favorites'],
    ['development', (i) => i.kind === 'switch-scope' && i.scope === 'code'],
    ['youtube', (i) => i.kind === 'switch-scope' && i.scope === 'YouTube'],
    ['discord', (i) => i.kind === 'switch-scope' && i.scope === 'Discord'],
    ['spotify', (i) => i.kind === 'switch-scope' && i.scope === 'Spotify'],
    ['reddit', (i) => i.kind === 'switch-scope' && i.scope === 'Reddit'],
    ['hacker news', (i) => i.kind === 'switch-scope' && i.scope === 'Hacker News'],
    ['list', (i) => i.kind === 'switch-view' && i.view === 'List'],
    ['charcoal', (i) => i.kind === 'switch-theme' && i.theme === 'charcoal'],
    ['dark', (i) => i.kind === 'switch-theme' && (i.theme === 'charcoal' || i.theme === 'slate')],
    ['switch list', (i) => i.kind === 'switch-view' && i.view === 'List'],
  ]
  for (const [input, check] of cases) {
    const items = buildCommandItems({
      input,
      library,
      scope: 'All pins',
      filters: {},
      activeQuery: '',
    })
    assert.ok(items.length > 0, input)
    assert.ok(check(items[0]), `Expected top item for "${input}", got ${JSON.stringify(items[0])}`)
  }
})

test('placeholder hint lists rotate search, add, switch, and preview tips', () => {
  assert.ok(PLACEHOLDER_INTERVAL_MS > 0)
  assert.ok(dockPlaceholders.length >= 4)
  assert.ok(commandPlaceholders.length >= 4)
  const dockText = dockPlaceholders.join(' ').toLowerCase()
  const cmdText = commandPlaceholders.join(' ').toLowerCase()
  for (const term of ['search', 'link', 'switch', 'preview']) {
    assert.ok(dockText.includes(term), `dockPlaceholders missing "${term}"`)
    assert.ok(cmdText.includes(term), `commandPlaceholders missing "${term}"`)
  }
})

test('scope counts deduplicate memberships per row and keep pending visibility separate', () => {
  const library = makeLibrary()
  const pin = {
    ...library.pins[0], id: 'same', source: 'GitHub' as const, url: 'https://github.com/org/project',
    title: 'Needle', favorite: false, collections: ['a', 'a', 'GitHub', 'Favorites', 'Inbox'],
  }
  library.collections = [{ id: 'a', name: 'Alpha' }, { id: 'a', name: 'Beta', pinned: true }]
  library.pins = [
    { ...pin, date: 1 },
    { ...pin, date: 2, collections: [], favorite: true },
    { ...pin, date: 3, invalid: true },
    { ...pin, date: 4, invalid: true, deleted: true },
    { ...pin, date: 5, invalid: true, id: 'hidden', collections: ['Trash'] },
  ]
  const ctx = { library, scope: 'Trash', pending: ['same'], filters: {}, activeQuery: '', input: '' }
  const items = buildCommandItems(ctx)
  const scopes = items.filter((item) => item.kind === 'switch-scope')
  assert.deepEqual(scopes.slice(0, 6).map((item) => [item.title, item.count]), [
    ['All pins', 2], ['Inbox', 1], ['Favorites', 1], ['Trash', 2], ['Beta', 1], ['Alpha', 1],
  ])
  assert.equal(scopes.find((item) => item.scope === 'GitHub')?.count, 2)
  assert.deepEqual(items.filter((item) => item.kind === 'pin').map((item) => item.pin.date), [3, 2, 1])

  const results = buildCommandItems({ ...ctx, input: 'alpha beta' })
  const pins = results.filter((item) => item.kind === 'pin')
  assert.deepEqual(pins.map((item) => item.pin.date), [4, 3, 1])
  assert.match(pins[1].subtitle, /Alpha, Beta/)
  assert.equal(results.at(-1)?.subtitle, '1 pin in this view')

  library.settings.expired = true
  const expanded = buildCommandItems(ctx).filter((item) => item.kind === 'switch-scope')
  assert.equal(expanded.find((item) => item.scope === 'All pins')?.count, 4)
  const filtered = findPins(library, 'All pins', {}, 'alpha beta')
  assert.deepEqual(filtered.map((pin) => pin.date), [3, 1])
})
