import { coreSources, inScope, isPinUnavailable, matches, parseLink, sources } from './library.ts'
import { themes } from './themes.ts'
import type {
  Collection,
  Filters,
  Library,
  ParsedLink,
  Pin,
  SourceName,
  ThemeId,
  ViewMode,
} from './types.ts'

export const PLACEHOLDER_INTERVAL_MS = 2800

export const dockPlaceholders: readonly string[] = [
  'Search pins…',
  'Paste a link to add…',
  'Switch view or theme…',
  'Jump to collections…',
  'Search & preview…',
]

export const commandPlaceholders: readonly string[] = [
  'Search pins and press Enter to preview…',
  'Paste any link to add…',
  'Switch to Favorites, collections, or sources…',
  'Switch view (Cards, List, Timeline, Canvas) or theme…',
  'Type to search, or press ⇧↵ to filter this view…',
]

export type CommandSection =
  | 'Add pin'
  | 'Actions'
  | 'Pins'
  | 'Switch to'
  | 'Recent pins'
  | 'View'
  | 'Theme'
  | 'More'

export type CommandItem =
  | {
      id: string
      section: CommandSection
      kind: 'save-url'
      title: string
      subtitle: string
      parsed: ParsedLink
      collectionId?: string
    }
  | {
      id: string
      section: CommandSection
      kind: 'save-url-details'
      title: string
      subtitle: string
      url: string
      source?: SourceName
    }
  | {
      id: string
      section: CommandSection
      kind: 'pin'
      title: string
      subtitle: string
      pin: Pin
      badge?: string
      restoreFirst?: boolean
    }
  | {
      id: string
      section: CommandSection
      kind: 'switch-scope'
      title: string
      subtitle: string
      scope: string
      iconKey?: string
      source?: SourceName
      active: boolean
      count?: number
    }
  | {
      id: string
      section: CommandSection
      kind: 'switch-view'
      title: string
      subtitle: string
      view: ViewMode
      active: boolean
    }
  | {
      id: string
      section: CommandSection
      kind: 'switch-theme'
      title: string
      subtitle: string
      theme: ThemeId
      swatchCanvas: string
      swatchAccent: string
      active: boolean
    }
  | {
      id: string
      section: CommandSection
      kind: 'action'
      action:
        | 'add-pin'
        | 'new-collection'
        | 'toggle-sidebar'
        | 'settings'
        | 'clear-filters'
        | 'filter-view'
      title: string
      subtitle: string
      shortcut?: string
      queryText?: string
    }

export interface CommandBuildContext {
  input: string
  library: Library
  scope: string
  filters: Filters
  activeQuery: string
  pending?: readonly string[]
}

const coreScopes: readonly { scope: string; iconKey: string; subtitle: string; keywords: string }[] = [
  { scope: 'All pins', iconKey: 'all', subtitle: 'Library view', keywords: 'switch go open library all pins home' },
  { scope: 'Inbox', iconKey: 'inbox', subtitle: 'Unfiled pins', keywords: 'switch go open inbox unfiled unsorted' },
  { scope: 'Favorites', iconKey: 'favorites', subtitle: 'Starred pins', keywords: 'switch go open favorites favourites starred stars' },
  { scope: 'Trash', iconKey: 'trash', subtitle: 'Deleted pins', keywords: 'switch go open trash deleted bin archive' },
]

const viewOptions: readonly { view: ViewMode; subtitle: string; keywords: string }[] = [
  { view: 'Cards', subtitle: 'Gallery grid view', keywords: 'switch view layout mode cards gallery grid masonry' },
  { view: 'List', subtitle: 'Compact rows view', keywords: 'switch view layout mode list rows table' },
  { view: 'Timeline', subtitle: 'Chronological view', keywords: 'switch view layout mode timeline date history' },
  { view: 'Canvas', subtitle: 'Freeform board view', keywords: 'switch view layout mode canvas board freeform' },
]

export function hasActiveFilters(filters: Filters): boolean {
  return Boolean(filters.source || filters.type || filters.tag || filters.date)
}

export function scopeLabel(library: Library, scope: string): string {
  const collection = library.collections.find((c) => c.id === scope)
  return collection?.name || scope
}

function closeWord(a: string, b: string): boolean {
  if (Math.abs(a.length - b.length) > 1) return false
  if (a.length < b.length) return closeWord(b, a)
  let i = 0
  while (i < b.length && a[i] === b[i]) i++
  if (a.length > b.length) return a.slice(i + 1) === b.slice(i)
  return (
    a.slice(i + 1) === b.slice(i + 1) ||
    (a[i] === b[i + 1] && a[i + 1] === b[i] && a.slice(i + 2) === b.slice(i + 2))
  )
}

function matchesCommand(title: string, keywords: string, query: string): { matched: boolean; strong: boolean; score: number } {
  const q = query.trim().toLowerCase()
  const titleLower = title.toLowerCase()
  const combined = `${titleLower} ${keywords.toLowerCase()}`
  const terms = q.split(/\s+/).filter(Boolean)
  const words = combined.split(/[^a-z0-9]+/).filter(Boolean)

  const matched = terms.every((term) => {
    if (combined.includes(term)) return true
    if (term.length < 4 || !/^[a-z]+$/.test(term)) return false
    return words.some((word) => closeWord(word, term))
  })
  if (!matched) return { matched: false, strong: false, score: 0 }

  let score = 10
  let strong = false
  if (titleLower === q) {
    score = 120
    strong = true
  } else if (titleLower.startsWith(q)) {
    score = 90
    strong = true
  } else if (titleLower.includes(q)) {
    score = 65
    if (q.length >= 3) strong = true
  } else if (terms.every((t) => titleLower.includes(t))) {
    score = 55
    strong = true
  } else if (terms.length >= 2) {
    score = 45
    strong = true
  } else if (
    ['dark', 'light', 'theme', 'settings', 'preferences', 'sidebar', 'collection', 'favorites', 'favourites', 'inbox', 'trash'].includes(q)
  ) {
    score = 50
    strong = true
  }
  return { matched: true, strong, score }
}

function scorePin(pin: Pin, query: string, scope: string): number {
  const q = query.trim().toLowerCase()
  const title = pin.title.toLowerCase()
  let score = 0
  if (title === q) score += 100
  else if (title.startsWith(q)) score += 60
  else if (title.includes(q)) score += 35
  if (inScope(pin, scope)) score += 15
  if (pin.tags.some((t) => t.toLowerCase().includes(q))) score += 12
  return score
}

function visiblePool(library: Library, pending: readonly string[], includeTrash: boolean): Pin[] {
  return library.pins.filter((pin) => {
    if (pin.deleted && !includeTrash) return false
    if (pin.deleted) return true
    return library.settings.expired || pending.includes(pin.id) || !isPinUnavailable(pin)
  })
}

function scopeCount(library: Library, key: string): number {
  return library.pins.filter(
    (pin) =>
      inScope(pin, key) &&
      (key === 'Trash' || library.settings.expired || !isPinUnavailable(pin)),
  ).length
}

function orderedCollections(collections: Collection[]): Collection[] {
  return [
    ...collections.filter((c) => Boolean(c.pinned)),
    ...collections.filter((c) => !c.pinned),
  ]
}

function pinSubtitle(pin: Pin, collections: Collection[]): string {
  const groupNames = collections
    .filter((c) => pin.collections.includes(c.id))
    .map((c) => c.name)
  const parts: string[] = [pin.source, pin.type]
  if (pin.deleted) parts.push('Trash')
  else if (groupNames.length) parts.push(groupNames.slice(0, 2).join(', '))
  return parts.join(' · ')
}

function pinItem(pin: Pin, collections: Collection[], section: CommandSection, extra?: { badge?: string; restoreFirst?: boolean }): CommandItem {
  return {
    id: `${section === 'Add pin' ? 'add-dup' : 'pin'}:${pin.id}`,
    section,
    kind: 'pin',
    title: pin.title,
    subtitle: extra?.restoreFirst
      ? `In Trash · ${pin.source} · Restore & preview`
      : extra?.badge === 'Saved'
        ? `Already saved · ${pin.source} · Open preview`
        : pinSubtitle(pin, collections),
    pin,
    ...(extra?.badge && { badge: extra.badge }),
    ...(extra?.restoreFirst && { restoreFirst: true }),
  }
}

function switchScopeItems(
  library: Library,
  currentScope: string,
  includeAllSources = false,
): Array<{ item: CommandItem; keywords: string }> {
  const items: Array<{ item: CommandItem; keywords: string }> = []
  for (const core of coreScopes) {
    items.push({
      item: {
        id: `scope:${core.scope}`,
        section: 'Switch to',
        kind: 'switch-scope',
        title: core.scope,
        subtitle: core.subtitle,
        scope: core.scope,
        iconKey: core.iconKey,
        active: currentScope === core.scope,
        count: scopeCount(library, core.scope),
      },
      keywords: core.keywords,
    })
  }
  for (const collection of orderedCollections(library.collections)) {
    items.push({
      item: {
        id: `scope:${collection.id}`,
        section: 'Switch to',
        kind: 'switch-scope',
        title: collection.name,
        subtitle: collection.pinned ? 'Pinned collection' : 'Collection',
        scope: collection.id,
        iconKey: collection.icon || 'folder',
        active: currentScope === collection.id,
        count: scopeCount(library, collection.id),
      },
      keywords: `switch go open collection folder ${collection.name}`,
    })
  }
  const sourceList = includeAllSources
    ? sources
    : sources.filter(
        (source) =>
          coreSources.includes(source) ||
          currentScope === source ||
          library.pins.some((p) => !p.deleted && p.source === source),
      )
  for (const source of sourceList) {
    items.push({
      item: {
        id: `scope:${source}`,
        section: 'Switch to',
        kind: 'switch-scope',
        title: source,
        subtitle: 'Source',
        scope: source,
        source,
        active: currentScope === source,
        count: scopeCount(library, source),
      },
      keywords: `switch go open source platform ${source}`,
    })
  }
  return items
}

function switchViewItems(library: Library): Array<{ item: CommandItem; keywords: string }> {
  return viewOptions.map((opt) => ({
    item: {
      id: `view:${opt.view}`,
      section: 'View',
      kind: 'switch-view',
      title: opt.view,
      subtitle: opt.subtitle,
      view: opt.view,
      active: library.settings.view === opt.view,
    },
    keywords: opt.keywords,
  }))
}

function switchThemeItems(library: Library): Array<{ item: CommandItem; keywords: string }> {
  return themes.map((t) => ({
    item: {
      id: `theme:${t.id}`,
      section: 'Theme',
      kind: 'switch-theme',
      title: t.name,
      subtitle: t.scheme === 'dark' ? 'Dark theme' : 'Light theme',
      theme: t.id,
      swatchCanvas: t.swatch.canvas,
      swatchAccent: t.swatch.accent,
      active: library.settings.theme === t.id,
    },
    keywords: `switch theme color palette appearance ${t.scheme} ${t.id} ${t.name}`,
  }))
}

function actionItems(ctx: CommandBuildContext): Array<{ item: CommandItem; keywords: string }> {
  const { scope, activeQuery, filters } = ctx
  const list: Array<{ item: CommandItem; keywords: string }> = []
  if (scope !== 'Trash') {
    list.push({
      item: {
        id: 'action:add-pin',
        section: 'Actions',
        kind: 'action',
        action: 'add-pin',
        title: 'Add pin',
        subtitle: 'Save any link from 20+ apps and the web',
        shortcut: 'N',
      },
      keywords: 'add pin new save create link url bookmark paste',
    })
  }
  if (activeQuery || hasActiveFilters(filters)) {
    list.push({
      item: {
        id: 'action:clear-filters',
        section: 'Actions',
        kind: 'action',
        action: 'clear-filters',
        title: 'Clear active search & filters',
        subtitle: activeQuery ? `Current filter: “${activeQuery}”` : 'Reset all active filters',
      },
      keywords: 'clear reset search filters query remove',
    })
  }
  list.push(
    {
      item: {
        id: 'action:new-collection',
        section: 'More',
        kind: 'action',
        action: 'new-collection',
        title: 'New collection',
        subtitle: 'Create a folder to organize pins',
      },
      keywords: 'new create add collection folder group',
    },
    {
      item: {
        id: 'action:toggle-sidebar',
        section: 'More',
        kind: 'action',
        action: 'toggle-sidebar',
        title: 'Toggle sidebar',
        subtitle: 'Show or hide the navigation rail',
        shortcut: '⌘ \\',
      },
      keywords: 'toggle show hide collapse expand sidebar nav rail menu',
    },
    {
      item: {
        id: 'action:settings',
        section: 'More',
        kind: 'action',
        action: 'settings',
        title: 'Library settings',
        subtitle: 'Preferences, integrations, sync, export & shortcuts',
      },
      keywords: 'open settings preferences options config shortcuts export import instagram dm telegram discord sync extension bookmarklet',
    },
  )
  return list
}

function isUrlLike(text: string): boolean {
  return /^(https?:\/\/|www\.)/i.test(text) || /^[\w-]+(\.[\w-]+)+\//i.test(text)
}

function matchingPins(
  library: Library,
  scope: string,
  query: string,
  pending: readonly string[],
): Pin[] {
  const pool = visiblePool(library, pending, scope === 'Trash')
  return pool
    .filter((pin) => matches(pin, query, library.collections))
    .sort((a, b) => {
      if (scope === 'Trash' && Boolean(a.deleted) !== Boolean(b.deleted)) {
        return a.deleted ? -1 : 1
      }
      const diff = scorePin(b, query, scope) - scorePin(a, query, scope)
      return diff !== 0 ? diff : b.date - a.date
    })
}

export function buildCommandItems(ctx: CommandBuildContext): CommandItem[] {
  const { input, library, scope, pending = [] } = ctx
  const trimmed = input.trim()

  if (!trimmed) {
    const actions = actionItems(ctx)
    const primaryActions = actions.filter((entry) => entry.item.section === 'Actions').map((e) => e.item)
    const moreActions = actions.filter((entry) => entry.item.section === 'More').map((e) => e.item)
    const scopes = switchScopeItems(library, scope, false).map((e) => e.item)
    const views = switchViewItems(library).map((e) => e.item)
    const themeItems = switchThemeItems(library).map((e) => e.item)
    const recentPins = visiblePool(library, pending, false)
      .sort((a, b) => b.date - a.date)
      .slice(0, 5)
      .map((pin) => pinItem(pin, library.collections, 'Recent pins'))

    return [
      ...primaryActions,
      ...scopes,
      ...recentPins,
      ...views,
      ...themeItems,
      ...moreActions,
    ]
  }

  const parsed = parseLink(trimmed)
  if (parsed) {
    const result: CommandItem[] = []
    const duplicate = library.pins.find((p) => p.key === parsed.key && !p.sample)
    if (duplicate && !duplicate.deleted) {
      result.push(pinItem(duplicate, library.collections, 'Add pin', { badge: 'Saved' }))
    } else if (duplicate && duplicate.deleted) {
      result.push(
        pinItem(duplicate, library.collections, 'Add pin', {
          badge: 'In Trash',
          restoreFirst: true,
        }),
      )
    } else {
      const targetCollection = library.collections.find((c) => c.id === scope)
      result.push(
        {
          id: `save:${parsed.key}`,
          section: 'Add pin',
          kind: 'save-url',
          title: `Add “${parsed.title}”`,
          subtitle: `Save ${parsed.source} ${parsed.type.toLowerCase()} to ${targetCollection ? targetCollection.name : 'All pins'}`,
          parsed,
          ...(targetCollection && { collectionId: targetCollection.id }),
        },
        {
          id: `save-details:${parsed.key}`,
          section: 'Add pin',
          kind: 'save-url-details',
          title: 'Add with details…',
          subtitle: 'Add custom title, tags, note, or collections',
          url: parsed.url,
          source: parsed.source,
        },
      )
    }
    const related = matchingPins(library, scope, trimmed, pending)
      .filter((pin) => !duplicate || pin.id !== duplicate.id)
      .slice(0, 6)
      .map((pin) => pinItem(pin, library.collections, 'Pins'))
    return [...result, ...related]
  }

  if (isUrlLike(trimmed)) {
    const result: CommandItem[] = [
      {
        id: 'save-details:unsupported',
        section: 'Add pin',
        kind: 'save-url-details',
        title: 'Add pin…',
        subtitle: 'Enter a valid public http(s) link',
        url: trimmed,
      },
    ]
    const matchedPins = matchingPins(library, scope, trimmed, pending)
      .slice(0, 6)
      .map((pin) => pinItem(pin, library.collections, 'Pins'))
    return [...result, ...matchedPins]
  }

  const allMatches = matchingPins(library, scope, trimmed, pending)
  const pinResults = allMatches
    .slice(0, 12)
    .map((pin) => pinItem(pin, library.collections, 'Pins'))

  const currentScopeMatchCount = visiblePool(library, pending, scope === 'Trash').filter(
    (pin) => inScope(pin, scope) && matches(pin, trimmed, library.collections),
  ).length

  const scoredActions = actionItems(ctx)
    .map((entry) => ({ item: entry.item, ...matchesCommand(entry.item.title, entry.keywords, trimmed) }))
    .filter((entry) => entry.matched)
    .sort((a, b) => b.score - a.score)

  const scoredSwitches = [
    ...switchScopeItems(library, scope, true),
    ...switchViewItems(library),
    ...switchThemeItems(library),
  ]
    .map((entry) => ({ item: entry.item, ...matchesCommand(entry.item.title, entry.keywords, trimmed) }))
    .filter((entry) => entry.matched)
    .sort((a, b) => b.score - a.score)

  const hasStrongCommand =
    scoredActions.some((e) => e.strong) || scoredSwitches.some((e) => e.strong)

  const commandResults = [
    ...scoredActions.map((e) => e.item),
    ...scoredSwitches.map((e) => e.item),
  ]

  const ordered: CommandItem[] = []
  if (hasStrongCommand) {
    const strongActions = scoredActions.filter((e) => e.strong).map((e) => e.item)
    const strongSwitches = scoredSwitches.filter((e) => e.strong).map((e) => e.item)
    const weakCommands = [
      ...scoredActions.filter((e) => !e.strong).map((e) => e.item),
      ...scoredSwitches.filter((e) => !e.strong).map((e) => e.item),
    ]
    ordered.push(...strongActions, ...strongSwitches, ...pinResults, ...weakCommands)
  } else {
    ordered.push(...pinResults, ...commandResults)
  }

  if (currentScopeMatchCount > 0) {
    ordered.push({
      id: `action:filter-view:${trimmed}`,
      section: 'Actions',
      kind: 'action',
      action: 'filter-view',
      title: `Filter “${trimmed}” in ${scopeLabel(library, scope)}`,
      subtitle: `${currentScopeMatchCount} ${currentScopeMatchCount === 1 ? 'pin' : 'pins'} in this view`,
      shortcut: '⇧ ↵',
      queryText: trimmed,
    })
  }

  return ordered
}
