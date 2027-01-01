<script lang="ts">
  import { animate } from 'motion'
  import { tick, untrack } from 'svelte'
  import {
    Command, X, CheckCheck, Undo2, FolderPlus, Tags, Star, Download, Trash2,
  } from './icons.ts'
  import { exitEase, isReducedMotion, springs } from './motion.ts'
  import { dockPlaceholders, PLACEHOLDER_INTERVAL_MS } from './command.ts'
  import type { Pin } from './types.ts'

  let {
    query = '',
    commandOpen = false,
    trigger = $bindable<HTMLButtonElement | undefined>(undefined),
    selection,
    scope,
    starred,
    pinsCount,
    openCommand,
    clearQuery,
    clearSelection,
    selectAll,
    restore,
    addToCollections,
    addTags,
    toggleFavorites,
    exportSelection,
    removeSelection,
  }: {
    query: string
    commandOpen: boolean
    trigger: HTMLButtonElement | undefined
    selection: Pin[]
    scope: string
    starred: boolean
    pinsCount: number
    openCommand: () => void
    clearQuery: () => void
    clearSelection: () => void
    selectAll: () => void
    restore: () => void
    addToCollections: () => void
    addTags: () => void
    toggleFavorites: () => void
    exportSelection: () => void
    removeSelection: () => void
  } = $props()

  let dockEl = $state<HTMLDivElement | undefined>()
  let innerEl = $state<HTMLDivElement | undefined>()
  let selecting = $derived(selection.length > 0)
  let mode = $derived<'search' | 'select'>(selecting ? 'select' : 'search')
  let lastMode = untrack(() => mode)
  let widthAnim: ReturnType<typeof animate> | null = null
  let innerAnim: ReturnType<typeof animate> | null = null
  let morphGen = 0
  let hintIndex = $state(0)

  $effect(() => {
    if (selecting || commandOpen || query) return
    const id = setInterval(() => {
      hintIndex = (hintIndex + 1) % dockPlaceholders.length
    }, PLACEHOLDER_INTERVAL_MS)
    return () => clearInterval(id)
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

<div class={['float', { receded: commandOpen }]}>
  <div
    bind:this={dockEl}
    class={['dock', { selecting }]}
    role="toolbar"
    aria-label={selecting ? 'Selection actions' : 'Command center'}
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
        <div class={['dock-search', { active: !!query }]}>
          <button
            type="button"
            class={['dock-trigger', { active: !!query }]}
            bind:this={trigger}
            aria-label="Open command center"
            aria-haspopup="dialog"
            aria-expanded={commandOpen}
            onclick={openCommand}
          >
            <Command size={15} />
            {#if query}
              <span class="dock-label">{query}</span>
            {:else}
              <span class="dock-label dock-placeholder-wrap">
                {#key hintIndex}
                  <span class="dock-placeholder">{dockPlaceholders[hintIndex]}</span>
                {/key}
              </span>
            {/if}
            {#if !query}<kbd>⌘ K</kbd>{/if}
          </button>
          {#if query}
            <button
              type="button"
              class="clear-btn"
              data-tip="Clear search"
              aria-label="Clear search"
              onclick={clearQuery}
            >
              <X size={13} />
            </button>
          {/if}
        </div>
      {/if}
    </div>
  </div>
</div>

<style>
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
    transition: opacity .24s cubic-bezier(.22, 1, .36, 1) .04s, transform .26s cubic-bezier(.22, 1, .36, 1) .04s;
  }
  .float.receded {
    opacity: 0;
    transform: translateY(32px) scale(1.04);
    transition: opacity .22s cubic-bezier(.32, .72, 0, 1), transform .24s cubic-bezier(.32, .72, 0, 1);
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
  .float.receded .dock {
    pointer-events: none;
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
    height: 34px;
    width: 262px;
    border-radius: 22px;
    background: var(--panel);
    color: var(--muted);
    transition: background-color .16s, box-shadow .16s, color .16s;
  }
  .dock-search:hover {
    background: var(--panel-hover);
    color: var(--ink);
  }
  .dock-search.active {
    background: var(--accent-soft);
    color: var(--accent-soft-ink);
    box-shadow: inset 0 0 0 1px var(--accent-ring);
  }
  .dock-trigger {
    flex: 1;
    min-width: 0;
    height: 100%;
    display: flex;
    align-items: center;
    gap: 7px;
    padding: 0 8px 0 12px;
    border-radius: 22px;
    text-align: left;
    color: inherit;
  }
  .dock-trigger.active {
    padding-right: 4px;
  }
  .dock-label {
    flex: 1;
    min-width: 0;
    overflow: hidden;
    text-overflow: ellipsis;
    white-space: nowrap;
    font-size: var(--text-base);
    font-weight: var(--weight-regular);
  }
  .dock-trigger.active .dock-label {
    font-weight: var(--weight-medium);
  }
  .dock-placeholder-wrap {
    display: flex;
    align-items: center;
  }
  .dock-placeholder {
    display: block;
    overflow: hidden;
    text-overflow: ellipsis;
    white-space: nowrap;
    animation: dock-hint-in .28s cubic-bezier(.22, 1, .36, 1) both;
  }
  @keyframes dock-hint-in {
    from { opacity: 0; transform: translateY(6px); }
    to { opacity: 1; transform: translateY(0); }
  }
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
    width: 22px;
    height: 22px;
    margin-right: 6px;
    border-radius: 50%;
    color: inherit;
    flex: none;
    transition: background-color .14s, color .14s;
  }
  .clear-btn:hover {
    background: var(--panel-hover);
    color: var(--ink);
  }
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
    .float { bottom: 14px; gap: 8px }
    .dock-inner { padding: 5px; gap: 4px; font-size: var(--text-sm) }
    .dock-search { width: min(260px, calc(100vw - 36px)); height: 34px }
    .dock :global(.icon) { width: 31px; min-width: 31px; height: 31px }
  }
  @media (forced-colors: active) {
    .dock { border: 1px solid ButtonBorder }
  }
</style>
