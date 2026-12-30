<script lang="ts">
  import type { Component } from 'svelte'
  import { tick, untrack } from 'svelte'
  import {
    Search, Plus, X, ChevronLeft, Layers2, Inbox, Star, Trash2, Folder,
    GalleryVerticalEnd, Rows2, List, LayoutDashboard, Settings2, PanelLeft,
    RotateCcw, WandSparkles, Camera, Palette, House, CodeXml, BookOpen,
    BriefcaseBusiness, Trophy, Smartphone, Link2, Check,
  } from './icons.ts'
  import Source from './Source.svelte'
  import { buildCommandItems, commandPlaceholders, PLACEHOLDER_INTERVAL_MS, scopeLabel } from './command.ts'
  import type { CommandItem } from './command.ts'
  import { thumbnailImage } from './github.ts'
  import { parseLink, parseTags, sources } from './library.ts'
  import { appear, commandIn, commandOut, exit } from './motion.ts'
  import type {
    EditorTask,
    Filters,
    Library,
    ParsedLink,
    Pin,
    Settings,
    ThemeId,
    ViewMode,
  } from './types.ts'

  type IconComponent = Component<{ size?: number }>

  let {
    library,
    scope,
    filters,
    activeQuery,
    pending,
    initialQuery = '',
    close,
    previewPin,
    savePin,
    navigate,
    applyFilterQuery,
    clearSearchAndFilters,
    update,
    previewTheme,
    toggleSidebar,
    modal,
  }: {
    library: Library
    scope: string
    filters: Filters
    activeQuery: string
    pending: string[]
    initialQuery?: string
    close: (restoreFocus?: boolean) => void
    previewPin: (pin: Pin, restoreFirst?: boolean) => void
    savePin: (input: {
      link: ParsedLink
      title?: string
      tags?: string[]
      collections?: string[]
      note?: string
    }) => boolean
    navigate: (next: string) => void
    applyFilterQuery: (q: string) => void
    clearSearchAndFilters: () => void
    update: (patch: Partial<Settings>) => boolean
    previewTheme: (theme: ThemeId | null) => void
    toggleSidebar: () => void
    modal: (next: EditorTask) => void
  } = $props()

  const scopeIcons: Record<string, IconComponent> = {
    all: Layers2,
    inbox: Inbox,
    favorites: Star,
    trash: Trash2,
    design: WandSparkles,
    photo: Camera,
    art: Palette,
    home: House,
    code: CodeXml,
    reading: BookOpen,
    work: BriefcaseBusiness,
    football: Trophy,
    tech: Smartphone,
    folder: Folder,
  }

  const viewIcons: Record<ViewMode, IconComponent> = {
    Cards: GalleryVerticalEnd,
    List: Rows2,
    Timeline: List,
    Canvas: LayoutDashboard,
  }

  let submode = $state<'search' | 'add'>('search')
  let draft = $state(untrack(() => initialQuery || ''))
  let activeIndex = $state(0)
  let inputEl = $state<HTMLInputElement | undefined>()
  let addInputEl = $state<HTMLInputElement | undefined>()
  let listEl = $state<HTMLDivElement | undefined>()
  let failedThumbs = $state<Record<string, boolean>>({})
  let keyboardNav = false
  let hintIndex = $state(0)
  let composing = $state(false)

  $effect(() => {
    if (submode !== 'search' || draft) return
    const id = setInterval(() => {
      hintIndex = (hintIndex + 1) % commandPlaceholders.length
    }, PLACEHOLDER_INTERVAL_MS)
    return () => clearInterval(id)
  })

  let addUrl = $state('')
  let addTitle = $state('')
  let addTags = $state('')
  let addCollections = $state<string[]>(
    untrack(() => (library.collections.some((c) => c.id === scope) ? [scope] : [])),
  )
  let addError = $state('')

  let items = $derived(
    buildCommandItems({
      input: draft,
      library,
      scope,
      filters,
      activeQuery,
      pending,
    }),
  )

  let grouped = $derived.by(() => {
    const sections: Array<{ label: string; entries: Array<{ item: CommandItem; index: number }> }> = []
    for (let i = 0; i < items.length; i++) {
      const item = items[i]
      let group = sections.find((s) => s.label === item.section)
      if (!group) {
        group = { label: item.section, entries: [] }
        sections.push(group)
      }
      group.entries.push({ item, index: i })
    }
    return sections
  })

  let addLink = $derived(parseLink(addUrl))
  let addDuplicate = $derived(
    addLink && library.pins.find((p) => p.key === addLink.key && !p.sample),
  )

  function enterAddMode(url = ''): void {
    previewTheme(null)
    submode = 'add'
    addUrl = url
    addTitle = ''
    addTags = ''
    addCollections = library.collections.some((c) => c.id === scope) ? [scope] : []
    addError = ''
    tick().then(() => {
      addInputEl?.focus()
      if (url) addInputEl?.select()
    })
  }

  function exitAddMode(): void {
    submode = 'search'
    addError = ''
    tick().then(() => inputEl?.focus())
  }

  function toggleCollection(id: string): void {
    addCollections = addCollections.includes(id)
      ? addCollections.filter((c) => c !== id)
      : [...addCollections, id]
  }

  function submitAdd(e: SubmitEvent): void {
    e.preventDefault()
    addError = ''
    if (!addLink) {
      addError = 'Enter a YouTube, Instagram, GitHub, Notion, or Medium link.'
      return
    }
    if (addDuplicate) {
      addError = addDuplicate.deleted
        ? 'This link is in Trash. Restore it below.'
        : `Already saved as “${addDuplicate.title}”.`
      return
    }
    const ok = savePin({
      link: addLink,
      title: addTitle.trim() || undefined,
      tags: parseTags(addTags),
      collections: addCollections,
    })
    if (!ok) {
      addError = 'Could not save this pin. Check available browser storage.'
    }
  }

  function scrollActiveIntoView(index: number): void {
    tick().then(() => {
      const node = listEl?.querySelector<HTMLElement>(`#cmd-opt-${index}`)
      node?.scrollIntoView({ block: 'nearest' })
    })
  }

  function runItem(item: CommandItem): void {
    switch (item.kind) {
      case 'save-url':
        savePin({
          link: item.parsed,
          collections: item.collectionId ? [item.collectionId] : [],
        })
        return
      case 'save-url-details':
        enterAddMode(item.url)
        return
      case 'pin':
        previewPin(item.pin, item.restoreFirst)
        return
      case 'switch-scope':
        navigate(item.scope)
        close(false)
        return
      case 'switch-view':
        update({ view: item.view })
        close(false)
        return
      case 'switch-theme':
        previewTheme(null)
        update({ theme: item.theme })
        close(false)
        return
      case 'action':
        if (item.action === 'add-pin') {
          enterAddMode('')
        } else if (item.action === 'new-collection') {
          close(false)
          modal({ kind: 'collection' })
        } else if (item.action === 'toggle-sidebar') {
          close(false)
          toggleSidebar()
        } else if (item.action === 'settings') {
          close(false)
          modal({ kind: 'settings' })
        } else if (item.action === 'clear-filters') {
          clearSearchAndFilters()
          close(false)
        } else if (item.action === 'filter-view') {
          applyFilterQuery(item.queryText ?? draft.trim())
        }
        return
    }
  }

  function handleSearchKeydown(e: KeyboardEvent): void {
    if (e.key === 'Escape') {
      e.preventDefault()
      e.stopPropagation()
      close(true)
      return
    }
    if (
      e.key === 'ArrowDown' ||
      (e.ctrlKey && !e.metaKey && !e.altKey && !e.shiftKey && e.key.toLowerCase() === 'n')
    ) {
      e.preventDefault()
      if (!items.length) return
      keyboardNav = true
      activeIndex = (activeIndex + 1) % items.length
      scrollActiveIntoView(activeIndex)
      return
    }
    if (
      e.key === 'ArrowUp' ||
      (e.ctrlKey && !e.metaKey && !e.altKey && !e.shiftKey && e.key.toLowerCase() === 'p')
    ) {
      e.preventDefault()
      if (!items.length) return
      keyboardNav = true
      activeIndex = (activeIndex - 1 + items.length) % items.length
      scrollActiveIntoView(activeIndex)
      return
    }
    if (e.key === 'Enter' && e.shiftKey) {
      const q = draft.trim()
      if (q && !parseLink(q)) {
        e.preventDefault()
        applyFilterQuery(q)
      }
      return
    }
    if (e.key === 'Enter') {
      e.preventDefault()
      const current = items[activeIndex]
      if (current) runItem(current)
    }
  }

  function handleAddKeydown(e: KeyboardEvent): void {
    if (e.key === 'Escape') {
      e.preventDefault()
      e.stopPropagation()
      close(true)
    } else if (e.key === 'Backspace' && e.currentTarget === addInputEl && !addUrl) {
      e.preventDefault()
      exitAddMode()
    }
  }

  function rightHint(item: CommandItem): string {
    if (item.kind === 'save-url') return 'Save ↵'
    if (item.kind === 'save-url-details') return 'Details ↵'
    if (item.kind === 'pin') return item.restoreFirst ? 'Restore ↵' : 'Preview ↵'
    if (item.kind === 'switch-scope' || item.kind === 'switch-view' || item.kind === 'switch-theme') {
      return item.active ? 'Current' : 'Switch ↵'
    }
    return item.shortcut || ''
  }

  function addLinkHost(url: string): string {
    try {
      return new URL(url).hostname.replace(/^www\./, '')
    } catch {
      return ''
    }
  }

  $effect(() => {
    tick().then(() => {
      inputEl?.focus()
      if (draft) inputEl?.select()
    })
  })

  $effect(() => {
    draft
    activeIndex = 0
  })

  $effect(() => {
    if (activeIndex >= items.length) {
      activeIndex = Math.max(0, items.length - 1)
    }
  })

  $effect(() => {
    if (submode === 'search') {
      const current = items[activeIndex]
      if (current?.kind === 'switch-theme') {
        previewTheme(current.theme)
        return
      }
    }
    previewTheme(null)
  })

  $effect(() => () => previewTheme(null))
</script>

<div
  class="cmd-backdrop"
  aria-hidden="true"
  {@attach appear('shade')}
  out:exit|global={'shade'}
  onclick={() => close(false)}
></div>

<div class="cmd-layer">
  <div
    class="cmd-sheet"
    role="dialog"
    aria-modal="true"
    aria-label="Command center"
    in:commandIn|global
    out:commandOut|global
  >
    {#if submode === 'add'}
      <!-- svelte-ignore a11y_no_noninteractive_element_interactions -->
      <form class="cmd-add" onsubmit={submitAdd} oninput={() => (addError = '')} onkeydown={handleAddKeydown}>
        <div class="cmd-head">
          <button
            type="button"
            class="cmd-back"
            aria-label="Back to search"
            onclick={exitAddMode}
          >
            <ChevronLeft size={16} />
            <span>Add pin</span>
          </button>
          <input
            bind:this={addInputEl}
            bind:value={addUrl}
            aria-label="Pin link"
            placeholder="Paste a YouTube, Instagram, GitHub, Notion, or Medium link…"
            inputmode="url"
            maxlength="4096"
            autocomplete="off"
          />
          <button type="button" class="cmd-esc" aria-label="Close command center" onclick={() => close(true)}>
            <X size={15} />
          </button>
        </div>

        <div class="cmd-add-body">
          {#if addDuplicate}
            <div class="cmd-status">
              <span class="cmd-status-icon"><Source source={addDuplicate.source} size={18} /></span>
              <div class="cmd-status-text">
                <strong>{addDuplicate.title}</strong>
                <span>{addDuplicate.deleted ? 'This link is currently in Trash.' : 'Already saved in your library.'}</span>
              </div>
              <button
                type="button"
                class="secondary"
                onclick={() => previewPin(addDuplicate, Boolean(addDuplicate.deleted))}
              >
                {addDuplicate.deleted ? 'Restore & preview' : 'Open preview'}
              </button>
            </div>
          {:else if addLink}
            <div class="cmd-detected">
              <Source source={addLink.source} size={16} />
              <strong>{addLink.source} {addLink.type}</strong>
              <span>{addLinkHost(addLink.url)}</span>
            </div>
            <label class="cmd-field">
              <span>Title</span>
              <input
                aria-label="Title"
                placeholder={addLink.title}
                bind:value={addTitle}
                maxlength="250"
              />
            </label>
            <label class="cmd-field">
              <span>Tags</span>
              <input
                aria-label="Tags"
                placeholder="Separate tags with commas"
                bind:value={addTags}
                maxlength="500"
              />
            </label>
            {#if library.collections.length}
              <div class="cmd-field">
                <span>Collections</span>
                <div class="cmd-chips">
                  {#each library.collections as c (c.id)}
                    <button
                      type="button"
                      class={['cmd-chip', { active: addCollections.includes(c.id) }]}
                      aria-pressed={addCollections.includes(c.id)}
                      onclick={() => toggleCollection(c.id)}
                    >
                      {#if addCollections.includes(c.id)}<Check size={12} />{/if}
                      {c.name}
                    </button>
                  {/each}
                </div>
              </div>
            {/if}
          {:else}
            <div class="cmd-sources-wrap">
              <p class="cmd-hint">Paste any link from a supported source to save it to {scopeLabel(library, scope)}.</p>
              <div class="cmd-sources">
                {#each sources as s (s)}
                  <span><Source source={s} size={14} />{s}</span>
                {/each}
              </div>
            </div>
          {/if}
          {#if addError}
            <p class="cmd-error" role="alert">{addError}</p>
          {/if}
        </div>

        <div class="cmd-foot">
          <button type="button" class="secondary" onclick={exitAddMode}>Back</button>
          <button type="submit" class="primary" disabled={Boolean(addDuplicate)}>Save pin</button>
        </div>
      </form>
    {:else}
      <div class="cmd-head">
        <Search size={16} />
        <div class="cmd-input-wrap">
          <input
            bind:this={inputEl}
            bind:value={draft}
            role="combobox"
            aria-label="Command center search"
            aria-expanded="true"
            aria-controls="command-listbox"
            aria-autocomplete="list"
            aria-activedescendant={items[activeIndex] ? `cmd-opt-${activeIndex}` : undefined}
            placeholder={commandPlaceholders[hintIndex]}
            autocomplete="off"
            spellcheck="false"
            oncompositionstart={() => (composing = true)}
            oncompositionend={() => (composing = false)}
            onkeydown={handleSearchKeydown}
          />
          {#if !draft && !composing}
            {#key hintIndex}
              <span class="cmd-placeholder" aria-hidden="true">{commandPlaceholders[hintIndex]}</span>
            {/key}
          {/if}
        </div>
        {#if draft}
          <button
            type="button"
            class="cmd-clear"
            aria-label="Clear input"
            onclick={() => {
              draft = ''
              inputEl?.focus()
            }}
          >
            <X size={13} />
          </button>
        {/if}
        <button type="button" class="cmd-esc" aria-label="Close command center" onclick={() => close(true)}>
          <kbd>Esc</kbd>
        </button>
      </div>

      <div
        id="command-listbox"
        role="listbox"
        tabindex="-1"
        aria-label="Command center results"
        class="cmd-list"
        bind:this={listEl}
        onpointermove={() => (keyboardNav = false)}
      >
        {#if grouped.length}
          {#each grouped as group (group.label)}
            <div class="cmd-section" role="presentation">{group.label}</div>
            {#each group.entries as { item, index } (item.id)}
              <button
                type="button"
                role="option"
                id={`cmd-opt-${index}`}
                class={['cmd-option', { active: activeIndex === index }]}
                aria-selected={activeIndex === index}
                onpointerenter={() => {
                  if (!keyboardNav) activeIndex = index
                }}
                onclick={() => runItem(item)}
              >
                <span class="cmd-icon">
                  {#if item.kind === 'save-url'}
                    <Source source={item.parsed.source} size={17} />
                  {:else if item.kind === 'save-url-details'}
                    {#if item.source}<Source source={item.source} size={17} />{:else}<Link2 size={16} />{/if}
                  {:else if item.kind === 'pin'}
                    {const thumb = $derived(thumbnailImage(item.pin))}
                    {#if thumb && !failedThumbs[item.pin.id]}
                      <img
                        src={thumb}
                        alt=""
                        loading="lazy"
                        referrerpolicy="no-referrer"
                        onerror={() => (failedThumbs[item.pin.id] = true)}
                      />
                    {:else}
                      <Source source={item.pin.source} size={16} />
                    {/if}
                  {:else if item.kind === 'switch-scope'}
                    {#if item.source}
                      <Source source={item.source} size={16} />
                    {:else}
                      {const Icon = $derived(scopeIcons[item.iconKey || 'folder'] || Folder)}
                      <Icon size={16} />
                    {/if}
                  {:else if item.kind === 'switch-view'}
                    {const Icon = $derived(viewIcons[item.view])}
                    <Icon size={16} />
                  {:else if item.kind === 'switch-theme'}
                    <span
                      class="cmd-swatch"
                      style:background={item.swatchCanvas}
                      style:border-color={item.swatchAccent}
                    ></span>
                  {:else if item.action === 'add-pin'}
                    <Plus size={16} />
                  {:else if item.action === 'new-collection'}
                    <Folder size={16} />
                  {:else if item.action === 'toggle-sidebar'}
                    <PanelLeft size={16} />
                  {:else if item.action === 'settings'}
                    <Settings2 size={16} />
                  {:else if item.action === 'clear-filters'}
                    <RotateCcw size={15} />
                  {:else}
                    <Search size={15} />
                  {/if}
                </span>

                <span class="cmd-text">
                  <strong>{item.title}</strong>
                  <small>{item.subtitle}</small>
                </span>

                <span class="cmd-meta">
                  {#if item.kind === 'switch-scope' && typeof item.count === 'number' && !item.active}
                    <span class="cmd-count">{item.count}</span>
                  {/if}
                  {#if rightHint(item)}
                    <kbd class={['cmd-hint-key', { current: (item.kind === 'switch-scope' || item.kind === 'switch-view' || item.kind === 'switch-theme') && item.active }]}>
                      {rightHint(item)}
                    </kbd>
                  {/if}
                </span>
              </button>
            {/each}
          {/each}
        {:else}
          <div class="cmd-empty">
            <p>No matches for “{draft.trim()}”</p>
            <button type="button" class="secondary" onclick={() => enterAddMode('')}>
              <Plus size={14} />Add a new pin
            </button>
          </div>
        {/if}
      </div>

      <div class="cmd-bar" aria-hidden="true">
        <span><kbd>↑↓</kbd><kbd>^N</kbd><kbd>^P</kbd> Navigate</span>
        <span><kbd>↵</kbd> Select</span>
        {#if draft.trim() && !parseLink(draft.trim())}
          <span><kbd>⇧↵</kbd> Filter view</span>
        {/if}
        <span><kbd>Esc</kbd> Close</span>
      </div>
    {/if}
  </div>
</div>

<style>
  .cmd-backdrop {
    position: fixed;
    inset: 0;
    z-index: 8;
    background: var(--backdrop);
    backdrop-filter: blur(4px);
  }
  .cmd-layer {
    position: fixed;
    inset: 0;
    z-index: 9;
    display: flex;
    align-items: flex-start;
    justify-content: center;
    padding: clamp(56px, 14dvh, 136px) 14px 20px;
    pointer-events: none;
  }
  .cmd-sheet {
    pointer-events: auto;
    display: flex;
    flex-direction: column;
    width: min(560px, 100%);
    max-height: min(520px, calc(100dvh - 110px));
    border-radius: 18px;
    background: var(--dialog);
    border: 1px solid var(--dialog-border);
    box-shadow: 0 28px 72px rgb(0 0 0 / 0.34), 0 8px 24px rgb(0 0 0 / 0.16), inset 0 0 0 1px var(--popover-border);
    backdrop-filter: blur(28px) saturate(1.35);
    color: var(--ink);
    overflow: hidden;
    transform-origin: top center;
    will-change: transform, opacity;
  }
  .cmd-head {
    display: flex;
    align-items: center;
    gap: 10px;
    min-height: 54px;
    padding: 0 12px 0 16px;
    border-bottom: 1px solid var(--line);
    color: var(--muted);
    flex: none;
  }
  .cmd-head input {
    flex: 1;
    width: 0;
    min-width: 0;
    height: 44px;
    padding: 0;
    border: 0;
    outline: 0;
    background: transparent;
    color: var(--ink);
    font-size: var(--text-lg);
    font-weight: var(--weight-regular);
  }
  .cmd-head input::placeholder {
    color: var(--muted);
  }
  .cmd-input-wrap {
    position: relative;
    flex: 1;
    min-width: 0;
    display: flex;
    align-items: center;
  }
  .cmd-input-wrap input {
    width: 100%;
    position: relative;
    z-index: 1;
  }
  .cmd-input-wrap input::placeholder {
    color: transparent;
  }
  .cmd-placeholder {
    position: absolute;
    inset-inline: 0;
    top: 50%;
    transform: translateY(-50%);
    color: var(--muted);
    font-size: var(--text-lg);
    font-weight: var(--weight-regular);
    white-space: nowrap;
    overflow: hidden;
    text-overflow: ellipsis;
    pointer-events: none;
    user-select: none;
    animation: cmd-hint-in .28s cubic-bezier(.22, 1, .36, 1) both;
  }
  @keyframes cmd-hint-in {
    from { opacity: 0; transform: translateY(calc(-50% + 5px)); }
    to { opacity: 1; transform: translateY(-50%); }
  }
  .cmd-clear {
    display: grid;
    place-items: center;
    width: 24px;
    height: 24px;
    border-radius: 50%;
    background: var(--panel);
    color: var(--muted);
    flex: none;
    transition: background-color .14s, color .14s;
  }
  .cmd-clear:hover {
    background: var(--panel-hover);
    color: var(--ink);
  }
  .cmd-esc {
    display: inline-flex;
    align-items: center;
    justify-content: center;
    border-radius: 7px;
    color: var(--muted);
    flex: none;
  }
  .cmd-back {
    display: inline-flex;
    align-items: center;
    gap: 3px;
    height: 30px;
    padding: 0 9px 0 5px;
    border-radius: 8px;
    background: var(--panel);
    color: var(--ink);
    font-size: var(--text-sm);
    font-weight: var(--weight-semibold);
    flex: none;
    transition: background-color .14s;
  }
  .cmd-back:hover {
    background: var(--panel-hover);
  }
  .cmd-list {
    flex: 1;
    min-height: 0;
    overflow-y: auto;
    padding: 6px;
    scrollbar-width: thin;
    scrollbar-color: var(--scrollbar) transparent;
  }
  .cmd-section {
    padding: 10px 10px 4px;
    font-size: var(--text-xs);
    font-weight: var(--weight-semibold);
    letter-spacing: var(--track-caps);
    text-transform: uppercase;
    color: var(--muted);
  }
  .cmd-section:first-child {
    padding-top: 6px;
  }
  .cmd-option {
    width: 100%;
    display: flex;
    align-items: center;
    gap: 11px;
    padding: 8px 10px;
    border-radius: 10px;
    text-align: left;
    color: var(--ink);
    transition: background-color .1s ease;
  }
  .cmd-option.active {
    background: var(--panel-hover);
  }
  .cmd-icon {
    display: grid;
    place-items: center;
    width: 32px;
    height: 32px;
    border-radius: 8px;
    background: var(--panel);
    color: var(--ink-soft);
    overflow: hidden;
    flex: none;
    box-shadow: inset 0 0 0 1px var(--line);
  }
  .cmd-option.active .cmd-icon {
    background: var(--elevated);
    color: var(--ink);
  }
  .cmd-icon img {
    width: 100%;
    height: 100%;
    object-fit: cover;
    display: block;
  }
  .cmd-swatch {
    width: 16px;
    height: 16px;
    border-radius: 50%;
    border: 2.5px solid;
  }
  .cmd-text {
    display: flex;
    flex-direction: column;
    gap: 1px;
    min-width: 0;
    flex: 1;
  }
  .cmd-text strong {
    font-size: var(--text-base);
    font-weight: var(--weight-semibold);
    white-space: nowrap;
    overflow: hidden;
    text-overflow: ellipsis;
  }
  .cmd-text small {
    font-size: var(--text-xs);
    color: var(--muted);
    white-space: nowrap;
    overflow: hidden;
    text-overflow: ellipsis;
  }
  .cmd-meta {
    display: flex;
    align-items: center;
    gap: 6px;
    flex: none;
  }
  .cmd-count {
    font-size: var(--text-xs);
    color: var(--muted);
    font-variant-numeric: tabular-nums;
  }
  kbd {
    font-family: var(--font-mono);
    font-size: var(--text-xs);
    font-weight: var(--weight-medium);
    color: var(--muted);
    padding: 2px 6px;
    border-radius: 5px;
    background: var(--panel-subtle);
    box-shadow: inset 0 0 0 1px var(--line);
    line-height: 1.3;
    white-space: nowrap;
  }
  .cmd-hint-key.current {
    background: var(--accent-soft);
    color: var(--accent-soft-ink);
    box-shadow: none;
  }
  .cmd-empty {
    display: flex;
    flex-direction: column;
    align-items: center;
    justify-content: center;
    gap: 10px;
    padding: 36px 20px;
    color: var(--muted);
    text-align: center;
  }
  .cmd-empty p {
    margin: 0;
    font-size: var(--text-base);
  }
  .cmd-bar {
    display: flex;
    align-items: center;
    gap: 14px;
    padding: 8px 14px;
    border-top: 1px solid var(--line);
    background: var(--panel-subtle);
    color: var(--muted);
    font-size: var(--text-xs);
    flex: none;
  }
  .cmd-bar span {
    display: inline-flex;
    align-items: center;
    gap: 5px;
  }
  .cmd-add {
    display: flex;
    flex-direction: column;
    min-height: 0;
  }
  .cmd-add-body {
    display: flex;
    flex-direction: column;
    gap: 12px;
    padding: 14px 16px;
    overflow-y: auto;
  }
  .cmd-detected {
    display: inline-flex;
    align-items: center;
    gap: 7px;
    width: fit-content;
    padding: 5px 10px;
    border-radius: 8px;
    background: var(--accent-soft);
    color: var(--accent-soft-ink);
    font-size: var(--text-sm);
  }
  .cmd-detected strong {
    font-weight: var(--weight-semibold);
  }
  .cmd-detected span {
    opacity: 0.8;
    font-family: var(--font-mono);
    font-size: var(--text-xs);
  }
  .cmd-field {
    display: flex;
    flex-direction: column;
    gap: 5px;
  }
  .cmd-field > span {
    font-size: var(--text-xs);
    font-weight: var(--weight-semibold);
    color: var(--muted);
    text-transform: uppercase;
    letter-spacing: var(--track-caps);
  }
  .cmd-field input {
    width: 100%;
    padding: 9px 11px;
    border-radius: 9px;
    border: 1px solid var(--line);
    background: var(--panel);
    color: var(--ink);
    font-size: var(--text-base);
  }
  .cmd-field input:focus {
    outline: 2px solid var(--accent-ring);
    outline-offset: 0;
    border-color: var(--accent);
    background: var(--elevated);
  }
  .cmd-chips {
    display: flex;
    flex-wrap: wrap;
    gap: 6px;
  }
  .cmd-chip {
    display: inline-flex;
    align-items: center;
    gap: 4px;
    padding: 5px 9px;
    border-radius: 7px;
    background: var(--panel);
    color: var(--ink-soft);
    font-size: var(--text-sm);
    font-weight: var(--weight-medium);
  }
  .cmd-chip:hover {
    background: var(--panel-hover);
    color: var(--ink);
  }
  .cmd-chip.active {
    background: var(--accent-soft);
    color: var(--accent-soft-ink);
  }
  .cmd-status {
    display: flex;
    align-items: center;
    gap: 11px;
    padding: 12px;
    border-radius: 11px;
    background: var(--panel-subtle);
    border: 1px solid var(--line);
  }
  .cmd-status-icon {
    display: grid;
    place-items: center;
    width: 34px;
    height: 34px;
    border-radius: 8px;
    background: var(--elevated);
    border: 1px solid var(--line);
    flex: none;
  }
  .cmd-status-text {
    display: flex;
    flex-direction: column;
    gap: 2px;
    min-width: 0;
    flex: 1;
  }
  .cmd-status-text strong {
    font-size: var(--text-base);
    white-space: nowrap;
    overflow: hidden;
    text-overflow: ellipsis;
  }
  .cmd-status-text span {
    font-size: var(--text-xs);
    color: var(--muted);
  }
  .cmd-sources-wrap {
    display: flex;
    flex-direction: column;
    gap: 10px;
  }
  .cmd-hint {
    margin: 0;
    font-size: var(--text-base);
    color: var(--muted);
  }
  .cmd-sources {
    display: flex;
    flex-wrap: wrap;
    gap: 7px;
  }
  .cmd-sources span {
    display: inline-flex;
    align-items: center;
    gap: 6px;
    padding: 5px 10px;
    border-radius: 8px;
    background: var(--panel-subtle);
    border: 1px solid var(--line);
    font-size: var(--text-sm);
    color: var(--ink-soft);
  }
  .cmd-error {
    margin: 0;
    font-size: var(--text-sm);
    color: var(--danger-ink);
  }
  .cmd-foot {
    display: flex;
    align-items: center;
    justify-content: flex-end;
    gap: 8px;
    padding: 10px 14px;
    border-top: 1px solid var(--line);
    background: var(--panel-subtle);
    flex: none;
  }
  @media (hover: none) {
    .cmd-bar {
      display: none;
    }
  }
  @media (max-width: 760px) {
    .cmd-layer {
      padding: 14px 10px 16px;
    }
    .cmd-sheet {
      max-height: calc(100dvh - 28px);
      border-radius: 16px;
    }
    .cmd-head input {
      font-size: 16px;
    }
    .cmd-placeholder {
      font-size: 16px;
    }
    .cmd-status {
      flex-wrap: wrap;
    }
  }
  @media (forced-colors: active) {
    .cmd-sheet {
      border: 1px solid ButtonBorder;
    }
    .cmd-option.active {
      outline: 2px solid Highlight;
    }
  }
</style>
