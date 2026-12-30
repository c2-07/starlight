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

  let floatEl = $state<HTMLDivElement | undefined>()
  let liftEl = $state<HTMLDivElement | undefined>()
  let dockEl = $state<HTMLDivElement | undefined>()
  let innerEl = $state<HTMLDivElement | undefined>()
  let addTubeEl = $state<HTMLDivElement | undefined>()
  let searchActive = $state(false)
  let selecting = $derived(selection.length > 0)
  let elevated = $derived(searchActive && !selecting)
  let mode = $derived<'search' | 'select'>(selecting ? 'select' : 'search')
  let lastMode = untrack(() => mode)
  let lastElevated = untrack(() => elevated)
  let widthAnim: ReturnType<typeof animate> | null = null
  let innerAnim: ReturnType<typeof animate> | null = null
  let liftAnim: ReturnType<typeof animate> | null = null
  let morphGen = 0
  let liftGen = 0

  function computeElevatedTransform(): { x: number; y: number } {
    const parent = floatEl?.offsetParent instanceof HTMLElement ? floatEl.offsetParent : null
    const mainH = parent?.clientHeight || (typeof window !== 'undefined' ? window.innerHeight : 900)
    const dockH = liftEl?.offsetHeight || 48
    const bottomOffset = typeof window !== 'undefined' && window.innerWidth <= 760 ? 14 : 18
    const restCenterY = mainH - bottomOffset - dockH / 2
    const activeCenterY = Math.max(84, mainH * 0.25)
    const gap = floatEl ? parseFloat(getComputedStyle(floatEl).columnGap) || 10 : 10
    const x = addTubeEl ? Math.round((addTubeEl.offsetWidth + gap) / 2) : 0
    const y = Math.min(0, Math.round(activeCenterY - restCenterY))
    return { x, y }
  }

  $effect(() => {
    if (selecting) searchActive = false
  })

  $effect(() => {
    const nextElevated = elevated
    if (nextElevated === lastElevated) return
    lastElevated = nextElevated
    if (!liftEl) return
    const gen = ++liftGen
    liftAnim?.cancel()
    const target = nextElevated ? computeElevatedTransform() : { x: 0, y: 0 }
    if (isReducedMotion()) {
      liftEl.style.transform = target.x || target.y ? `translate(${target.x}px, ${target.y}px)` : ''
      return
    }
    const anim = animate(
      liftEl,
      { x: target.x, y: target.y },
      nextElevated ? springs.spotlight : springs.spotlightDown,
    )
    liftAnim = anim
    anim.finished
      .then(() => {
        if (gen === liftGen && !nextElevated && liftEl) {
          liftEl.style.transform = ''
        }
      })
      .catch(() => {})
  })

  $effect(() => {
    const parent = floatEl?.offsetParent instanceof HTMLElement ? floatEl.offsetParent : null
    if (!parent || typeof ResizeObserver === 'undefined') return
    const ro = new ResizeObserver(() => {
      if (!elevated || !liftEl) return
      liftAnim?.cancel()
      const target = computeElevatedTransform()
      if (isReducedMotion()) {
        liftEl.style.transform = target.x || target.y ? `translate(${target.x}px, ${target.y}px)` : ''
      } else {
        animate(liftEl, { x: target.x, y: target.y }, { duration: 0 })
      }
    })
    ro.observe(parent)
    return () => ro.disconnect()
  })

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

<div class={['search-aura', { visible: elevated }]} aria-hidden="true"></div>

<div class="float" bind:this={floatEl}>
  <div class="dock-lift" bind:this={liftEl}>
    <div
      bind:this={dockEl}
      class={['dock', { selecting, elevated }]}
      role="toolbar"
      aria-label={selecting ? 'Selection actions' : 'Search pins'}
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
          <label
            class="dock-search"
            onfocusin={() => (searchActive = true)}
            onfocusout={e => {
              if (!e.currentTarget.contains(e.relatedTarget instanceof Node ? e.relatedTarget : null)) {
                searchActive = false
              }
            }}
          >
            <Search size={15} />
            <input
              bind:this={search}
              bind:value={query}
              placeholder="Search"
              aria-label="Search current view"
              onkeydown={e => {
                if (e.key === 'Enter') {
                  e.preventDefault()
                  e.currentTarget.blur()
                } else if (e.key === 'Escape') {
                  e.preventDefault()
                  e.stopPropagation()
                  query = ''
                  e.currentTarget.blur()
                }
              }}
            />
            {#if query}
              <button
                type="button"
                class="clear-btn"
                data-tip="Clear"
                aria-label="Clear search"
                onpointerdown={e => e.preventDefault()}
                onclick={() => { query = ''; search?.focus() }}
              >
                <X size={13} />
              </button>
            {:else}
              <kbd>⌘ K</kbd>
            {/if}
          </label>
        {/if}
      </div>
    </div>
  </div>
  {#if !selecting && scope !== 'Trash'}
    <div class={['add-tube', { receded: elevated }]} bind:this={addTubeEl}>
      <button
        type="button"
        class="add-pill"
        data-tip="Add pin"
        aria-label="Add pin"
        onclick={addPin}
      >
        <span class="add-circle"><Plus size={16} strokeWidth={2.2} /></span>
        <kbd>N</kbd>
      </button>
    </div>
  {/if}
</div>

<style>
  .search-aura {
    position: absolute;
    inset: 0;
    pointer-events: none;
    z-index: 3;
    opacity: 0;
    background: radial-gradient(ellipse 72% 46% at 50% 24%, var(--backdrop), transparent 82%);
    transition: opacity .28s ease;
  }
  .search-aura.visible {
    opacity: 1;
  }
  .float {
    position: absolute;
    z-index: 4;
    left: 0;
    right: 0;
    bottom: 18px;
    padding-inline: 8px;
    display: flex;
    justify-content: center;
    align-items: center;
    gap: 10px;
    pointer-events: none;
  }
  .dock-lift {
    max-width: 100%;
    display: flex;
    justify-content: center;
    will-change: transform;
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
    transition: box-shadow .28s ease, border-color .28s ease;
  }
  .dock.elevated {
    box-shadow: 0 24px 64px rgb(0 0 0 / 0.26), 0 6px 20px rgb(0 0 0 / 0.14);
    border-color: var(--line-strong);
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
    transition: width .32s cubic-bezier(.22, 1, .36, 1), height .32s cubic-bezier(.22, 1, .36, 1),
      font-size .2s ease, background-color .16s, box-shadow .16s;
  }
  .dock.elevated .dock-search {
    width: min(420px, calc(100vw - 120px));
    height: 40px;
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
  .dock.elevated .dock-search input {
    font-size: var(--text-md);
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
  .add-tube {
    pointer-events: auto;
    display: flex;
    align-items: center;
    padding: 6px;
    background: var(--popover);
    backdrop-filter: blur(24px) saturate(1.3);
    border-radius: 30px;
    box-shadow: var(--shadow);
    border: 1px solid var(--popover-border);
    flex: none;
    transition: opacity .22s ease, transform .26s cubic-bezier(.22, 1, .36, 1);
  }
  .add-tube.receded {
    opacity: 0;
    transform: scale(0.86);
    pointer-events: none;
  }
  .add-pill {
    display: inline-flex;
    align-items: center;
    gap: 7px;
    height: 34px;
    padding: 0 9px 0 0;
    border-radius: 22px;
    background: var(--panel);
    color: var(--ink);
    transition: background-color .16s, scale .14s;
  }
  .add-pill:hover { background: var(--panel-hover) }
  .add-pill:active { scale: .95 }
  .add-circle {
    display: grid;
    place-items: center;
    width: 34px;
    height: 34px;
    border-radius: 50%;
    background: var(--primary-bg);
    color: var(--primary-ink);
    flex: none;
    transition: background-color .16s;
  }
  .add-pill:hover .add-circle { background: var(--primary-hover) }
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
    .add-pill { padding: 0; background: transparent }
  }
  @media (max-width: 980px) {
    .dock b, .dock .all { display: none }
    .dock .secondary { padding-inline: 9px }
  }
  @media (max-width: 760px) {
    .float { bottom: 14px; gap: 8px }
    .dock-inner, .add-tube { padding: 5px }
    .dock-inner { gap: 4px; font-size: var(--text-sm) }
    .dock-search { width: min(230px, calc(100vw - 88px)); height: 34px }
    .dock.elevated .dock-search { width: min(308px, calc(100vw - 82px)); height: 38px }
    .dock :global(.icon) { width: 31px; min-width: 31px; height: 31px }
  }
  @media (forced-colors: active) {
    .dock, .add-tube { border: 1px solid ButtonBorder }
  }
</style>
