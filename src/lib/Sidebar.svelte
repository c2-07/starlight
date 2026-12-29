<script>
  import {
    Layers2, Inbox, Star, Trash2, Settings2, PanelLeft, Plus, Ellipsis, Camera, BookOpen,
    CodeXml, WandSparkles, Folder, Palette, House, BriefcaseBusiness, Search, X, Trophy, Smartphone,
  } from './icons.js'
  import { inScope, sources } from './library.js'
  import Source from './Source.svelte'
  import { appear } from './motion.js'

  let { library, scope, navigate, toggle, modal, query = $bindable(), search = $bindable() } = $props()
  const views = [['All pins', Layers2], ['Inbox', Inbox], ['Favorites', Star], ['Trash', Trash2]]
  const icons = { design: WandSparkles, photo: Camera, art: Palette, home: House, code: CodeXml,
    reading: BookOpen, work: BriefcaseBusiness, football: Trophy, tech: Smartphone }
  const count = key => library.pins.filter(pin => inScope(pin, key)).length
</script>

{#snippet link(key, name, Icon)}
  <button class={['nav-item', { current: scope === key }]} aria-current={scope === key ? 'page' : undefined}
    onclick={() => navigate(key)}>
    {#if Icon}<Icon size={17} />{:else}<Source source={name} size={16} />{/if}
    <span>{name}</span>
    {#if library.settings.counts}<small>{count(key)}</small>{/if}
  </button>
{/snippet}

<aside {@attach appear('sidebar')} aria-label="Library navigation">
  <header>
    <button class="brand" onclick={() => navigate('All pins')}><img src="/mark.svg" width="26" alt="" />Starlight</button>
    <button class="icon" title="Hide sidebar" aria-label="Hide sidebar" onclick={toggle}><PanelLeft size={17} /></button>
  </header>
  <label class="search">
    <Search size={16} />
    <input bind:this={search} bind:value={query} placeholder="Search" aria-label="Search current view" />
    {#if query}
      <button class="icon" aria-label="Clear search" onclick={() => query = ''}><X size={14} /></button>
    {:else}
      <kbd>⌘ K</kbd>
    {/if}
  </label>
  <nav>
    {#each views as [name, Icon]}{@render link(name, name, Icon)}{/each}
    {#each [true, false] as pinned}
      {const groups = $derived(library.collections.filter(group => !!group.pinned === pinned))}
      {#if groups.length || !pinned}
        <h2>{pinned ? 'Pinned' : 'Collections'}
          {#if !pinned}
            <button class="icon" aria-label="New collection" title="New collection" onclick={() => modal({ kind: 'collection' })}>
              <Plus size={15} />
            </button>
          {/if}
        </h2>
        {#each groups as group (group.id)}
          <div class="group">
            {@render link(group.id, group.name, icons[group.icon] || Folder)}
            <button class="icon edit" aria-label={`Edit ${group.name}`} onclick={() => modal({ kind: 'collection', group })}><Ellipsis size={16} /></button>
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
    color: #353537; background: var(--side) }
  header, .brand, h2, .nav-item, .search { display: flex; align-items: center }
  header { justify-content: space-between; min-height: 65px; padding-left: 8px }
  .brand { gap: 8px; font-size: 19px; font-weight: 690; letter-spacing: -.65px; color: #1e1e20 }
  header .icon { color: #777 }
  .search { height: 34px; margin: 0 3px 14px; padding: 0 8px; gap: 7px; flex: none; color: #858589;
    border-radius: 8px; background: #00000009; box-shadow: inset 0 0 0 1px #00000004 }
  .search:focus-within { background: white; box-shadow: 0 0 0 2px #4993f477 }
  input { width: 0; flex: 1; font-size: 13px; color: #222; outline: 0; padding: 0; background: none; border: none }
  kbd { color: #767578; font-family: inherit; font-size: 11px }
  .search .icon { width: 20px; height: 20px }
  nav { overflow-y: auto; flex: 1; min-height: 0; scrollbar-width: none; padding: 2px }
  .nav-item { position: relative; font-weight: 490; width: 100%; border-radius: 7px; padding: 0 10px; gap: 10px;
    height: 34px; margin-bottom: 2px; text-align: left; transition: background .14s; font-size: 13.5px }
  .nav-item span { flex: 1; text-overflow: ellipsis; white-space: nowrap; overflow: hidden }
  .nav-item :global(svg), .nav-item :global(.source-icon) { color: #747477 }
  .nav-item:hover { background: #22221e0a }
  .nav-item.current { color: #171718; font-weight: 590; background: #25252112 }
  .current :global(svg), .current :global(.source-icon) { color: #343436 }
  small { color: #777; font-size: 12px; font-variant-numeric: tabular-nums }
  h2 { justify-content: space-between; font-weight: 600; font-size: 10.5px; letter-spacing: .05em;
    text-transform: uppercase; margin: 18px 0 4px; color: #828286; height: 23px; padding-left: 10px }
  .group { position: relative }
  .group .edit { position: absolute; right: 3px; top: 3px; width: 28px; height: 28px; opacity: 0; color: var(--muted) }
  .group:is(:hover,:focus-within) .edit { opacity: 1 }
  .group:is(:hover,:focus-within) .nav-item { padding-right: 32px }
  .group:is(:hover,:focus-within) small { display: none }
  .preferences { margin: 10px 2px 0; flex: none }
  @media (hover: none) {
    .group .edit { opacity: 1 }
    .group .nav-item { padding-right: 34px }
    kbd { display: none }
  }
  @media (max-height: 875px) {
    h2 { margin-top: 12px }
    .nav-item { height: 31px; margin-bottom: 1px }
    .search { margin-bottom: 10px }
    header { min-height: 56px }
  }
  @media (max-height: 790px) {
    h2 { margin-top: 10px }
    .nav-item { height: 29px }
  }
  @media (max-width: 760px) {
    aside { position: absolute; z-index: 7; left: 0; inset-block: 0; width: min(290px,85vw); box-shadow: 4px 0 32px #0002 }
    .search { display: none }
    .nav-item { height: 38px; font-size: 15px }
  }
</style>
