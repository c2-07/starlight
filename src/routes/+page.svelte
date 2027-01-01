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
  import {
    defaults, findPins, inScope, isPinUnavailable, loadLibrary, parseTags, storageKey, withPreview,
  } from '../lib/library.ts'
  import type { CapturedItem, EditorTask, Filters, Library, ParsedLink, Pin, PreviewMetadata, Settings, ThemeId, ViewMode, WebhookConfig } from '../lib/types.ts'

  let library = $state.raw<Library>({ pins: [], collections: [], settings: defaults })
  let dmConfig = $state<WebhookConfig>({
    configured: false,
    oauthConfigured: false,
    hasVerifyToken: false,
    hasAppSecret: false,
    hasAccessToken: false,
    autoReply: false,
    account: { connected: false },
  })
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
  let viewport = $state<HTMLDivElement | undefined>()
  let toast = $state('')
  let scrolled = $state(false)
  let previewTheme = $state<ThemeId | null>(null)
  let previewOrigin = $state<RectSnapshot | null>(null)
  let segGroup = $state<HTMLDivElement | undefined>()
  let segPill = $state<HTMLSpanElement | undefined>()
  let segMounted = false
  let timer: ReturnType<typeof setTimeout> | undefined
  let peekEnterTimer: ReturnType<typeof setTimeout> | undefined
  let peekLeaveTimer: ReturnType<typeof setTimeout> | undefined
  let pinTimer: ReturnType<typeof setTimeout> | undefined
  let suppressTimer: ReturnType<typeof setTimeout> | undefined
  let suppressPeek = false
  let anchor: Element | null = null
  let activeTheme = $derived<ThemeId>(previewTheme ?? library.settings.theme)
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
  }
  function openPeek(e?: PointerEvent): void {
    if (mobile || !collapsed || suppressPeek || e?.pointerType === 'touch') return
    clearTimeout(peekLeaveTimer)
    peekLeaveTimer = undefined
    if (peeking) return
    clearTimeout(peekEnterTimer)
    peekEnterTimer = setTimeout(() => {
      peekEnterTimer = undefined
      if (!mobile && collapsed && !suppressPeek) peeking = true
    }, 45)
  }
  function holdPeek(e?: PointerEvent): void {
    if (e?.pointerType === 'touch') return
    clearTimeout(peekLeaveTimer)
    peekLeaveTimer = undefined
  }
  function scheduleClosePeek(e?: PointerEvent): void {
    if (mobile || !collapsed || e?.pointerType === 'touch') return
    clearTimeout(peekEnterTimer)
    peekEnterTimer = undefined
    if (peekFocused) return
    clearTimeout(peekLeaveTimer)
    peekLeaveTimer = setTimeout(() => {
      peekLeaveTimer = undefined
      if (!peekFocused) peeking = false
    }, 140)
  }
  function pinSidebar(): void {
    clearPeekTimers()
    clearTimeout(pinTimer)
    clearTimeout(suppressTimer)
    suppressPeek = false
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
  }
  function collapseSidebar(): void {
    clearPeekTimers()
    clearTimeout(pinTimer)
    clearTimeout(suppressTimer)
    pinning = false
    peeking = false
    peekFocused = false
    morphFromSidebar = true
    collapsed = true
    suppressPeek = true
    suppressTimer = setTimeout(() => {
      suppressTimer = undefined
      suppressPeek = false
    }, 280)
  }
  function onPeekFocusChange(focused: boolean): void {
    peekFocused = focused
    if (!focused && collapsed && peeking) scheduleClosePeek()
  }

  onMount(() => {
    const media = matchMedia('(max-width: 760px)')
    const narrowMedia = matchMedia('(max-width: 980px)')
    const resize = (): void => {
      mobile = media.matches
      narrow = narrowMedia.matches
      drawer = false
      clearPeekTimers()
      peeking = false
      peekFocused = false
      if (mobile) morphFromSidebar = false
    }
    resize()
    media.addEventListener('change', resize)
    narrowMedia.addEventListener('change', resize)
    try {
      const initial = loadLibrary(localStorage, examples)
      const encoded = JSON.stringify(initial)
      if (localStorage.getItem(storageKey) !== encoded) localStorage.setItem(storageKey, encoded)
      library = initial
      ready = true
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
    } catch {
      failure = 'Could not load this library. Check browser storage permissions and available space. Existing data was left untouched.'
    }
    return () => {
      flushDmPreviews()
      clearTimeout(timer)
      clearPeekTimers()
      clearTimeout(pinTimer)
      clearTimeout(suppressTimer)
      media.removeEventListener('change', resize)
      narrowMedia.removeEventListener('change', resize)
    }
  })

  function sync(event: StorageEvent): void {
    if (event.key !== storageKey || !event.newValue) return
    try {
      library = loadLibrary(localStorage, examples)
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

  function persist(next: Library): boolean {
    try {
      localStorage.setItem(storageKey, JSON.stringify(next))
      library = next
      return true
    } catch {
      window.alert('Could not save your changes. Check available browser storage and try again.')
      return false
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
    const hidden = new Set<string>()
    const nextPins = library.pins.map((pin) => {
      const result = results.get(pin.id)
      if (!result || pin.url !== result.pin.url) return pin
      const updated = withPreview(pin, result.pin, result.data)
      if (!library.settings.expired && scope !== 'Trash' && isPinUnavailable(updated)) hidden.add(pin.id)
      return updated
    })
    if (!persist({ ...library, pins: nextPins })) return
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
  async function importCaptured(items: CapturedItem[]): Promise<void> {
    if (!Array.isArray(items) || !items.length) return
    const ids = items.map((item) => item.id).filter(Boolean)
    const collectionId = library.collections.some((c) => c.id === library.settings.dmCollection)
      ? library.settings.dmCollection
      : ''
    const defaultTags = parseTags(library.settings.dmTag || '')
    const existingKeys = new Set(library.pins.filter((p) => !p.sample).map((p) => p.key))
    const added: Pin[] = []

    for (const item of items) {
      if (!item?.url || !item?.key || existingKeys.has(item.key)) continue
      existingKeys.add(item.key)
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
        ...(item.limited && { limited: true }),
        ...(item.sender && { sender: item.sender }),
        capturedFrom: 'instagram-dm',
        note: item.note || '',
        favorite: false,
        tags: defaultTags,
        collections: collectionId ? [collectionId] : [],
        date: item.receivedAt || Date.now(),
        sample: false,
      })
    }

    if (added.length) {
      const addedKeys = new Set(added.map((p) => p.key))
      const others = library.pins.filter((p) => !p.sample || !addedKeys.has(p.key))
      if (persist({ ...library, pins: [...added, ...others] })) {
        notify(
          added.length === 1
            ? `Captured from DM: ${added[0].title}`
            : `Captured ${added.length} pins from Instagram DMs`,
        )
        for (const pin of added) {
          if (!pin.image && pin.source !== 'GitHub') enrich(pin, true)
        }
      }
    }

    if (ids.length) {
      fetch('/api/instagram/inbox', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ action: 'ack', ids }),
      }).catch(() => {})
    }
  }
  async function syncInstagramInbox(): Promise<void> {
    try {
      const response = await fetch('/api/instagram/inbox')
      if (!response.ok) return
      const data = (await response.json()) as { items?: CapturedItem[]; config?: WebhookConfig }
      if (data?.config) dmConfig = data.config
      if (library.settings.dmAutoCapture && data?.items?.length) {
        await importCaptured(data.items)
      }
    } catch {
      /* Offline or inbox endpoint unavailable. */
    }
  }
  $effect(() => {
    if (!ready) return
    syncInstagramInbox()
  })
  $effect(() => {
    if (!ready || !library.settings.dmAutoCapture || typeof EventSource === 'undefined') return
    const stream = new EventSource('/api/instagram/stream')
    const handle = (event: MessageEvent<string>): void => {
      try {
        const items = JSON.parse(event.data) as CapturedItem[]
        importCaptured(items)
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
        suppressPeek = true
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
    query
    filters
    selected = []
    details = ''
    viewport?.scrollTo(0, 0)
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
  onpointermove={e => {
    if (e.pointerType === 'touch') return
    if (suppressPeek && e.clientX > 56) suppressPeek = false
    if (
      !mobile &&
      collapsed &&
      !peeking &&
      !suppressPeek &&
      !task &&
      !lightbox &&
      !commandOpen &&
      !menu &&
      e.clientX <= 20 &&
      !(e.target instanceof Element && e.target.closest('.sidebar-trigger'))
    ) {
      openPeek(e)
    }
  }}
  onpointerdown={e => { if (menu && !(e.target instanceof Element && e.target.closest('.tools'))) menu = '' }} />

{#if failure}
  <div class="empty" role="alert">{failure}</div>
{:else if ready}
  <div class={['app', { compact: !rail, inspecting: !!current }]}>
    {#if !mobile}<div class={['rail-spacer', { docked }]} aria-hidden="true"></div>{/if}
    {#if !mobile && collapsed && !peeking && !task && !lightbox && !commandOpen && !menu}
      <div
        class="edge-trigger"
        aria-hidden="true"
        onpointerenter={openPeek}
        onpointermove={openPeek}
        onpointerleave={scheduleClosePeek}
      ></div>
    {/if}
    {#if sidebarVisible}
      {#if mobile}<button class="shade" aria-label="Close sidebar" onclick={toggle} {@attach appear('shade')} out:exit|global={'shade'}></button>{/if}
      <Sidebar {library} {scope} overlay={mobile} floating={floatingPeek} {pinning} {navigate} {toggle}
        onPin={pinSidebar} onPeekEnter={holdPeek} onPeekLeave={scheduleClosePeek} {onPeekFocusChange} {modal} />
    {/if}
    <main onpointerdown={e => {
      if (floatingPeek && !(e.target instanceof Element && e.target.closest('.sidebar-trigger'))) {
        clearPeekTimers()
        peeking = false
        peekFocused = false
      }
    }}>
      <header class={['bar', { scrolled }]}>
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
      {#if active.length}
        <div class="filters">
          {#each active as [key, value]}
            <button onclick={() => filters = { ...filters, [key]: '' }}>{key === 'tag' ? '#' : ''}{value}<X size={13} /></button>
          {/each}
        </div>
      {/if}
      <div class="viewport" bind:this={viewport} onscroll={e => (scrolled = e.currentTarget.scrollTop > 4)}>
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
    <Editor {task} {library} {scope} {persist} {done} {download} {confirm} {update} {dmConfig} {notify} refreshConfig={syncInstagramInbox} close={() => task = null} />
  {/if}
  {#if toast}<div class="toast" role="status"><span {@attach appear('toast')} out:exit|global={'toast'}>{toast}</span></div>{/if}
  <Tooltip />
{/if}
