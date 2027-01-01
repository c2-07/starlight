import { findPins, sources } from './library.ts'
import type {
  DateFilter,
  Filters,
  Library,
  SavedWorkspace,
  SourceName,
  StorageLike,
  ViewMode,
  WritableStorageLike,
} from './types.ts'

export const workspaceStateKey = 'starlight.state.v1'
export const scrollStateKey = 'starlight.scroll.v1'

const builtInScopes = new Set(['All pins', 'Inbox', 'Favorites', 'Trash'])
const validDateFilters = new Set<DateFilter>(['Today', 'Last 7 days', 'Last 30 days'])
const validSources = new Set<string>(sources)

export function sanitizeFilters(raw: unknown): Filters {
  if (!raw || typeof raw !== 'object') return {}
  const input = raw as Record<string, unknown>
  const out: Filters = {}
  if (typeof input.source === 'string' && validSources.has(input.source)) {
    out.source = input.source as SourceName
  }
  if (typeof input.type === 'string') {
    const trimmed = input.type.trim()
    if (trimmed) out.type = trimmed
  }
  if (typeof input.tag === 'string') {
    const trimmed = input.tag.trim()
    if (trimmed) out.tag = trimmed
  }
  if (typeof input.date === 'string' && validDateFilters.has(input.date as DateFilter)) {
    out.date = input.date as DateFilter
  }
  return out
}

export function resolveWorkspaceState(raw: unknown, library: Library): SavedWorkspace {
  const input = raw && typeof raw === 'object' ? (raw as Record<string, unknown>) : {}
  const collectionIds = new Set(library.collections.map((c) => c.id))
  const rawScope = typeof input.scope === 'string' ? input.scope : ''
  const scope =
    builtInScopes.has(rawScope) || validSources.has(rawScope) || collectionIds.has(rawScope)
      ? rawScope
      : 'All pins'
  const filters = sanitizeFilters(input.filters)
  const query = typeof input.query === 'string' ? input.query.slice(0, 500) : ''
  const rawDetails = typeof input.details === 'string' ? input.details : ''
  const details =
    rawDetails && findPins(library, scope, filters, query).some((p) => p.id === rawDetails)
      ? rawDetails
      : ''
  const result: SavedWorkspace = { scope, filters, query, details }
  if (typeof input.updatedAt === 'number' && Number.isFinite(input.updatedAt) && input.updatedAt > 0) {
    result.updatedAt = input.updatedAt
  }
  return result
}

export function loadWorkspaceState(storage: StorageLike, library: Library): SavedWorkspace | null {
  let raw: string | null | undefined
  try {
    raw = storage.getItem(workspaceStateKey)
  } catch {
    return null
  }
  if (!raw) return null
  try {
    const parsed: unknown = JSON.parse(raw)
    if (!parsed || typeof parsed !== 'object') return null
    return resolveWorkspaceState(parsed, library)
  } catch {
    return null
  }
}

export function saveWorkspaceState(storage: WritableStorageLike, state: SavedWorkspace): void {
  try {
    storage.setItem(workspaceStateKey, JSON.stringify(state))
  } catch {
    /* Ignore storage quota or permission errors. */
  }
}

export function workspaceContextKey(
  scope: string,
  filters: Filters,
  query: string,
  view: ViewMode,
): string {
  const clean = sanitizeFilters(filters)
  return JSON.stringify([
    scope,
    clean.source || '',
    clean.type || '',
    clean.tag || '',
    clean.date || '',
    query,
    view,
  ])
}

export function loadScrollTop(storage: StorageLike, contextKey: string): number {
  let raw: string | null | undefined
  try {
    raw = storage.getItem(scrollStateKey)
  } catch {
    return 0
  }
  if (!raw) return 0
  try {
    const parsed = JSON.parse(raw) as { key?: unknown; scrollTop?: unknown } | null
    if (!parsed || typeof parsed !== 'object') return 0
    if (parsed.key !== contextKey) return 0
    if (typeof parsed.scrollTop !== 'number' || !Number.isFinite(parsed.scrollTop)) return 0
    return parsed.scrollTop > 0 ? parsed.scrollTop : 0
  } catch {
    return 0
  }
}

export function saveScrollTop(
  storage: WritableStorageLike,
  contextKey: string,
  scrollTop: number,
): void {
  try {
    const top = Number.isFinite(scrollTop) && scrollTop > 0 ? Math.round(scrollTop) : 0
    storage.setItem(scrollStateKey, JSON.stringify({ key: contextKey, scrollTop: top }))
  } catch {
    /* Ignore storage quota or permission errors. */
  }
}
