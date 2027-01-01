<script lang="ts">
  import type { Component } from 'svelte'
  import {
    Layers2, Inbox, Star, Trash2, Settings2, Plus, Ellipsis, Camera, BookOpen,
    CodeXml, WandSparkles, Folder, Palette, House, BriefcaseBusiness, Trophy, Smartphone,
  } from './icons.ts'
  import { tick } from 'svelte'
  import { coreSources, inScope, isPinUnavailable, sources } from './library.ts'
  import Source from './Source.svelte'
  import SidebarIcon from './SidebarIcon.svelte'
  import { glideY, panelIn, panelOut } from './motion.ts'
  import type { EditorTask, Library, SourceName } from './types.ts'

  type IconComponent = Component<{ size?: number }>

  let {
    library,
    scope,
    overlay = false,
    floating = false,
    flushTop = false,
    pinning = false,
    shellEl = $bindable<HTMLDivElement | undefined>(undefined),
    navigate,
    toggle,
    onPin,
    onPeekEnter,
    onPeekLeave,
    onPeekFocusChange,
    modal,
  }: {
    library: Library
    scope: string
    overlay?: boolean
    floating?: boolean
    flushTop?: boolean
    pinning?: boolean
    shellEl?: HTMLDivElement | undefined
    navigate: (next: string) => void
    toggle: () => void
    onPin?: () => void
    onPeekEnter?: (e: PointerEvent) => void
    onPeekLeave?: (e: PointerEvent) => void
    onPeekFocusChange?: (focused: boolean) => void
    modal: (next: EditorTask) => void
  } = $props()

  const views: [string, IconComponent][] = [
    ['All pins', Layers2],
    ['Inbox', Inbox],
    ['Favorites', Star],
    ['Trash', Trash2],
  ]
  const icons: Record<string, IconComponent> = {
    design: WandSparkles,
    photo: Camera,
    art: Palette,
    home: House,
    code: CodeXml,
    reading: BookOpen,
    work: BriefcaseBusiness,
    football: Trophy,
    tech: Smartphone,
  }
  const count = (key: string): number =>
    library.pins.filter(
      (pin) =>
        inScope(pin, key) &&
        (key === 'Trash' || library.settings.expired || !isPinUnavailable(pin)),
    ).length
  let visibleSources = $derived(
    sources.filter(
      (name) =>
        coreSources.includes(name) ||
        scope === name ||
        library.pins.some((p) => !p.deleted && p.source === name),
    ),
  )

  let navEl = $state<HTMLElement | undefined>()
  let navPill = $state<HTMLSpanElement | undefined>()
  let pillReady = $state(false)
  let navMounted = false

  function syncNavPill(instant = false): void {
    if (!navEl || !navPill) return
    const active = navEl.querySelector<HTMLButtonElement>('.nav-item.current')
    if (!active) return
    const top = active.offsetTop
    const height = active.offsetHeight
    glideY(navPill, top, height, instant)
    pillReady = true
    navMounted = true
  }

  $effect(() => {
    scope
    floating
    library.collections
    visibleSources
    library.settings.counts
    navEl
    navPill
    tick().then(() => syncNavPill(!navMounted))
  })

  $effect(() => {
    const el = navEl
    if (!el || typeof ResizeObserver === 'undefined') return
    const ro = new ResizeObserver(() => syncNavPill(true))
    ro.observe(el)
    return () => ro.disconnect()
  })
</script>

{#snippet link(key: string, name: string, Icon: IconComponent | null)}
  <button class={['nav-item', { current: scope === key }]} aria-current={scope === key ? 'page' : undefined}
    onclick={() => navigate(key)}>
    {#if Icon}<Icon size={17} />{:else}<Source source={name as SourceName} size={16} />{/if}
    <span>{name}</span>
    {#if library.settings.counts}<small>{count(key)}</small>{/if}
  </button>
{/snippet}

<div
  bind:this={shellEl}
  class={['sidebar-shell', { floating, 'flush-top': flushTop, pinning, overlay }]}
  role="presentation"
  in:panelIn|global={{ side: 'left', overlay, floating }}
  out:panelOut|global={{ side: 'left', overlay, floating }}
  onpointerenter={onPeekEnter}
  onpointerleave={onPeekLeave}
  onfocusin={() => onPeekFocusChange?.(true)}
  onfocusout={e => {
    if (!e.currentTarget.contains(e.relatedTarget instanceof Node ? e.relatedTarget : null)) {
      onPeekFocusChange?.(false)
    }
  }}
>
<aside id="library-sidebar" aria-label="Library navigation">
  <header>
    <button class="brand" onclick={() => navigate('All pins')}><img src="/mark.svg" width="26" alt="" />Starlight</button>
    {#if floating}
      <button class="icon" data-tip="Pin sidebar" aria-label="Pin sidebar" onclick={() => (onPin ? onPin() : toggle())}><SidebarIcon mode="sidebar" size={17} /></button>
    {:else}
      <button class="icon" data-tip="Hide sidebar" aria-label="Hide sidebar" onclick={toggle}><SidebarIcon mode="sidebar" size={17} /></button>
    {/if}
  </header>
  <nav bind:this={navEl} class={{ 'pill-active': pillReady }}>
    <span class="nav-pill" bind:this={navPill} aria-hidden="true"></span>
    {#each views as [name, Icon]}{@render link(name, name, Icon)}{/each}
    {#each [true, false] as pinned}
      {const groups = $derived(library.collections.filter(group => !!group.pinned === pinned))}
      {#if groups.length || !pinned}
        <h2>{pinned ? 'Pinned' : 'Collections'}
          {#if !pinned}
            <button class="icon" aria-label="New collection" data-tip="New collection" onclick={() => modal({ kind: 'collection' })}>
              <Plus size={15} />
            </button>
          {/if}
        </h2>
        {#each groups as group (group.id)}
          <div class="group">
            {@render link(group.id, group.name, (group.icon && icons[group.icon]) || Folder)}
            <button class="icon edit" aria-label={`Edit ${group.name}`} data-tip="Edit collection" onclick={() => modal({ kind: 'collection', group })}><Ellipsis size={16} /></button>
          </div>
        {/each}
      {/if}
    {/each}
    <h2>Sources</h2>
    {#each visibleSources as name}{@render link(name, name, null)}{/each}
  </nav>
  <button class="nav-item preferences" onclick={() => modal({ kind: 'settings' })}><Settings2 size={17} />Settings</button>
</aside>
</div>

<style>
  .sidebar-shell { position: absolute; z-index: 0; left: 8px; top: 8px; bottom: 8px; width: calc(var(--rail) - 8px);
    transition: top .24s cubic-bezier(.22, 1, .36, 1), bottom .24s cubic-bezier(.22, 1, .36, 1), left .24s cubic-bezier(.22, 1, .36, 1) }
  .sidebar-shell.floating, .sidebar-shell.pinning { z-index: 6 }
  .sidebar-shell.floating { top: 56px; bottom: 14px; left: 10px }
  .sidebar-shell.floating.flush-top { top: 14px }
  .sidebar-shell.floating::before { content: ''; position: absolute; top: -10px; bottom: -10px; left: -14px; width: 14px; z-index: -1 }
  aside { width: 100%; display: flex; flex-direction: column; padding: 0 12px 12px 4px; height: 100%;
    color: var(--ink-soft); background: var(--side); border: 1px solid transparent; border-radius: 0; box-shadow: none;
    transition: background-color .22s ease, color .18s ease, border-radius .24s cubic-bezier(.22, 1, .36, 1),
      border-color .22s ease, box-shadow .24s ease, padding .24s ease }
  .sidebar-shell.floating aside { padding: 0 12px 12px; background: color-mix(in oklab, var(--side) 96%, transparent);
    backdrop-filter: blur(24px) saturate(1.25); border-color: var(--popover-border); border-radius: 13px; box-shadow: var(--shadow) }
  header, .brand, h2, .nav-item { display: flex; align-items: center }
  header { justify-content: space-between; min-height: 65px; padding-left: 8px }
  .brand { gap: 8px; font-size: var(--text-xl); font-weight: var(--weight-bold); letter-spacing: var(--track-tight); color: var(--ink) }
  header .icon { color: var(--muted) }
  nav { position: relative; overflow-y: auto; flex: 1; min-height: 0; scrollbar-width: none; padding: 2px }
  .nav-pill { position: absolute; left: 2px; right: 2px; top: 0; border-radius: 7px; background: var(--panel-hover);
    pointer-events: none; z-index: 0; opacity: 0 }
  .nav-item { position: relative; z-index: 1; font-weight: var(--weight-medium); width: 100%; border-radius: 7px;
    padding: 0 10px; gap: 10px; height: 34px; margin-bottom: 2px; text-align: left;
    transition: background-color .14s, color .14s; font-size: var(--text-base); color: var(--ink-soft) }
  .nav-item span { flex: 1; text-overflow: ellipsis; white-space: nowrap; overflow: hidden }
  .nav-item :global(svg), .nav-item :global(.source-icon) { color: var(--muted) }
  .nav-item:hover { background: var(--panel); color: var(--ink) }
  .nav-item.current { color: var(--ink); font-weight: var(--weight-semibold); background: var(--panel-hover) }
  nav.pill-active .nav-item.current { background: transparent }
  .current :global(svg), .current :global(.source-icon) { color: var(--ink) }
  small { color: var(--muted); font-size: var(--text-sm); font-variant-numeric: tabular-nums }
  h2 { position: relative; z-index: 1; justify-content: space-between; font-weight: var(--weight-semibold);
    font-size: var(--text-xs); letter-spacing: var(--track-caps);
    text-transform: uppercase; margin: 18px 0 4px; color: var(--muted); height: 23px; padding-left: 10px }
  .group { position: relative }
  .group .edit { position: absolute; right: 3px; top: 3px; width: 28px; height: 28px; opacity: 0; color: var(--muted) }
  .group:is(:hover,:focus-within) .edit { opacity: 1 }
  .group:is(:hover,:focus-within) .nav-item { padding-right: 32px }
  .group:is(:hover,:focus-within) small { display: none }
  .preferences { margin: 10px 2px 0; flex: none }
  @media (hover: none) {
    .group .edit { opacity: 1 }
    .group .nav-item { padding-right: 34px }
  }
  @media (max-height: 875px) {
    h2 { margin-top: 12px }
    .nav-item { height: 31px; margin-bottom: 1px }
    header { min-height: 56px }
  }
  @media (max-height: 790px) {
    h2 { margin-top: 10px }
    .nav-item { height: 29px }
  }
  @media (max-width: 760px) {
    .sidebar-shell { position: absolute; z-index: 7; left: 0; top: 0; bottom: 0; width: min(290px, 85vw); transition: none }
    aside { width: 100%; padding: 0 12px 12px; box-shadow: var(--shadow) }
    .nav-item { height: 38px; font-size: 15px }
  }
  @media (forced-colors: active) {
    .sidebar-shell.floating aside { border: 1px solid ButtonBorder }
  }
</style>
