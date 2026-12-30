<script lang="ts">
  import type { Component } from 'svelte'
  import {
    Layers2, Inbox, Star, Trash2, Settings2, PanelLeft, Plus, Ellipsis, Camera, BookOpen,
    CodeXml, WandSparkles, Folder, Palette, House, BriefcaseBusiness, Trophy, Smartphone,
  } from './icons.ts'
  import { tick } from 'svelte'
  import { inScope, isPinUnavailable, sources } from './library.ts'
  import Source from './Source.svelte'
  import { appear, exit, glideY } from './motion.ts'
  import type { EditorTask, Library, SourceName } from './types.ts'

  type IconComponent = Component<{ size?: number }>

  let {
    library,
    scope,
    navigate,
    toggle,
    modal,
  }: {
    library: Library
    scope: string
    navigate: (next: string) => void
    toggle: () => void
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

  let navEl = $state<HTMLElement | undefined>()
  let navPill = $state<HTMLSpanElement | undefined>()
  let pillReady = $state(false)
  let navMounted = false

  $effect(() => {
    scope
    library.collections
    navEl
    navPill
    tick().then(() => {
      if (!navEl || !navPill) return
      const active = navEl.querySelector<HTMLButtonElement>('.nav-item.current')
      if (!active) return
      const navRect = navEl.getBoundingClientRect()
      const btnRect = active.getBoundingClientRect()
      const top = btnRect.top - navRect.top + navEl.scrollTop
      glideY(navPill, top, btnRect.height, !navMounted)
      pillReady = true
      navMounted = true
    })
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

<aside {@attach appear('sidebar')} out:exit|global={'sidebar'} aria-label="Library navigation">
  <header>
    <button class="brand" onclick={() => navigate('All pins')}><img src="/mark.svg" width="26" alt="" />Starlight</button>
    <button class="icon" data-tip="Hide sidebar" aria-label="Hide sidebar" onclick={toggle}><PanelLeft size={17} /></button>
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
    {#each sources as name}{@render link(name, name, null)}{/each}
  </nav>
  <button class="nav-item preferences" onclick={() => modal({ kind: 'settings' })}><Settings2 size={17} />Settings</button>
</aside>

<style>
  aside { width: var(--rail); flex: none; display: flex; flex-direction: column; padding: 0 12px 12px; height: 100%;
    color: var(--ink-soft); background: var(--side); transition: background-color .18s ease, color .18s ease }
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
    aside { position: absolute; z-index: 7; left: 0; inset-block: 0; width: min(290px,85vw); box-shadow: var(--shadow) }
    .nav-item { height: 38px; font-size: 15px }
  }
</style>
