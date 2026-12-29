<script>
  import { onMount, tick } from 'svelte'
  import {
    Ellipsis, Plus, SlidersHorizontal, PanelLeft, Search, X, Trash2, Undo2, Star, Tags, FolderPlus,
    Download, CheckCheck, Inbox, SearchX, Pencil, Menu,
  } from '../lib/icons.js'
  import '@fontsource-variable/instrument-sans'
  import './app.css'
  import Sidebar from '../lib/Sidebar.svelte'
  import Gallery from '../lib/Gallery.svelte'
  import GithubThumbnails from '../lib/GithubThumbnails.svelte'
  import { setGithubStyle } from '../lib/github.js'
  import Options from '../lib/Options.svelte'
  import Inspector from '../lib/Inspector.svelte'
  import Preview from '../lib/Preview.svelte'
  import Dialog from '../lib/Dialog.svelte'
  import Editor from '../lib/Editor.svelte'
  import { appear } from '../lib/motion.js'
  import { examples } from '../lib/examples.js'
  import { defaults, findPins, inScope, loadLibrary, storageKey, withPreview } from '../lib/library.js'

  let library = $state.raw({ pins: [], collections: [], settings: defaults })
  let ready = $state(false)
  let failure = $state('')
  let scope = $state('All pins')
  let query = $state('')
  let filters = $state({})
  let menu = $state('')
  let thumbnailFor = $state('')
  let task = $state.raw(null)
  let selected = $state([])
  let details = $state('')
  let lightbox = $state('')
  let pending = $state([])
  let collapsed = $state(false)
  let mobile = $state(false)
  let drawer = $state(false)
  let searching = $state(false)
  let search = $state()
  let compactSearch = $state()
  let viewport = $state()
  let toast = $state('')
  let timer
  let anchor
  let area = $derived(library.collections.find(group => group.id === scope))
  let heading = $derived(area?.name || scope)
  let active = $derived(Object.entries(filters).filter(([, value]) => value))
  let pins = $derived(findPins(library, scope, filters, query))
  let current = $derived(library.pins.find(p => p.id === details))
  let expanded = $derived(library.pins.find(p => p.id === lightbox))
  let index = $derived(pins.findIndex(p => p.id === lightbox))
  let selection = $derived(pins.filter(p => selected.includes(p.id)))
  let starred = $derived(selection.every(p => p.favorite))
  let rail = $derived(mobile ? drawer : !collapsed)
  let githubPins = $derived(pins.filter(p => p.source === 'GitHub' && !p.deleted))
  let thumbnailPin = $derived.by(() => {
    if (!thumbnailFor) return
    if (thumbnailFor === 'all') return githubPins.find(p => p.type === 'Repository') || githubPins[0]
    if (current?.id === thumbnailFor && current.source === 'GitHub' && !current.deleted) return current
    return githubPins.find(p => p.id === thumbnailFor)
  })
  let pickerOpen = $derived(!!thumbnailPin && !drawer && !selection.length && !task)
  let activeStyle = $derived.by(() => {
    const style = thumbnailPin?.githubStyle || 'Overview'
    if (thumbnailFor === 'all' && githubPins.some(p => (p.githubStyle || 'Overview') !== style)) return ''
    return style
  })

  onMount(() => {
    const media = matchMedia('(max-width: 760px)')
    const resize = () => { mobile = media.matches; drawer = false }
    resize()
    media.addEventListener('change', resize)
    try {
      const initial = loadLibrary(localStorage, examples)
      if (!initial.githubPickerSeen && initial.pins.some(p => p.source === 'GitHub' && !p.deleted)) {
        thumbnailFor = 'all'
        initial.githubPickerSeen = true
      }
      const encoded = JSON.stringify(initial)
      if (localStorage.getItem(storageKey) !== encoded) localStorage.setItem(storageKey, encoded)
      library = initial
      ready = true
    } catch {
      failure = 'Could not load this library. Check browser storage permissions and available space. Existing data was left untouched.'
    }
    return () => { clearTimeout(timer); media.removeEventListener('change', resize) }
  })

  function sync(event) {
    if (event.key !== storageKey || !event.newValue) return
    try {
      library = loadLibrary(localStorage, examples)
      selected = []
      if (!current) details = ''
      if (!expanded) lightbox = ''
      if (task) { task = null; notify('Library updated in another tab') }
    } catch { notify('Could not read the other tab’s changes') }
  }

  function notify(text) {
    clearTimeout(timer)
    toast = text
    timer = setTimeout(() => toast = '', 2600)
  }

  function persist(next) {
    try {
      localStorage.setItem(storageKey, JSON.stringify(next))
      library = next
      return true
    } catch {
      window.alert('Could not save your changes. Check available browser storage and try again.')
      return false
    }
  }

  function change(ids, patch) {
    const targets = new Set(ids)
    const next = library.pins.map(p => targets.has(p.id) ? { ...p, ...patch } : p)
    if (!persist({ ...library, pins: next })) return
    if (patch.deleted !== undefined || (scope === 'Favorites' && !patch.favorite && 'favorite' in patch)) {
      selected = selected.filter(id => !targets.has(id))
      if (targets.has(thumbnailFor)) thumbnailFor = ''
      if (targets.has(details)) details = ''
    }
    if (patch.deleted !== undefined) notify(patch.deleted ? 'Moved to Trash' : 'Restored to library')
  }

  function chooseThumbnail(style, all) {
    const next = setGithubStyle(library, style, all ? undefined : thumbnailPin.id)
    if (persist(next) && all && thumbnailFor !== 'all') notify('Applied to all GitHub pins')
  }

  function showThumbnails(id) {
    menu = ''
    selected = []
    thumbnailFor = id
  }

  function navigate(next) {
    scope = next
    filters = {}
    query = menu = details = ''
    selected = []
    thumbnailFor = next === 'GitHub' ? 'all' : ''
    drawer = searching = false
    viewport?.scrollTo(0, 0)
  }
  function filterTag(tag) {
    navigate('All pins')
    filters = { tag }
  }
  function inspect(pin) {
    anchor = document.activeElement
    details = pin.id
    thumbnailFor = pin.source === 'GitHub' && !pin.deleted ? pin.id : ''
    menu = ''
    selected = []
  }
  function closeDetails() {
    details = ''
    thumbnailFor = ''
    if (anchor?.isConnected) anchor.focus({ preventScroll: true })
  }
  function select(pin, range = false) {
    details = ''
    thumbnailFor = ''
    const start = pins.findIndex(p => p.id === selected.at(-1))
    if (range && start >= 0) {
      const end = pins.indexOf(pin)
      const ids = pins.slice(Math.min(start, end), Math.max(start, end) + 1).map(p => p.id)
      selected = [...new Set([...selected, ...ids])]
    } else {
      selected = selected.includes(pin.id) ? selected.filter(id => id !== pin.id) : [...selected, pin.id]
    }
  }

  function modal(next) {
    menu = ''
    drawer = false
    task = next
  }
  const edit = pin => modal({ kind: 'pin', pin })
  const confirm = (title, body, label, action) => modal({ kind: 'confirm', title, body, label, action })
  const preview = pin => { lightbox = pin.id }
  const update = patch => persist({ ...library, settings: { ...library.settings, ...patch } })
  const toggleMenu = key => menu = menu === key ? '' : key
  const toggle = () => { if (mobile) drawer = !drawer; else collapsed = !collapsed }

  function remove(ids) {
    if (scope !== 'Trash') { change(ids, { deleted: true }); return }
    confirm(`Permanently delete ${ids.length === 1 ? 'this pin' : `${ids.length} pins`}?`,
      'This cannot be undone.', 'Delete permanently', () =>
        persist({ ...library, pins: library.pins.filter(p => !ids.includes(p.id)) }))
  }
  function done(message, pin, changed) {
    const adding = task.kind === 'pin' && !task.pin
    task = null
    selected = []
    if (adding) navigate(inScope(pin, scope) ? scope : 'All pins')
    if (pin && changed) {
      thumbnailFor = pin.source === 'GitHub' ? pin.id : ''
      enrich(pin)
    }
    notify(message)
  }
  async function enrich(pin) {
    pending = [...pending, pin.id]
    let data = {}
    try {
      const response = await fetch('/api/preview', {
        method: 'POST', headers: { 'Content-Type': 'text/plain' }, body: pin.url, signal: AbortSignal.timeout(9000),
      })
      if (response.ok) data = await response.json()
    } catch { /* Local link and fallback title are already saved. */ }
    pending = pending.filter(id => id !== pin.id)
    persist({ ...library, pins: library.pins.map(p => withPreview(p, pin, data)) })
  }
  function download(data) {
    const a = document.createElement('a')
    const json = Array.isArray(data) ? {
      pins: data, collections: library.collections.filter(c => data.some(p => p.collections.includes(c.id))),
    } : data
    a.href = URL.createObjectURL(new Blob([JSON.stringify(json, null, 2)], { type: 'application/json' }))
    a.download = `starlight-${Array.isArray(data) ? 'pins' : 'library'}.json`
    a.click()
    setTimeout(() => URL.revokeObjectURL(a.href), 1000)
  }
  async function focusSearch() {
    menu = ''
    drawer = false
    if (collapsed || mobile) searching = true
    await tick()
    const input = (mobile || collapsed) ? compactSearch : search
    input?.focus()
    input?.select()
  }
  function keydown(event) {
    if (!ready || task) return
    const key = event.key
    if (lightbox) {
      if (key === 'ArrowLeft' && index > 0) preview(pins[index - 1])
      if (key === 'ArrowRight' && index >= 0 && index < pins.length - 1) preview(pins[index + 1])
      return
    }
    if ((event.metaKey || event.ctrlKey) && key.toLowerCase() === 'k') {
      event.preventDefault()
      focusSearch()
    } else if (key === 'Escape') {
      if (menu) menu = ''
      else if (drawer) drawer = false
      else if (pickerOpen) thumbnailFor = ''
      else if (details) closeDetails()
      else if (selected.length) selected = []
      else { query = ''; searching = false; filters = {} }
    } else if (!event.target.closest('input, textarea, select')) {
      if ((event.metaKey || event.ctrlKey) && key.toLowerCase() === 'a') {
        event.preventDefault()
        details = ''
        selected = pins.map(p => p.id)
      } else if (key === 'Delete' && selection.length) remove(selected)
    }
  }
  function paste(event) {
    if (task || lightbox || event.target.closest('input, textarea, select')) return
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
</script>

<svelte:head><title>{heading} · Starlight</title></svelte:head>
<svelte:window onkeydown={keydown} onpaste={paste} onstorage={sync}
  onpointerdown={e => { if (menu && !e.target.closest('.tools')) menu = '' }} />

{#if failure}
  <div class="empty" role="alert">{failure}</div>
{:else if ready}
  <div class={['app', { compact: !rail, inspecting: !!current, picking: pickerOpen }]}>
    {#if rail}
      {#if mobile}<button class="shade" aria-label="Close sidebar" onclick={toggle}></button>{/if}
      <Sidebar {library} {scope} {navigate} {toggle} {modal} bind:query bind:search />
    {/if}
    <main style:background={['Cards', 'Canvas'].includes(library.settings.view) && pins.length ? library.settings.background : 'white'}>
      <header class="bar">
        {#if !rail}
          <button class="icon" aria-label="Show sidebar" onclick={toggle}>
            {#if mobile}<Menu size={19} />{:else}<PanelLeft size={17} />{/if}
          </button>
        {/if}
        {#if (mobile || collapsed) && (searching || query)}
          <input class="compact-search" bind:this={compactSearch} bind:value={query} placeholder="Search" aria-label="Search current view" />
          <button class="icon" aria-label="Close search" onclick={() => { searching = false; query = '' }}><X size={16} /></button>
        {:else}
          <h1>{heading}</h1>
          <span class="count" aria-live="polite">{pins.length}</span>
          {#if area}
            <button class="icon" aria-label="Edit collection" onclick={() => modal({ kind:'collection', group:area })}><Pencil size={14} /></button>
          {/if}
        {/if}
        <div class="tools">
          {#if (mobile || collapsed) && !(searching || query)}
            <button class="icon" aria-label="Search" onclick={focusSearch}><Search size={17} /></button>
          {/if}
          <button class="icon" title="Filter pins" aria-label="Filter pins" aria-expanded={menu === 'filter'}
            onclick={() => toggleMenu('filter')}><SlidersHorizontal size={16} /></button>
          <button class="icon" title="View options" aria-label="View options" aria-expanded={menu === 'view'}
            onclick={() => toggleMenu('view')}><Ellipsis size={18} /></button>
          {#if scope === 'Trash'}
            <button class="icon" title="Empty trash" aria-label="Empty trash" disabled={!pins.length}
              onclick={() => remove(pins.map(p => p.id))}><Trash2 size={16} /></button>
          {:else}
            <button class="icon create" aria-label="Add pin" title="Add pin" onclick={() => edit()}><Plus size={19} /></button>
          {/if}
          {#if menu}
            {#key menu}
              <Options {menu} settings={library.settings} {update} pins={library.pins} {scope} bind:filters
                thumbnails={githubPins.length ? () => showThumbnails(current?.source === 'GitHub' ? details : 'all') : null}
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
      <div class="viewport" bind:this={viewport}>
        {#if pins.length}
          <Gallery {pins} settings={library.settings} current={details} {selected} {pending} {select} {inspect} {preview} {change} />
        {:else}
          <div class="empty">
            {#if query || active.length}
              <SearchX size={32} /><h2>No matching pins</h2>
              <button class="secondary" onclick={() => navigate(scope)}>Clear search and filters</button>
            {:else if scope === 'Trash'}
              <Trash2 size={32} /><h2>Trash is empty</h2>
            {:else}
              <Inbox size={32} /><h2>{scope === 'Favorites' ? 'No favorites yet' : 'No pins here yet'}</h2>
              {#if scope === 'Favorites'}<p>Star a pin to find it here.</p>
              {:else}<button class="secondary" onclick={() => edit()}><Plus size={15} />Add pin</button>{/if}
            {/if}
          </div>
        {/if}
      </div>
      {#if pickerOpen}
        <GithubThumbnails pin={thumbnailPin} all={thumbnailFor === 'all'} active={activeStyle}
          choose={chooseThumbnail} close={() => thumbnailFor = ''} />
      {:else if selection.length}
        <div class="float">
          <div class="selection" {@attach appear('toolbar')}>
            <button class="icon" title="Clear selection" aria-label="Clear selection" onclick={() => selected = []}><X size={16} /></button>
            <span>{selection.length} selected</span>
            <button class="icon all" title="Select all" aria-label="Select all" onclick={() => selected = pins.map(p => p.id)}><CheckCheck size={17} /></button>
            {#if scope === 'Trash'}
              <button class="secondary" onclick={() => change(selected, { deleted:false })}><Undo2 size={16} />Restore</button>
            {:else}
              <button class="secondary" title="Add to collections" aria-label="Add to collections" onclick={() => modal({ kind: 'groups', ids: selected })}>
                <FolderPlus size={17} /><b>Add to collection</b>
              </button>
              <button class="icon" title="Add tags" aria-label="Add tags" onclick={() => modal({ kind:'tags', ids:selected })}><Tags size={16} /></button>
              <button class="icon" title="Toggle favorites" aria-label="Toggle favorites" onclick={() => change(selected, { favorite:!starred })}>
                <Star size={17} fill={starred ? 'currentColor' : 'none'} />
              </button>
            {/if}
            <button class="icon" aria-label="Export selection" title="Export as JSON" onclick={() => download(selection)}><Download size={16} /></button>
            <button class="icon" title={scope === 'Trash' ? 'Delete forever' : 'Move to trash'} aria-label="Delete selected pins" onclick={() => remove(selected)}><Trash2 size={16} /></button>
          </div>
        </div>
      {/if}
    </main>
    {#if current}
      <button class="shade detail-shade" aria-label="Dismiss inspector" onclick={closeDetails}></button>
      <Inspector pin={current} {library} {inspect} close={closeDetails} {preview} {edit} {change} {remove}
        thumbnails={() => showThumbnails(current.id)}
        {modal} {download} {notify} {navigate} {filterTag} pending={pending.includes(details)} />
    {/if}
  </div>
  {#if expanded}
    <Preview pin={expanded} close={() => lightbox = ''}
      previous={index > 0 ? () => preview(pins[index - 1]) : null}
      next={index >= 0 && index < pins.length - 1 ? () => preview(pins[index + 1]) : null} />
  {/if}
  {#if task?.kind === 'confirm'}
    <Dialog title={task.title} close={() => task = null}>
      <p>{task.body}</p>
      <div class="confirm">
        <button class="secondary" onclick={() => task = null}>Cancel</button>
        <button class="primary destructive" onclick={() => {
          const removingGroup = !!area
          if (!task.action()) return
          if (removingGroup && !area) navigate('All pins')
          task = null
          selected = []
          details = ''
        }}>{task.label}</button>
      </div>
    </Dialog>
  {:else if task}
    <Editor {task} {library} {scope} {persist} {done} {download} {confirm} close={() => task = null} />
  {/if}
  {#if toast}<div class="toast" role="status"><span {@attach appear('toolbar')}>{toast}</span></div>{/if}
{/if}
