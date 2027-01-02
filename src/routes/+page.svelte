<script lang="ts">
  import { onMount, tick } from 'svelte'
  import type { Component } from 'svelte'
  import {
    Ellipsis, Plus, SlidersHorizontal, X, Trash2,
    Inbox, SearchX, Pencil, Link2Off, GalleryVerticalEnd, Rows2, List, LayoutDashboard,
  } from '../lib/icons.ts'
  import '@fontsource-variable/instrument-sans'
  import './app.css'
  import Sidebar from '../lib/Sidebar.svelte'
  import SidebarIcon from '../lib/SidebarIcon.svelte'
  import Gallery from '../lib/Gallery.svelte'
  import Options from '../lib/Options.svelte'
  import Inspector from '../lib/Inspector.svelte'
  import Preview from '../lib/Preview.svelte'
  import Dialog from '../lib/Dialog.svelte'
  import Editor from '../lib/Editor.svelte'
  import Dock from '../lib/Dock.svelte'
  import CommandCenter from '../lib/CommandCenter.svelte'
  import Tooltip from '../lib/Tooltip.svelte'
  import { appear, exit, findPinRect, glideX, scrollPinIntoView } from '../lib/motion.ts'
  import type { RectSnapshot } from '../lib/motion.ts'
  import { examples } from '../lib/examples.ts'
  import { ScrollNavController } from '../lib/scroll-nav.ts'
  import { EdgeIntentTracker } from '../lib/edge-intent.ts'
  import {
    loadScrollTop, loadWorkspaceState, resolveWorkspaceState, saveScrollTop, saveWorkspaceState, workspaceContextKey,
  } from '../lib/workspace-state.ts'
  import {
    defaults, findPins, inScope, isPinUnavailable, loadLibrary, normalizeSettings, parseLink, parseTags, storageKey, withPreview,
  } from '../lib/library.ts'
  import type {
    CaptureSource, CapturedItem, Collection, EditorTask, Filters, IntegrationsPublicConfig,
    Library, ParsedLink, Pin, PreviewMetadata, SavedWorkspace, Settings, ThemeId, ViewMode,
  } from '../lib/types.ts'

  const emptyIntegrationsConfig = (): IntegrationsPublicConfig => ({
    instagram: {
      configured: false,
      oauthConfigured: false,
      hasVerifyToken: false,
      hasAppSecret: false,
      hasAccessToken: false,
      autoReply: false,
      account: { connected: false },
    },
    telegram: {
      configured: false,
      hasSecretToken: false,
      allowedChatIds: [],
      autoReply: false,
    },
    discord: {
      configured: false,
      hasBotToken: false,
      hasPublicKey: false,
      channels: [],
    },
    sync: {
      hasGithubToken: false,
      redditFeedConfigured: false,
      hasRedditToken: false,
      hasYoutubeApiKey: false,
    },
    capture: {
      token: '',
      enabled: false,
    },
  })

  const captureSourceLabels: Record<CaptureSource, string> = {
    'instagram-dm': 'DM',
    telegram: 'Telegram',
    discord: 'Discord',
    extension: 'Extension',
    shortcut: 'Shortcut',
    'github-stars': 'GitHub Stars',
    'reddit-saved': 'Reddit Saved',
    'youtube-sync': 'YouTube Sync',
    api: 'API',
  }

  let library = $state.raw<Library>({ pins: [], collections: [], settings: defaults })
  let integrationsConfig = $state<IntegrationsPublicConfig>(emptyIntegrationsConfig())
  let serverSyncStatus = $state('')
  let ready = $state(false)
  let failure = $state('')
  let scope = $state('All pins')
  let query = $state('')
  let filters = $state<Filters>({})
  let menu = $state('')
  let task = $state.raw<EditorTask | null>(null)
  let selected = $state<string[]>([])
  let details = $state('')
  let lightbox = $state('')
  let pending = $state<string[]>([])
  let collapsed = $state(false)
  let mobile = $state(false)
  let narrow = $state(false)
  let drawer = $state(false)
  let peeking = $state(false)
  let pinning = $state(false)
  let peekFocused = $state(false)
  let morphFromSidebar = $state(false)
  let showSidebarBtn = $state<HTMLButtonElement | undefined>()
  let previewRef = $state<{ dismiss: () => Promise<void> } | undefined>()
  let dockTrigger = $state<HTMLButtonElement | undefined>()
  let commandOpen = $state(false)
  let commandAnchor: Element | null = null
  const scrollNav = new ScrollNavController()
  const edgeIntent = new EdgeIntentTracker()
  let viewport = $state<HTMLDivElement | undefined>()
  let mainEl = $state<HTMLElement | undefined>()
  let headerEl = $state<HTMLElement | undefined>()
  let sidebarShellEl = $state<HTMLDivElement | undefined>()
  let toast = $state('')
  let scrolled = $state(false)
  let navHidden = $state(false)
  let navHovered = $state(false)
  let navFocused = $state(false)
  let previewTheme = $state<ThemeId | null>(null)
  let previewOrigin = $state<RectSnapshot | null>(null)
  let segGroup = $state<HTMLDivElement | undefined>()
  let segPill = $state<HTMLSpanElement | undefined>()
  let segMounted = false
  let timer: ReturnType<typeof setTimeout> | undefined
  let syncDebounceTimer: ReturnType<typeof setTimeout> | undefined
  let scrollSaveTimer: ReturnType<typeof setTimeout> | undefined
  let peekEnterTimer: ReturnType<typeof setTimeout> | undefined
  let peekLeaveTimer: ReturnType<typeof setTimeout> | undefined
  let pinTimer: ReturnType<typeof setTimeout> | undefined
  let peekDeadline = 0
  let pendingServerPayload: string | null = null
  let hadLocalWorkspace = false
  let localWorkspaceUpdatedAt = 0
  let lastFilterSig = ''
  let lastSavedWorkspaceSig = ''
  let anchor: Element | null = null
  let activeTheme = $derived<ThemeId>(previewTheme ?? library.settings.theme)
  let navLocked = $derived(Boolean(menu || navHovered || navFocused || task || commandOpen || lightbox))
  const viewModes: [ViewMode, Component<{ size?: number }>][] = [
    ['Cards', GalleryVerticalEnd],
    ['List', Rows2],
    ['Timeline', List],
    ['Canvas', LayoutDashboard],
  ]
  let area = $derived(library.collections.find((group) => group.id === scope))
  let heading = $derived(area?.name || scope)
  let active = $derived(
    (Object.entries(filters) as [keyof Filters, string | undefined][]).filter(
      (entry): entry is [keyof Filters, string] => Boolean(entry[1]),
    ),
  )
  let pins = $derived(findPins(library, scope, filters, query, undefined, pending))
  let expiredCount = $derived(library.pins.filter((p) => !p.deleted && isPinUnavailable(p)).length)
  let hiddenInScope = $derived(
    scope === 'Trash' || library.settings.expired
      ? 0
      : library.pins.filter((p) => inScope(p, scope) && !pending.includes(p.id) && isPinUnavailable(p)).length,
  )
  let current = $derived(library.pins.find((p) => p.id === details))
  let expanded = $derived(library.pins.find((p) => p.id === lightbox))
  let index = $derived(pins.findIndex((p) => p.id === lightbox))
  let selectedIds = $derived(new Set(selected))
  let selection = $derived(pins.filter((p) => selectedIds.has(p.id)))
  let starred = $derived(selection.every((p) => p.favorite))
  let rail = $derived(mobile ? drawer : !collapsed)
  let docked = $derived(!mobile && !collapsed)
  let floatingPeek = $derived(!mobile && collapsed && peeking)
  let sidebarVisible = $derived(mobile ? drawer : !collapsed || peeking)

  function clearPeekTimers(): void {
    clearTimeout(peekEnterTimer)
    clearTimeout(peekLeaveTimer)
    peekEnterTimer = undefined
    peekLeaveTimer = undefined
    peekDeadline = 0
  }
  function cancelPeekOpen(): void {
    clearTimeout(peekEnterTimer)
    peekEnterTimer = undefined
    peekDeadline = 0
  }
  function schedulePeekOpen(delayMs: number, now: number, reset = false): void {
    if (mobile || !collapsed || peeking) return
    clearTimeout(peekLeaveTimer)
    peekLeaveTimer = undefined
    const deadline = now + delayMs
    if (!reset && peekEnterTimer && deadline >= peekDeadline - 10) return
    clearTimeout(peekEnterTimer)
    peekDeadline = deadline
    peekEnterTimer = setTimeout(() => {
      peekEnterTimer = undefined
      peekDeadline = 0
      if (!mobile && collapsed && !task && !lightbox && !commandOpen && !menu) peeking = true
    }, Math.max(0, Math.round(delayMs)))
  }
  function holdPeek(e?: PointerEvent): void {
    if (e?.pointerType === 'touch') return
    clearTimeout(peekLeaveTimer)
    peekLeaveTimer = undefined
  }
  function schedulePeekClose(delayMs = 180): void {
    cancelPeekOpen()
    if (mobile || !collapsed || peekFocused) return
    clearTimeout(peekLeaveTimer)
    peekLeaveTimer = setTimeout(() => {
      peekLeaveTimer = undefined
      if (!peekFocused) peeking = false
    }, Math.max(0, Math.round(delayMs)))
  }
  function handlePeekLeave(e: PointerEvent): void {
    if (mobile || !collapsed || !peeking || peekFocused || e.pointerType === 'touch') return
    const rect = sidebarShellEl?.getBoundingClientRect()
    const decision = edgeIntent.onPeekMove({
      x: e.clientX,
      y: e.clientY,
      t: performance.now(),
      sidebarRight: rect?.right ?? 240,
      sidebarTop: rect?.top ?? (navHidden ? 14 : 56),
      sidebarBottom: rect?.bottom ?? innerHeight - 14,
      insideSidebar: false,
      buttons: e.buttons,
    })
    if (decision.kind === 'hold') holdPeek()
    else schedulePeekClose(decision.delayMs)
  }
  function pinSidebar(): void {
    clearPeekTimers()
    clearTimeout(pinTimer)
    edgeIntent.clearSuppression()
    edgeIntent.reset()
    peekFocused = false
    if (peeking) {
      pinning = true
      pinTimer = setTimeout(() => {
        pinTimer = undefined
        pinning = false
      }, 260)
    }
    peeking = false
    collapsed = false
    morphFromSidebar = false
    update({ sidebarCollapsed: false })
  }
  function collapseSidebar(): void {
    clearPeekTimers()
    clearTimeout(pinTimer)
    edgeIntent.reset()
    edgeIntent.suppressFor(280, performance.now())
    pinning = false
    peeking = false
    peekFocused = false
    morphFromSidebar = true
    collapsed = true
    update({ sidebarCollapsed: true })
  }
  function onPeekFocusChange(focused: boolean): void {
    peekFocused = focused
    if (!focused && collapsed && peeking) schedulePeekClose(180)
  }
  function currentWorkspaceSnapshot(updatedAt = Date.now()): SavedWorkspace {
    return { scope, filters: { ...filters }, query, details, updatedAt }
  }
  function flushPendingPersistence(): void {
    if (ready && viewport) {
      saveScrollTop(
        sessionStorage,
        workspaceContextKey(scope, filters, query, library.settings.view),
        viewport.scrollTop,
      )
    }
    if (pendingServerPayload) {
      const body = pendingServerPayload
      pendingServerPayload = null
      clearTimeout(syncDebounceTimer)
      syncDebounceTimer = undefined
      fetch('/api/library', {
        method: 'PUT',
        headers: { 'Content-Type': 'application/json' },
        body,
        keepalive: true,
      }).catch(() => {})
    }
  }
  function handleViewportScroll(e: Event): void {
    const el = e.currentTarget as HTMLDivElement
    const result = scrollNav.update({
      scrollTop: el.scrollTop,
      scrollHeight: el.scrollHeight,
      clientHeight: el.clientHeight,
      locked: navLocked,
      now: performance.now(),
    })
    scrolled = result.scrolled
    navHidden = result.hidden
    if (!ready) return
    const key = workspaceContextKey(scope, filters, query, library.settings.view)
    const top = el.scrollTop
    clearTimeout(scrollSaveTimer)
    scrollSaveTimer = setTimeout(() => {
      scrollSaveTimer = undefined
      saveScrollTop(sessionStorage, key, top)
    }, 120)
  }

  onMount(() => {
    const media = matchMedia('(max-width: 760px)')
    const narrowMedia = matchMedia('(max-width: 980px)')
    const resize = (): void => {
      mobile = media.matches
      narrow = narrowMedia.matches
      drawer = false
      clearPeekTimers()
      edgeIntent.reset()
      peeking = false
      peekFocused = false
      if (mobile) morphFromSidebar = false
    }
    const onDocMouseLeave = (e: MouseEvent): void => {
      navHovered = false
      const action = edgeIntent.onDocumentLeave({
        x: e.clientX,
        y: e.clientY,
        t: performance.now(),
        peeking: floatingPeek,
      })
      if (action === 'cancel-open') cancelPeekOpen()
      else if (action === 'schedule-close') schedulePeekClose(180)
      else holdPeek()
    }
    const onVisibilityChange = (): void => {
      if (document.visibilityState === 'hidden') flushPendingPersistence()
    }
    resize()
    media.addEventListener('change', resize)
    narrowMedia.addEventListener('change', resize)
    document.documentElement.addEventListener('mouseleave', onDocMouseLeave)
    window.addEventListener('pagehide', flushPendingPersistence)
    document.addEventListener('visibilitychange', onVisibilityChange)
    try {
      const initial = loadLibrary(localStorage, examples)
      const encoded = JSON.stringify(initial)
      if (localStorage.getItem(storageKey) !== encoded) localStorage.setItem(storageKey, encoded)
      library = initial
      collapsed = initial.settings.sidebarCollapsed
      const savedWs = loadWorkspaceState(localStorage, initial)
      if (savedWs) {
        hadLocalWorkspace = true
        localWorkspaceUpdatedAt = savedWs.updatedAt ?? 0
        scope = savedWs.scope
        filters = savedWs.filters
        query = savedWs.query
        details = savedWs.details
      }
      lastFilterSig = JSON.stringify([query, filters])
      lastSavedWorkspaceSig = JSON.stringify([scope, filters, query, details])
      ready = true
      const restoreKey = workspaceContextKey(scope, filters, query, initial.settings.view)
      const savedScroll = loadScrollTop(sessionStorage, restoreKey)
      if (savedScroll > 0) {
        tick().then(() => {
          requestAnimationFrame(() => {
            if (!viewport) return
            viewport.scrollTop = savedScroll
            scrollNav.reset(viewport.scrollTop)
            scrolled = viewport.scrollTop > 4
          })
        })
      }
      const params = new URLSearchParams(location.search)
      const igConnected = params.get('ig_connected')
      const igError = params.get('ig_error')
      if (igConnected || igError) {
        if (igConnected) notify(igConnected === '1' ? 'Connected Instagram account' : `Connected @${igConnected}`)
        else if (igError) notify(igError)
        params.delete('ig_connected')
        params.delete('ig_error')
        const nextUrl = location.pathname + (params.size ? `?${params.toString()}` : '') + location.hash
        history.replaceState(null, '', nextUrl)
      }
      if (initial.settings.serverSync) {
        hydrateFromServer().then(fillDiscordProfiles)
      } else {
        fillDiscordProfiles()
      }
    } catch {
      failure = 'Could not load this library. Check browser storage permissions and available space. Existing data was left untouched.'
    }
    return () => {
      flushDmPreviews()
      clearTimeout(timer)
      clearTimeout(syncDebounceTimer)
      clearTimeout(scrollSaveTimer)
      clearPeekTimers()
      clearTimeout(pinTimer)
      media.removeEventListener('change', resize)
      narrowMedia.removeEventListener('change', resize)
      document.documentElement.removeEventListener('mouseleave', onDocMouseLeave)
      window.removeEventListener('pagehide', flushPendingPersistence)
      document.removeEventListener('visibilitychange', onVisibilityChange)
    }
  })

  function sync(event: StorageEvent): void {
    if (event.key !== storageKey || !event.newValue) return
    try {
      library = loadLibrary(localStorage, examples)
      collapsed = library.settings.sidebarCollapsed
      selected = []
      if (!current) details = ''
      if (!expanded) lightbox = ''
      if (task) {
        task = null
        notify('Library updated in another tab')
      }
    } catch {
      notify('Could not read the other tab’s changes')
    }
  }

  function notify(text: string): void {
    clearTimeout(timer)
    toast = text
    timer = setTimeout(() => (toast = ''), 2600)
  }

  function persist(next: Library, options?: { updatedAt?: number; skipServerSync?: boolean }): boolean {
    const stamped: Library = {
      ...next,
      updatedAt: options?.updatedAt ?? Date.now(),
    }
    try {
      localStorage.setItem(storageKey, JSON.stringify(stamped))
      library = stamped
      if (!options?.skipServerSync && stamped.settings.serverSync) {
        scheduleServerSync(stamped)
      }
      return true
    } catch {
      window.alert('Could not save your changes. Check available browser storage and try again.')
      return false
    }
  }

  function scheduleServerSync(snapshot: Library, workspaceOverride?: SavedWorkspace): void {
    clearTimeout(syncDebounceTimer)
    const payload: Library = {
      ...snapshot,
      workspace: workspaceOverride ?? currentWorkspaceSnapshot(snapshot.updatedAt ?? Date.now()),
    }
    const encoded = JSON.stringify(payload)
    pendingServerPayload = encoded
    syncDebounceTimer = setTimeout(() => {
      syncDebounceTimer = undefined
      if (pendingServerPayload === encoded) pendingServerPayload = null
      fetch('/api/library', {
        method: 'PUT',
        headers: { 'Content-Type': 'application/json' },
        body: encoded,
      })
        .then((res) => {
          if (res.ok) serverSyncStatus = 'Synced'
        })
        .catch(() => {})
    }, 600)
  }

  function applyServerWorkspace(raw: unknown, lib: Library, fallbackTimestamp: number): void {
    const ws = resolveWorkspaceState(raw, lib)
    ws.updatedAt = ws.updatedAt ?? fallbackTimestamp
    lastFilterSig = JSON.stringify([ws.query, ws.filters])
    lastSavedWorkspaceSig = JSON.stringify([ws.scope, ws.filters, ws.query, ws.details])
    scope = ws.scope
    filters = ws.filters
    query = ws.query
    details = ws.details
    hadLocalWorkspace = true
    localWorkspaceUpdatedAt = ws.updatedAt
    saveWorkspaceState(localStorage, ws)
  }

  async function hydrateFromServer(): Promise<void> {
    try {
      const res = await fetch('/api/library')
      if (!res.ok) return
      const data = (await res.json()) as { library?: Library | null }
      const serverLib = data?.library
      if (!serverLib || !Array.isArray(serverLib.pins) || !Array.isArray(serverLib.collections)) return
      if (!library.settings.serverSync) return
      const localUpdated = Math.max(library.updatedAt ?? 0, localWorkspaceUpdatedAt)
      const serverUpdated = serverLib.updatedAt ?? 0
      const localHasOwn = library.pins.some((p) => !p.sample)
      const serverHasOwn = serverLib.pins.some((p) => !p.sample)
      if (serverUpdated > localUpdated && (serverHasOwn || !localHasOwn)) {
        const merged: Library = {
          ...serverLib,
          settings: normalizeSettings(
            serverLib.settings as (Partial<Settings> & { background?: unknown }) | undefined,
            serverLib.layout,
          ),
        }
        persist(merged, { updatedAt: serverUpdated, skipServerSync: true })
        collapsed = merged.settings.sidebarCollapsed
        if (!hadLocalWorkspace && serverLib.workspace) {
          applyServerWorkspace(serverLib.workspace, merged, serverUpdated)
        }
        serverSyncStatus = 'Synced from server'
      }
    } catch {
      /* Offline or server backup unavailable. */
    }
  }

  async function serverSyncNow(): Promise<void> {
    try {
      clearTimeout(syncDebounceTimer)
      syncDebounceTimer = undefined
      pendingServerPayload = null
      const payload: Library = {
        ...library,
        workspace: currentWorkspaceSnapshot(library.updatedAt ?? Date.now()),
      }
      const res = await fetch('/api/library', {
        method: 'PUT',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(payload),
      })
      if (!res.ok) {
        notify('Could not sync library to server')
        return
      }
      serverSyncStatus = 'Synced'
      notify('Library synced to server')
    } catch {
      notify('Could not reach the server backup endpoint')
    }
  }

  async function serverRestore(): Promise<void> {
    try {
      const res = await fetch('/api/library')
      if (!res.ok) {
        notify('Could not reach the server backup endpoint')
        return
      }
      const data = (await res.json()) as { library?: Library | null }
      const serverLib = data?.library
      if (!serverLib || !Array.isArray(serverLib.pins) || !Array.isArray(serverLib.collections)) {
        notify('No server backup found')
        return
      }
      const restored: Library = {
        ...serverLib,
        settings: normalizeSettings(
          serverLib.settings as (Partial<Settings> & { background?: unknown }) | undefined,
          serverLib.layout,
        ),
      }
      const restoredAt = serverLib.updatedAt || Date.now()
      if (persist(restored, { updatedAt: restoredAt, skipServerSync: true })) {
        collapsed = restored.settings.sidebarCollapsed
        if (serverLib.workspace) {
          applyServerWorkspace(serverLib.workspace, restored, restoredAt)
        }
        serverSyncStatus = 'Restored from server'
        notify('Library restored from server')
      }
    } catch {
      notify('Could not restore library from server')
    }
  }

  function change(ids: string[], patch: Partial<Pin>): void {
    const targets = new Set(ids)
    const next = library.pins.map((p) => (targets.has(p.id) ? { ...p, ...patch } : p))
    if (!persist({ ...library, pins: next })) return
    if (patch.deleted !== undefined || (scope === 'Favorites' && !patch.favorite && 'favorite' in patch)) {
      selected = selected.filter((id) => !targets.has(id))
      if (targets.has(details)) details = ''
    }
    if (patch.deleted !== undefined) notify(patch.deleted ? 'Moved to Trash' : 'Restored to library')
  }

  function markUnavailable(pin: Pin): void {
    if (pin.sample || pin.invalid || pending.includes(pin.id)) return
    if (typeof navigator !== 'undefined' && navigator.onLine === false) return
    const next = library.pins.map((p) => (p.id === pin.id ? { ...p, invalid: true } : p))
    if (!persist({ ...library, pins: next })) return
    if (!library.settings.expired) {
      selected = selected.filter((id) => id !== pin.id)
    }
  }

  function navigate(next: string): void {
    scope = next
    filters = {}
    query = menu = details = ''
    selected = []
    drawer = false
    scrolled = false
    navHidden = false
    scrollNav.reset(0)
    viewport?.scrollTo(0, 0)
  }
  function filterTag(tag: string): void {
    navigate('All pins')
    filters = { tag }
  }
  function inspect(pin: Pin): void {
    anchor = document.activeElement
    details = pin.id
    menu = ''
    selected = []
  }
  function closeDetails(): void {
    details = ''
    if (anchor instanceof HTMLElement && anchor.isConnected) anchor.focus({ preventScroll: true })
  }
  function select(pin: Pin, range = false): void {
    details = ''
    const start = pins.findIndex((p) => p.id === selected.at(-1))
    if (range && start >= 0) {
      const end = pins.indexOf(pin)
      const ids = pins.slice(Math.min(start, end), Math.max(start, end) + 1).map((p) => p.id)
      selected = [...new Set([...selected, ...ids])]
    } else {
      selected = selectedIds.has(pin.id) ? selected.filter((id) => id !== pin.id) : [...selected, pin.id]
    }
  }

  function modal(next: EditorTask): void {
    clearPeekTimers()
    peeking = false
    peekFocused = false
    menu = ''
    drawer = false
    task = next
  }
  const edit = (pin?: Pin): void => modal({ kind: 'pin', pin })
  const confirm = (title: string, body: string, label: string, action: () => boolean): void =>
    modal({ kind: 'confirm', title, body, label, action })
  const preview = (pin: Pin, origin?: RectSnapshot | null): void => {
    previewOrigin = origin ?? findPinRect(pin.id)
    lightbox = pin.id
  }
  const update = (patch: Partial<Settings>): boolean => persist({ ...library, settings: { ...library.settings, ...patch } })
  function syncSegPill(instant = false): void {
    if (!segGroup || !segPill) return
    const activeBtn = segGroup.querySelector<HTMLButtonElement>('[aria-checked="true"]')
    if (!activeBtn) return
    glideX(segPill, activeBtn.offsetLeft, activeBtn.offsetWidth, instant)
  }
  function cycleView(event: KeyboardEvent, index: number): void {
    let next = index
    if (event.key === 'ArrowRight') next = (index + 1) % viewModes.length
    else if (event.key === 'ArrowLeft') next = (index - 1 + viewModes.length) % viewModes.length
    else if (event.key === 'Home') next = 0
    else if (event.key === 'End') next = viewModes.length - 1
    else return
    event.preventDefault()
    const [mode] = viewModes[next]
    update({ view: mode })
    tick().then(() => {
      segGroup?.querySelectorAll<HTMLButtonElement>('[role="radio"]')[next]?.focus()
    })
  }
  const toggleMenu = (key: string): void => {
    menu = menu === key ? '' : key
  }
  const toggle = (): void => {
    if (mobile) drawer = !drawer
    else if (collapsed) pinSidebar()
    else collapseSidebar()
  }

  function remove(ids: string[]): void {
    if (scope !== 'Trash') {
      change(ids, { deleted: true })
      return
    }
    confirm(
      `Permanently delete ${ids.length === 1 ? 'this pin' : `${ids.length} pins`}?`,
      'This cannot be undone.',
      'Delete permanently',
      () => persist({ ...library, pins: library.pins.filter((p) => !ids.includes(p.id)) }),
    )
  }
  function done(message: string, pin?: Pin, changed?: boolean): void {
    const adding = task?.kind === 'pin' && !task.pin
    task = null
    selected = []
    if (adding && pin) navigate(inScope(pin, scope) ? scope : 'All pins')
    if (pin && changed) enrich(pin)
    notify(message)
  }
  async function cachePinThumbnail(pin: Pin): Promise<void> {
    if (
      !library.settings.cacheThumbnails ||
      pin.source === 'GitHub' ||
      !pin.image?.startsWith('https://') ||
      pin.cachedImage?.startsWith('/api/media/')
    ) {
      return
    }
    try {
      const res = await fetch('/api/media/cache', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ url: pin.image }),
      })
      if (!res.ok) return
      const data = (await res.json()) as { cachedImage?: string | null }
      if (!data?.cachedImage?.startsWith('/api/media/')) return
      const nextPins = library.pins.map((p) =>
        p.id === pin.id && p.image === pin.image ? { ...p, cachedImage: data.cachedImage || undefined } : p,
      )
      persist({ ...library, pins: nextPins })
    } catch {
      /* Thumbnail caching is best-effort. */
    }
  }

  async function fillDiscordProfiles(): Promise<void> {
    for (const pin of library.pins) {
      if (pin.deleted || pin.sample || pin.source !== 'Discord' || pin.meta?.discord) continue
      const link = parseLink(pin.url)
      if (link?.type !== 'Profile' || pending.includes(pin.id)) continue
      const current = library.pins.find((p) => p.id === pin.id)
      if (!current || current.deleted || current.url !== pin.url) continue
      if (current.type !== 'Profile') {
        const title = current.title === link.key.split(':').at(-1) ? link.title : current.title
        const updated = { ...current, ...link, title }
        if (!persist({ ...library, pins: library.pins.map((p) => p.id === pin.id ? updated : p) })) return
        await enrich(updated)
      } else {
        await enrich(current)
      }
    }
  }

  type PreviewResult = { pin: Pin; data: PreviewMetadata }
  const dmPreviews = new Map<string, PreviewResult>()
  const previewRequests = new Map<string, symbol>()
  let previewTimer: ReturnType<typeof setTimeout> | undefined

  function flushDmPreviews(): void {
    clearTimeout(previewTimer)
    previewTimer = undefined
    if (!dmPreviews.size) return
    applyPreviews(dmPreviews)
    dmPreviews.clear()
  }

  function applyPreviews(results: Map<string, PreviewResult>): void {
    pending = pending.filter((id) => !results.has(id))
    const refreshed: Pin[] = []
    const hidden = new Set<string>()
    const nextPins = library.pins.map((pin) => {
      const result = results.get(pin.id)
      if (!result || pin.url !== result.pin.url) return pin
      const updated = withPreview(pin, result.pin, result.data)
      if (!library.settings.expired && scope !== 'Trash' && isPinUnavailable(updated)) hidden.add(pin.id)
      refreshed.push(updated)
      return updated
    })
    if (!persist({ ...library, pins: nextPins })) return
    if (library.settings.cacheThumbnails) {
      for (const pin of refreshed) void cachePinThumbnail(pin)
    }
    if (hidden.size) {
      selected = selected.filter((id) => !hidden.has(id))
      if (hidden.has(details)) details = ''
      notify('Expired or invalid link hidden — toggle Expired links in menu to view')
    }
  }

  async function enrich(pin: Pin, fromDm = false): Promise<void> {
    // A manual refresh or URL edit supersedes both in-flight and queued results.
    dmPreviews.delete(pin.id)
    const request = Symbol()
    previewRequests.set(pin.id, request)
    if (!pending.includes(pin.id)) pending = [...pending, pin.id]
    let data: PreviewMetadata = {}
    try {
      const response = await fetch('/api/preview', {
        method: 'POST',
        headers: { 'Content-Type': 'text/plain' },
        body: pin.url,
        signal: AbortSignal.timeout(9000),
      })
      if (response.ok) data = (await response.json()) ?? {}
    } catch {
      /* Local link and fallback title are already saved. */
    }
    if (previewRequests.get(pin.id) !== request) return
    previewRequests.delete(pin.id)
    if (fromDm) {
      dmPreviews.set(pin.id, { pin, data })
      // Start once per burst so slow responses cannot delay earlier results.
      previewTimer ??= setTimeout(flushDmPreviews, 50)
    } else {
      applyPreviews(new Map([[pin.id, { pin, data }]]))
    }
  }

  function hasStructuredMeta(pin: Pin): boolean {
    if (pin.repository) return true
    if (!pin.meta) return false
    return Object.values(pin.meta).some((value) =>
      Array.isArray(value) ? value.length > 0 : value !== undefined && value !== '',
    )
  }

  function resolveCollectionId(hint?: string, fallbackId?: string): string[] {
    if (hint) {
      const lower = hint.toLowerCase()
      const matched = library.collections.find(
        (c) => c.id === hint || c.name.toLowerCase() === lower,
      )
      if (matched) return [matched.id]
    }
    if (fallbackId && library.collections.some((c) => c.id === fallbackId)) {
      return [fallbackId]
    }
    return []
  }

  async function importCaptured(items: CapturedItem[]): Promise<void> {
    if (!Array.isArray(items) || !items.length) return
    const ids = items.map((item) => item.id).filter(Boolean)
    const dmCollectionId = library.collections.some((c) => c.id === library.settings.dmCollection)
      ? library.settings.dmCollection
      : ''
    const dmDefaultTags = parseTags(library.settings.dmTag || '')
    const existingKeys = new Set(library.pins.filter((p) => !p.sample).map((p) => p.key))
    const added: Pin[] = []

    for (const item of items) {
      if (!item?.url || !item?.key || existingKeys.has(item.key)) continue
      existingKeys.add(item.key)
      const isDm = item.capturedFrom === 'instagram-dm'
      const collections = resolveCollectionId(item.collectionHint, isDm ? dmCollectionId : undefined)
      const mergedTags = [
        ...new Set([...(item.tags || []), ...(isDm ? dmDefaultTags : [])]),
      ]
      added.push({
        id: crypto.randomUUID(),
        url: item.url,
        source: item.source,
        type: item.type,
        title: item.title,
        key: item.key,
        ...(item.description && { description: item.description }),
        ...(item.image && { image: item.image }),
        ...(item.repository && { repository: item.repository }),
        ...(item.meta && { meta: item.meta }),
        ...(item.limited && { limited: true }),
        ...(item.sender && { sender: item.sender }),
        capturedFrom: item.capturedFrom || 'api',
        note: item.note || '',
        favorite: false,
        tags: mergedTags,
        collections,
        date: item.receivedAt || Date.now(),
        sample: false,
      })
    }

    if (added.length) {
      const addedKeys = new Set(added.map((p) => p.key))
      const others = library.pins.filter((p) => !p.sample || !addedKeys.has(p.key))
      if (persist({ ...library, pins: [...added, ...others] })) {
        const distinctSources = [...new Set(added.map((p) => p.capturedFrom).filter((s): s is CaptureSource => Boolean(s)))]
        const syncSources = new Set<CaptureSource>(['github-stars', 'reddit-saved', 'youtube-sync'])
        if (added.length === 1) {
          const src = added[0].capturedFrom || 'api'
          const label = captureSourceLabels[src]
          const verb = syncSources.has(src) ? 'Synced from' : 'Captured from'
          notify(`${verb} ${label}: ${added[0].title}`)
        } else if (distinctSources.length === 1) {
          const src = distinctSources[0]
          const label = captureSourceLabels[src]
          const verb = syncSources.has(src) ? 'Synced' : 'Captured'
          notify(`${verb} ${added.length} pins from ${label}`)
        } else {
          notify(`Captured ${added.length} pins`)
        }
        for (const pin of added) {
          if (!pin.image && pin.source !== 'GitHub' && !hasStructuredMeta(pin)) {
            enrich(pin, true)
          } else if (
            pin.image?.startsWith('https://') &&
            pin.source !== 'GitHub' &&
            library.settings.cacheThumbnails
          ) {
            cachePinThumbnail(pin)
          }
        }
      }
    }

    if (ids.length) {
      fetch('/api/capture/inbox', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ action: 'ack', ids }),
      }).catch(() => {})
    }
  }

  function importLibrary(incoming: { pins: Pin[]; collections?: Collection[] }): void {
    const nextCollections = [...library.collections]
    const colMap = new Map<string, string>()
    for (const col of incoming.collections || []) {
      if (!col?.name) continue
      const existing = nextCollections.find(
        (c) => c.id === col.id || c.name.toLowerCase() === col.name.toLowerCase(),
      )
      if (existing) {
        if (col.id) colMap.set(col.id, existing.id)
      } else {
        const created: Collection = {
          id: col.id || crypto.randomUUID(),
          name: col.name.trim(),
          ...(col.icon && { icon: col.icon }),
          ...(col.pinned && { pinned: true }),
        }
        nextCollections.push(created)
        colMap.set(created.id, created.id)
      }
    }

    const existingKeys = new Set(library.pins.filter((p) => !p.sample).map((p) => p.key))
    const imported: Pin[] = []
    for (const raw of incoming.pins || []) {
      if (!raw?.url) continue
      const parsed = parseLink(raw.url)
      if (!parsed) continue
      const key = raw.key || parsed.key
      if (existingKeys.has(key)) continue
      existingKeys.add(key)
      const mappedCols = Array.isArray(raw.collections)
        ? [...new Set(raw.collections.map((id) => colMap.get(id) || id).filter((id) => nextCollections.some((c) => c.id === id)))]
        : []
      imported.push({
        ...parsed,
        ...raw,
        id: crypto.randomUUID(),
        key,
        title: raw.title || parsed.title,
        note: typeof raw.note === 'string' ? raw.note : '',
        favorite: Boolean(raw.favorite),
        tags: Array.isArray(raw.tags) ? raw.tags.filter((t): t is string => typeof t === 'string') : [],
        collections: mappedCols,
        date: typeof raw.date === 'number' ? raw.date : Date.now(),
        sample: false,
      })
    }

    if (!imported.length) {
      notify('All pins in that file are already in your library')
      return
    }
    const importedKeys = new Set(imported.map((p) => p.key))
    const others = library.pins.filter((p) => !p.sample || !importedKeys.has(p.key))
    if (persist({ ...library, collections: nextCollections, pins: [...imported, ...others] })) {
      notify(`Imported ${imported.length} ${imported.length === 1 ? 'pin' : 'pins'}`)
    }
  }

  function importBookmarks(
    bookmarks: Array<ParsedLink & { collectionHint?: string; addedAt?: number }>,
  ): void {
    const nextCollections = [...library.collections]
    const existingKeys = new Set(library.pins.filter((p) => !p.sample).map((p) => p.key))
    const imported: Pin[] = []

    for (const item of bookmarks) {
      if (!item?.url || !item?.key || existingKeys.has(item.key)) continue
      existingKeys.add(item.key)
      const cols: string[] = []
      const hint = item.collectionHint?.trim()
      if (hint) {
        let matched = nextCollections.find((c) => c.name.toLowerCase() === hint.toLowerCase())
        if (!matched) {
          matched = { id: crypto.randomUUID(), name: hint }
          nextCollections.push(matched)
        }
        cols.push(matched.id)
      }
      imported.push({
        id: crypto.randomUUID(),
        url: item.url,
        source: item.source,
        type: item.type,
        title: item.title,
        key: item.key,
        ...(item.image && { image: item.image }),
        note: '',
        favorite: false,
        tags: [],
        collections: cols,
        date: item.addedAt || Date.now(),
        sample: false,
      })
    }

    if (!imported.length) {
      notify('All bookmarks in that file are already saved')
      return
    }
    const importedKeys = new Set(imported.map((p) => p.key))
    const others = library.pins.filter((p) => !p.sample || !importedKeys.has(p.key))
    if (persist({ ...library, collections: nextCollections, pins: [...imported, ...others] })) {
      notify(`Imported ${imported.length} ${imported.length === 1 ? 'bookmark' : 'bookmarks'}`)
      for (const pin of imported.filter((p) => !p.image && p.source !== 'GitHub').slice(0, 5)) {
        enrich(pin)
      }
    }
  }

  async function syncIntegrations(): Promise<void> {
    try {
      const [configRes, inboxRes] = await Promise.all([
        fetch('/api/integrations').catch(() => null),
        fetch('/api/capture/inbox').catch(() => null),
      ])
      if (configRes?.ok) {
        const cfg = (await configRes.json()) as IntegrationsPublicConfig
        if (cfg && typeof cfg === 'object' && cfg.instagram) {
          integrationsConfig = cfg
        }
      }
      if (inboxRes?.ok) {
        const data = (await inboxRes.json()) as { items?: CapturedItem[] }
        if (data?.items?.length) {
          const eligible = data.items.filter(
            (item) => item.capturedFrom !== 'instagram-dm' || library.settings.dmAutoCapture,
          )
          if (eligible.length) await importCaptured(eligible)
        }
      }
    } catch {
      /* Offline or integration endpoints unavailable. */
    }
  }
  $effect(() => {
    if (!ready) return
    syncIntegrations()
  })
  $effect(() => {
    if (!ready || typeof EventSource === 'undefined') return
    const stream = new EventSource('/api/capture/stream')
    const handle = (event: MessageEvent<string>): void => {
      try {
        const items = JSON.parse(event.data) as CapturedItem[]
        const eligible = items.filter(
          (item) => item.capturedFrom !== 'instagram-dm' || library.settings.dmAutoCapture,
        )
        if (eligible.length) importCaptured(eligible)
      } catch {
        /* Ignore malformed event payloads. */
      }
    }
    stream.addEventListener('sync', handle)
    stream.addEventListener('captured', handle)
    return () => {
      stream.removeEventListener('sync', handle)
      stream.removeEventListener('captured', handle)
      stream.close()
    }
  })
  function download(data: Library | Pin[]): void {
    const a = document.createElement('a')
    const payload = Array.isArray(data)
      ? {
          pins: data,
          collections: library.collections.filter((c) => data.some((p) => p.collections.includes(c.id))),
        }
      : data
    a.href = URL.createObjectURL(new Blob([JSON.stringify(payload, null, 2)], { type: 'application/json' }))
    a.download = `starlight-${Array.isArray(data) ? 'pins' : 'library'}.json`
    a.click()
    setTimeout(() => URL.revokeObjectURL(a.href), 1000)
  }
  function openCommand(): void {
    clearPeekTimers()
    peeking = false
    peekFocused = false
    menu = ''
    drawer = false
    if (selected.length) selected = []
    commandAnchor = document.activeElement
    commandOpen = true
  }
  function closeCommand(restoreFocus = false): void {
    commandOpen = false
    previewTheme = null
    if (restoreFocus) {
      tick().then(() => {
        if (commandAnchor instanceof HTMLElement && commandAnchor.isConnected) {
          commandAnchor.focus({ preventScroll: true })
        } else {
          dockTrigger?.focus({ preventScroll: true })
        }
      })
    }
  }
  function savePinFromCommand(input: {
    link: ParsedLink
    title?: string
    tags?: string[]
    collections?: string[]
    note?: string
  }): boolean {
    const duplicate = library.pins.find((p) => !p.sample && p.key === input.link.key)
    if (duplicate) return false
    const next: Pin = {
      ...input.link,
      id: crypto.randomUUID(),
      date: Date.now(),
      title: input.title || input.link.title,
      note: input.note || '',
      favorite: false,
      tags: input.tags || [],
      collections: input.collections || [],
      sample: false,
    }
    const others = library.pins.filter((p) => !p.sample || p.key !== next.key)
    if (!persist({ ...library, pins: [next, ...others] })) return false
    closeCommand(false)
    selected = []
    navigate(inScope(next, scope) ? scope : 'All pins')
    enrich(next)
    notify('Pin saved')
    return true
  }
  function previewFromCommand(pin: Pin, restoreFirst = false): void {
    if (restoreFirst) change([pin.id], { deleted: false })
    closeCommand(false)
    scrollPinIntoView(pin.id)
    preview(pin)
  }
  function applyFilterQuery(q: string): void {
    query = q
    closeCommand(false)
  }
  function keydown(event: KeyboardEvent): void {
    if (!ready || task || event.defaultPrevented) return
    const key = event.key
    if ((event.metaKey || event.ctrlKey) && key.toLowerCase() === 'k') {
      event.preventDefault()
      if (commandOpen) closeCommand(true)
      else openCommand()
      return
    }
    if (commandOpen) return
    if (lightbox) {
      if (key === ' ') {
        event.preventDefault()
        previewRef?.dismiss()
        return
      }
      if (key === 'ArrowLeft' && index > 0) {
        const p = pins[index - 1]
        scrollPinIntoView(p.id)
        preview(p)
      }
      if (key === 'ArrowRight' && index >= 0 && index < pins.length - 1) {
        const p = pins[index + 1]
        scrollPinIntoView(p.id)
        preview(p)
      }
      return
    }
    const target = event.target instanceof Element ? event.target : null
    if (!target?.closest('input, textarea, select, button, a') && key === ' ') {
      if (current) {
        event.preventDefault()
        preview(current)
        return
      }
      if (selection.length === 1) {
        event.preventDefault()
        preview(selection[0])
        return
      }
    }
    if ((event.metaKey || event.ctrlKey) && key === '\\') {
      event.preventDefault()
      toggle()
    } else if (key === 'Escape') {
      if (menu) menu = ''
      else if (drawer) drawer = false
      else if (peeking) {
        clearPeekTimers()
        edgeIntent.reset()
        edgeIntent.suppressUntilMoveAway()
        peeking = false
        peekFocused = false
        showSidebarBtn?.focus()
      }
      else if (details) closeDetails()
      else if (selected.length) selected = []
      else {
        query = ''
        filters = {}
      }
    } else if (!target?.closest('input, textarea, select')) {
      if ((event.metaKey || event.ctrlKey) && key.toLowerCase() === 'a') {
        event.preventDefault()
        details = ''
        selected = pins.map((p) => p.id)
      } else if (
        !event.metaKey &&
        !event.ctrlKey &&
        !event.altKey &&
        key.toLowerCase() === 'n' &&
        scope !== 'Trash'
      ) {
        event.preventDefault()
        edit()
      } else if (key === 'Delete' && selection.length) remove(selected)
    }
  }
  function paste(event: ClipboardEvent): void {
    const target = event.target instanceof Element ? event.target : null
    if (task || lightbox || commandOpen || target?.closest('input, textarea, select')) return
    const url = event.clipboardData?.getData('text/plain').trim()
    if (url && /^(https?:\/\/|www\.)/i.test(url)) modal({ kind: 'pin', url })
  }
  $effect(() => {
    const sig = JSON.stringify([query, filters])
    if (!ready) {
      lastFilterSig = sig
      return
    }
    if (sig === lastFilterSig) return
    lastFilterSig = sig
    selected = []
    details = ''
    scrolled = false
    navHidden = false
    scrollNav.reset(0)
    viewport?.scrollTo(0, 0)
  })
  $effect(() => {
    const sig = JSON.stringify([scope, filters, query, details])
    if (!ready || sig === lastSavedWorkspaceSig) return
    lastSavedWorkspaceSig = sig
    const now = Date.now()
    hadLocalWorkspace = true
    localWorkspaceUpdatedAt = now
    const ws: SavedWorkspace = { scope, filters: { ...filters }, query, details, updatedAt: now }
    saveWorkspaceState(localStorage, ws)
    if (library.settings.serverSync) {
      scheduleServerSync({ ...library, updatedAt: Math.max(library.updatedAt ?? 0, now) }, ws)
    }
  })
  $effect(() => {
    if (navLocked && navHidden) {
      scrollNav.reveal(viewport?.scrollTop)
      navHidden = false
    }
  })
  $effect(() => {
    if (typeof document !== 'undefined') document.documentElement.dataset.theme = activeTheme
  })
  $effect(() => {
    if (menu !== 'view' && !commandOpen) previewTheme = null
  })
  $effect(() => {
    library.settings.view
    segGroup
    segPill
    tick().then(() => {
      syncSegPill(!segMounted)
      segMounted = true
    })
  })
  $effect(() => {
    const el = segGroup
    if (!el || typeof ResizeObserver === 'undefined') return
    const ro = new ResizeObserver(() => syncSegPill(true))
    ro.observe(el)
    return () => ro.disconnect()
  })
</script>

<svelte:head><title>{heading} · Starlight</title></svelte:head>
<svelte:window onpagehide={flushDmPreviews} onkeydown={keydown} onpaste={paste} onstorage={sync} onresize={() => syncSegPill(true)}
  onblur={() => {
    cancelPeekOpen()
    edgeIntent.reset()
    if (floatingPeek && !peekFocused) peeking = false
  }}
  onpointermove={e => {
    if (e.pointerType === 'touch') return
    const now = performance.now()
    navHovered = Boolean(
      !navHidden &&
        headerEl &&
        e.target instanceof Element &&
        headerEl.contains(e.target) &&
        !e.target.closest('.popover'),
    )
    if (
      navHidden &&
      !floatingPeek &&
      !mobile &&
      e.buttons === 0 &&
      !scrollNav.isScrollingRecently(now) &&
      mainEl
    ) {
      const r = mainEl.getBoundingClientRect()
      if (e.clientX >= r.left && e.clientX <= r.right && e.clientY >= r.top && e.clientY <= r.top + 12) {
        scrollNav.reveal(viewport?.scrollTop)
        navHidden = false
      }
    }
    if (floatingPeek) {
      const rect = sidebarShellEl?.getBoundingClientRect()
      const insideSidebar = Boolean(
        sidebarShellEl && e.target instanceof Node && sidebarShellEl.contains(e.target),
      )
      const decision = edgeIntent.onPeekMove({
        x: e.clientX,
        y: e.clientY,
        t: now,
        sidebarRight: rect?.right ?? 240,
        sidebarTop: rect?.top ?? (navHidden ? 14 : 56),
        sidebarBottom: rect?.bottom ?? innerHeight - 14,
        insideSidebar,
        buttons: e.buttons,
      })
      if (decision.kind === 'hold') holdPeek()
      else schedulePeekClose(decision.delayMs)
    } else {
      const enabled = !mobile && collapsed && !task && !lightbox && !commandOpen && !menu
      const overTrigger = Boolean(e.target instanceof Element && e.target.closest('.sidebar-trigger'))
      const decision = edgeIntent.onMove({
        x: e.clientX,
        y: e.clientY,
        t: now,
        movementX: e.movementX,
        buttons: e.buttons,
        enabled,
        overTrigger,
        navVisible: !navHidden,
        scrolling: scrollNav.isScrollingRecently(now),
      })
      if (decision.kind === 'cancel') cancelPeekOpen()
      else if (decision.kind === 'schedule') schedulePeekOpen(decision.delayMs, now, false)
      else if (decision.kind === 'reset-schedule') schedulePeekOpen(decision.delayMs, now, true)
    }
  }}
  onpointerdown={e => { if (menu && !(e.target instanceof Element && e.target.closest('.tools'))) menu = '' }} />

{#if failure}
  <div class="empty" role="alert">{failure}</div>
{:else if ready}
  <div class={['app', { compact: !rail, inspecting: !!current }]}>
    {#if !mobile}<div class={['rail-spacer', { docked }]} aria-hidden="true"></div>{/if}
    {#if sidebarVisible}
      {#if mobile}<button class="shade" aria-label="Close sidebar" onclick={toggle} {@attach appear('shade')} out:exit|global={'shade'}></button>{/if}
      <Sidebar {library} {scope} overlay={mobile} floating={floatingPeek} flushTop={floatingPeek && navHidden}
        {pinning} bind:shellEl={sidebarShellEl} {navigate} {toggle}
        onPin={pinSidebar} onPeekEnter={holdPeek} onPeekLeave={handlePeekLeave} {onPeekFocusChange} {modal} />
    {/if}
    <main bind:this={mainEl} onpointerdown={e => {
      if (floatingPeek && !(e.target instanceof Element && e.target.closest('.sidebar-trigger'))) {
        clearPeekTimers()
        edgeIntent.reset()
        edgeIntent.suppressUntilMoveAway()
        peeking = false
        peekFocused = false
      }
    }}>
      <header bind:this={headerEl} class={['bar', { scrolled, hidden: navHidden }]}
        onfocusin={() => {
          navFocused = true
          if (navHidden) {
            scrollNav.reveal(viewport?.scrollTop)
            navHidden = false
          }
        }}
        onfocusout={e => {
          if (!e.currentTarget.contains(e.relatedTarget instanceof Node ? e.relatedTarget : null)) {
            navFocused = false
          }
        }}>
        {#if mobile || collapsed}
          <button
            class="icon sidebar-trigger"
            bind:this={showSidebarBtn}
            data-tip="Show sidebar"
            aria-label="Show sidebar"
            aria-expanded={mobile ? drawer : !collapsed || peeking}
            aria-controls="library-sidebar"
            onclick={toggle}
          >
            <SidebarIcon
              mode={mobile ? (drawer ? 'sidebar' : 'hamburger') : 'hamburger'}
              initial={!mobile && morphFromSidebar ? 'sidebar' : undefined}
              size={18}
            />
          </button>
        {/if}
        <h1>{heading}</h1>
        <span class="count" aria-live="polite">{pins.length}</span>
        {#if area}
          <button class="icon" data-tip="Edit collection" aria-label="Edit collection" onclick={() => modal({ kind:'collection', group:area })}><Pencil size={14} /></button>
        {/if}
        {#if !mobile}
          <div class="segmented" role="radiogroup" aria-label="View mode" bind:this={segGroup}>
            <span class="seg-pill" bind:this={segPill} aria-hidden="true"></span>
            {#each viewModes as [mode, Icon], i (mode)}
              <button type="button" role="radio" aria-checked={library.settings.view === mode}
                tabindex={library.settings.view === mode ? 0 : -1}
                onclick={() => update({ view: mode })}
                onkeydown={e => cycleView(e, i)}>
                <Icon size={14} /><span>{mode}</span>
              </button>
            {/each}
          </div>
        {/if}
        <div class="tools">
          <button class={['icon filter-btn', { 'active-filter': active.length > 0 }]} data-tip="Filter" aria-label="Filter pins"
            aria-expanded={menu === 'filter'} onclick={() => toggleMenu('filter')}>
            <SlidersHorizontal size={16} />
            {#if active.length > 0}<span class="filter-badge" aria-hidden="true">{active.length}</span>{/if}
          </button>
          <button class="icon" data-tip="View options" aria-label="View options" aria-expanded={menu === 'view'}
            onclick={() => toggleMenu('view')}><Ellipsis size={18} /></button>
          {#if scope === 'Trash'}
            <button class="icon delete-btn" data-tip="Empty trash" aria-label="Empty trash" disabled={!pins.length}
              onclick={() => remove(pins.map(p => p.id))}><Trash2 size={16} /></button>
          {/if}
          {#if menu}
            {#key menu}
              <Options {menu} settings={library.settings} {update} pins={library.pins} {scope} {expiredCount}
                previewTheme={(t) => (previewTheme = t)} bind:filters
                resetCanvas={() => change(library.pins.map(p => p.id), { position: undefined })} />
            {/key}
          {/if}
        </div>
      </header>
      <div class="viewport" bind:this={viewport} onscroll={handleViewportScroll}>
        {#if active.length}
          <div class="filters">
            {#each active as [key, value]}
              <button onclick={() => filters = { ...filters, [key]: '' }}>{key === 'tag' ? '#' : ''}{value}<X size={13} /></button>
            {/each}
          </div>
        {/if}
        {#if pins.length}
          <Gallery {pins} {scope} previewing={lightbox} settings={library.settings} current={details} {selectedIds} {pending} {select} {inspect} {preview} {change} unavailable={markUnavailable} />
        {:else}
          <div class="empty">
            {#if query || active.length}
              <SearchX size={32} /><h2>No matching pins</h2>
              <button class="secondary" onclick={() => navigate(scope)}>Clear search and filters</button>
            {:else if scope === 'Trash'}
              <Trash2 size={32} /><h2>Trash is empty</h2>
            {:else if hiddenInScope > 0}
              <Link2Off size={32} />
              <h2>{hiddenInScope === 1 ? '1 expired or invalid link hidden' : `${hiddenInScope} expired or invalid links hidden`}</h2>
              <button class="secondary" onclick={() => update({ expired: true })}>Show expired links</button>
            {:else}
              <Inbox size={32} /><h2>{scope === 'Favorites' ? 'No favorites yet' : 'No pins here yet'}</h2>
              {#if scope === 'Favorites'}<p>Star a pin to find it here.</p>
              {:else}<button class="secondary" onclick={() => edit()}><Plus size={15} />Add pin</button>{/if}
            {/if}
          </div>
        {/if}
      </div>
      <Dock
        {query}
        {commandOpen}
        bind:trigger={dockTrigger}
        {selection}
        {scope}
        {starred}
        pinsCount={pins.length}
        {openCommand}
        clearQuery={() => (query = '')}
        clearSelection={() => (selected = [])}
        selectAll={() => (selected = pins.map((p) => p.id))}
        restore={() => change(selected, { deleted: false })}
        addToCollections={() => modal({ kind: 'groups', ids: selected })}
        addTags={() => modal({ kind: 'tags', ids: selected })}
        toggleFavorites={() => change(selected, { favorite: !starred })}
        exportSelection={() => download(selection)}
        removeSelection={() => remove(selected)}
      />
    </main>
    {#if current}
      <button class="shade detail-shade" aria-label="Dismiss inspector" onclick={closeDetails} {@attach appear('shade')} out:exit|global={'shade'}></button>
      <Inspector pin={current} {library} overlay={narrow} previewing={lightbox} {inspect} close={closeDetails} {preview} {edit} {change} {remove}
        refresh={enrich}
        {modal} {download} {notify} {navigate} {filterTag} pending={pending.includes(details)} />
    {/if}
  </div>
  {#if expanded}
    <Preview bind:this={previewRef} pin={expanded} origin={previewOrigin} close={() => lightbox = ''}
      previous={index > 0 ? () => { const p = pins[index - 1]; scrollPinIntoView(p.id); preview(p) } : null}
      next={index >= 0 && index < pins.length - 1 ? () => { const p = pins[index + 1]; scrollPinIntoView(p.id); preview(p) } : null} />
  {/if}
  {#if commandOpen}
    <CommandCenter
      {library}
      {scope}
      {filters}
      activeQuery={query}
      {pending}
      initialQuery={query}
      close={closeCommand}
      previewPin={previewFromCommand}
      savePin={savePinFromCommand}
      {navigate}
      {applyFilterQuery}
      clearSearchAndFilters={() => navigate(scope)}
      {update}
      previewTheme={(t) => (previewTheme = t)}
      toggleSidebar={toggle}
      {modal}
    />
  {/if}
  {#if task?.kind === 'confirm'}
    <Dialog title={task.title} close={() => task = null}>
      <p>{task.body}</p>
      <div class="confirm">
        <button class="secondary" onclick={() => task = null}>Cancel</button>
        <button class="primary destructive" onclick={() => {
          const removingGroup = !!area
          if (task?.kind !== 'confirm' || !task.action()) return
          if (removingGroup && !area) navigate('All pins')
          task = null
          selected = []
          details = ''
        }}>{task.label}</button>
      </div>
    </Dialog>
  {:else if task}
    <Editor
      {task}
      {library}
      {scope}
      {persist}
      {done}
      {download}
      {confirm}
      {update}
      {integrationsConfig}
      {notify}
      refreshIntegrations={syncIntegrations}
      onCaptured={importCaptured}
      onImportBookmarks={importBookmarks}
      onImportLibrary={importLibrary}
      onServerSyncNow={serverSyncNow}
      onServerRestore={serverRestore}
      {serverSyncStatus}
      close={() => task = null}
    />
  {/if}
  {#if toast}<div class="toast" role="status"><span {@attach appear('toast')} out:exit|global={'toast'}>{toast}</span></div>{/if}
  <Tooltip />
{/if}
