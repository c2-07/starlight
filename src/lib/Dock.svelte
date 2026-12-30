<script lang="ts">
  import { animate } from 'motion'
  import { tick, untrack } from 'svelte'
  import {
    Search, X, Plus, CheckCheck, Undo2, FolderPlus, Tags, Star, Download, Trash2,
  } from './icons.ts'
  import { exitEase, isReducedMotion, springs } from './motion.ts'
  import type { Pin } from './types.ts'

  let {
    query = $bindable(''),
    search = $bindable<HTMLInputElement | undefined>(undefined),
    selection,
    scope,
    starred,
    pinsCount,
    clearSelection,
    selectAll,
    restore,
    addToCollections,
    addTags,
    toggleFavorites,
    exportSelection,
    removeSelection,
    addPin,
  }: {
    query: string
    search: HTMLInputElement | undefined
    selection: Pin[]
    scope: string
    starred: boolean
    pinsCount: number
    clearSelection: () => void
    selectAll: () => void
    restore: () => void
    addToCollections: () => void
    addTags: () => void
    toggleFavorites: () => void
    exportSelection: () => void
    removeSelection: () => void
    addPin: () => void
  } = $props()

  let dockEl = $state<HTMLDivElement | undefined>()
  let innerEl = $state<HTMLDivElement | undefined>()
  let selecting = $derived(selection.length > 0)
  let mode = $derived<'search' | 'select'>(selecting ? 'select' : 'search')
  let lastMode = untrack(() => mode)
  let widthAnim: ReturnType<typeof animate> | null = null
  let innerAnim: ReturnType<typeof animate> | null = null
  let morphGen = 0

  $effect.pre(() => {
    const nextMode = mode
    if (nextMode === lastMode) return
    lastMode = nextMode
    if (!dockEl || isReducedMotion()) return
    const gen = ++morphGen
    const prevWidth = dockEl.getBoundingClientRect().width
    widthAnim?.cancel()
    innerAnim?.cancel()
    tick().then(() => {
      if (gen !== morphGen || !dockEl) return
      dockEl.style.width = 'auto'
      const nextWidth = dockEl.getBoundingClientRect().width
      if (prevWidth > 0 && nextWidth > 0 && Math.abs(prevWidth - nextWidth) > 1) {
        dockEl.style.width = `${prevWidth}px`
        const anim = animate(dockEl, { width: [`${prevWidth}px`, `${nextWidth}px`] }, springs.dock)
        widthAnim = anim
        anim.finished
          .then(() => {
            if (gen === morphGen && dockEl) dockEl.style.width = ''
          })
          .catch(() => {})
      } else {
        dockEl.style.width = ''
      }
      if (innerEl) {
        innerAnim = animate(
          innerEl,
          { opacity: [0, 1], scale: [0.96, 1] },
          { duration: 0.2, ease: exitEase },
        )
      }
    })
  })
</script>

<div class="float">
  <div
    bind:this={dockEl}
    class={['dock', { selecting }]}
    role="toolbar"
    aria-label={selecting ? 'Selection actions' : 'Search and add pins'}
  >
    <div class="dock-inner" bind:this={innerEl}>
      {#if selecting}
        <button class="icon" data-tip="Clear selection" aria-label="Clear selection" onclick={clearSelection}>
          <X size={16} />
        </button>
        <span class="selected-count">{selection.length} selected</span>
        <button class="icon all" data-tip="Select all" aria-label="Select all" disabled={pinsCount === 0} onclick={selectAll}>
          <CheckCheck size={17} />
        </button>
        {#if scope === 'Trash'}
          <button class="secondary" data-tip="Restore" onclick={restore}>
            <Undo2 size={16} />Restore
          </button>
        {:else}
          <button class="secondary" data-tip="Add to collection" aria-label="Add to collection" onclick={addToCollections}>
            <FolderPlus size={17} /><b>Add to collection</b>
          </button>
          <button class="icon" data-tip="Tags" aria-label="Add tags" onclick={addTags}>
            <Tags size={16} />
          </button>
          <button class="icon" data-tip={starred ? 'Unfavorite' : 'Favorite'} aria-label="Toggle favorites" onclick={toggleFavorites}>
            <Star size={17} fill={starred ? 'currentColor' : 'none'} />
          </button>
        {/if}
        <button class="icon" data-tip="Download" aria-label="Export selection" onclick={exportSelection}>
          <Download size={16} />
        </button>
        <button
          class="icon delete-btn"
          data-tip={scope === 'Trash' ? 'Delete forever' : 'Delete'}
          aria-label="Delete selected pins"
          onclick={removeSelection}
        >
          <Trash2 size={16} />
        </button>
      {:else}
        <label class="dock-search">
          <Search size={15} />
          <input
            bind:this={search}
            bind:value={query}
            placeholder="Search"
            aria-label="Search current view"
          />
          {#if query}
            <button
              type="button"
              class="clear-btn"
              data-tip="Clear"
              aria-label="Clear search"
              onclick={() => { query = ''; search?.focus() }}
            >
              <X size={13} />
            </button>
          {:else}
            <kbd>⌘ K</kbd>
          {/if}
        </label>
        {#if scope !== 'Trash'}
          <button
            type="button"
            class="dock-add"
            data-tip="Add pin"
            aria-label="Add pin"
            onclick={addPin}
          >
            <Plus size={18} strokeWidth={2.1} />
          </button>
        {/if}
      {/if}
    </div>
  </div>
</div>

<style>
  .float {
    position: absolute;
    z-index: 4;
    left: 50%;
    transform: translateX(-50%);
    bottom: 18px;
    max-width: calc(100% - 16px);
    display: flex;
    justify-content: center;
    pointer-events: none;
  }
  .dock {
    pointer-events: auto;
    display: flex;
    align-items: center;
    background: var(--popover);
    backdrop-filter: blur(24px) saturate(1.3);
    border-radius: 30px;
    box-shadow: var(--shadow);
    border: 1px solid var(--popover-border);
    color: var(--ink);
    overflow: hidden;
    max-width: 100%;
    will-change: width;
  }
  .dock-inner {
    display: flex;
    align-items: center;
    justify-content: center;
    gap: 5px;
    padding: 6px;
    white-space: nowrap;
    font-size: var(--text-base);
    font-weight: var(--weight-semibold);
    min-width: 0;
    transform-origin: center;
  }
  .dock-search {
    display: flex;
    align-items: center;
    gap: 7px;
    height: 34px;
    width: 220px;
    padding: 0 8px 0 12px;
    border-radius: 22px;
    background: var(--panel);
    color: var(--muted);
    transition: width .22s cubic-bezier(.22,.71,.25,1), background-color .16s, box-shadow .16s;
  }
  .dock-search:focus-within {
    width: 260px;
    background: var(--elevated);
    box-shadow: 0 0 0 2px var(--accent-ring), inset 0 0 0 1px var(--accent);
    color: var(--ink);
  }
  .dock-search input {
    width: 0;
    flex: 1;
    min-width: 0;
    font-size: var(--text-base);
    font-weight: var(--weight-regular);
    color: var(--ink);
    background: none;
    border: 0;
    outline: 0;
    padding: 0;
  }
  .dock-search input::placeholder { color: var(--muted) }
  kbd {
    color: var(--muted);
    font-family: var(--font-mono);
    font-size: var(--text-xs);
    font-weight: var(--weight-medium);
    padding: 1px 6px;
    border-radius: 5px;
    background: var(--panel-subtle);
    box-shadow: inset 0 0 0 1px var(--line);
    line-height: 1.4;
    flex: none;
  }
  .clear-btn {
    display: grid;
    place-items: center;
    width: 20px;
    height: 20px;
    border-radius: 50%;
    color: var(--muted);
    flex: none;
    transition: background-color .14s, color .14s;
  }
  .clear-btn:hover { background: var(--panel-hover); color: var(--ink) }
  .dock-add {
    display: grid;
    place-items: center;
    width: 34px;
    height: 34px;
    border-radius: 50%;
    background: var(--primary-bg);
    color: var(--primary-ink);
    flex: none;
    transition: background-color .16s, scale .14s;
  }
  .dock-add:hover { background: var(--primary-hover) }
  .dock-add:active { scale: .94 }
  .selected-count { padding-inline: 5px; font-variant-numeric: tabular-nums }
  .dock :global(.icon), .dock :global(.secondary) {
    border-radius: 20px;
    min-height: 32px;
    min-width: 32px;
  }
  .dock :global(.icon:not(.delete-btn)), .dock :global(.secondary) {
    color: var(--ink);
    background: var(--panel);
  }
  .dock :global(.icon:not(.delete-btn):hover), .dock :global(.secondary:hover) {
    background: var(--panel-hover);
  }
  .dock b { font-weight: var(--weight-semibold) }
  @media (hover: none) {
    kbd { display: none }
  }
  @media (max-width: 980px) {
    .dock b, .dock .all { display: none }
    .dock .secondary { padding-inline: 9px }
  }
  @media (max-width: 760px) {
    .float { bottom: 14px }
    .dock-inner { padding: 5px; gap: 4px; font-size: var(--text-sm) }
    .dock-search { width: min(230px, calc(100vw - 88px)); height: 34px }
    .dock-search:focus-within { width: min(260px, calc(100vw - 88px)) }
    .dock :global(.icon) { width: 31px; min-width: 31px; height: 31px }
  }
  @media (forced-colors: active) {
    .dock { border: 1px solid ButtonBorder }
  }
</style>
