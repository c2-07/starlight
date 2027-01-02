<script lang="ts">
  import { Check, Star, Maximize2, ArrowUpRight, Grip, Undo2, Circle } from './icons.ts'
  import Artwork from './Artwork.svelte'
  import Source from './Source.svelte'
  import { isPinUnavailable, timeAgo } from './library.ts'
  import { reveal, reflow, pop, settle } from './motion.ts'
  import type { RectSnapshot } from './motion.ts'
  import { cardLayout } from './layout.ts'
  import type { CardItem, Pin, Settings } from './types.ts'

  interface DragState {
    id: string
    clientX: number
    clientY: number
    startX: number
    startY: number
    x: number
    y: number
  }

  let {
    pins,
    scope = '',
    previewing = '',
    settings,
    current,
    selectedIds,
    pending,
    select,
    inspect,
    preview,
    change,
    unavailable,
  }: {
    pins: Pin[]
    scope?: string
    previewing?: string
    settings: Settings
    current: string
    selectedIds: ReadonlySet<string>
    pending: string[]
    select: (pin: Pin, range?: boolean) => void
    inspect: (pin: Pin) => void
    preview: (pin: Pin, origin?: RectSnapshot | null) => void
    change: (ids: string[], patch: Partial<Pin>) => void
    unavailable?: (pin: Pin) => void
  } = $props()

  let grid = $state<HTMLDivElement | undefined>()
  let width = $state(0)
  let drag = $state<DragState | null>(null)
  let ratios = $state<Record<string, number>>({})
  let list = $derived(['List', 'Timeline'].includes(settings.view))
  let canvas = $derived(settings.view === 'Canvas')
  let layout = $derived(
    cardLayout(pins, Math.max(280, width), settings, settings.shape === 'Original' ? ratios : undefined),
  )
  let lastScope = ''
  let lastView = ''
  let lastWidth = 0
  let lastColumns = 0
  const day = (date: number): string => new Date(date).toLocaleDateString(undefined, { dateStyle: 'long' })

  $effect.pre(() => {
    // Include sort, shape, column, caption and filter changes. Skip reflow on scope switches
    // and smoothly breathe without fighting FLIP animations when a desktop sidebar slides width only.
    const { size, cards } = layout
    const cols = size > 0 ? Math.max(1, Math.round((width + settings.gap) / (size + settings.gap))) : 1
    const widthChanged = lastWidth !== 0 && Math.abs(width - lastWidth) > 0.01
    const columnsChanged = lastColumns !== 0 && cols !== lastColumns
    if (
      !list &&
      lastScope === scope &&
      lastView === settings.view &&
      lastWidth &&
      size &&
      cards.length &&
      (!widthChanged || columnsChanged)
    ) {
      reflow(grid)
    }
    lastScope = scope
    lastView = settings.view
    lastWidth = width
    lastColumns = cols
  })

  function open(event: MouseEvent, pin: Pin): void {
    if (event.metaKey || event.ctrlKey || event.shiftKey || selectedIds.size) select(pin, event.shiftKey)
    else if (event.detail > 1) preview(pin)
    else inspect(pin)
  }

  function move(event: PointerEvent & { currentTarget: HTMLButtonElement }, card: CardItem): void {
    if (!drag) return
    const target = event.currentTarget
    const x = Math.max(0, Math.min(width - layout.size, drag.startX + event.clientX - drag.clientX))
    const y = Math.max(0, drag.startY + event.clientY - drag.clientY)
    drag.x = x
    drag.y = y
    if (event.type === 'pointerup') {
      target.releasePointerCapture(event.pointerId)
      const tile = target.closest<HTMLElement>('.tile')
      drag = null
      settle(tile)
      change([card.pin.id], { position: { x: x / Math.max(1, width - layout.size), y: y / layout.size } })
    }
  }

  function nudge(event: KeyboardEvent, card: CardItem): void {
    const deltas: Record<string, [number, number]> = {
      ArrowLeft: [-16, 0],
      ArrowUp: [0, -16],
      ArrowRight: [16, 0],
      ArrowDown: [0, 16],
    }
    const delta = deltas[event.key]
    if (!delta) return
    event.preventDefault()
    change([card.pin.id], {
      position: {
        x: Math.min(1, Math.max(0, (card.x + delta[0]) / Math.max(1, width - layout.size))),
        y: Math.max(0, (card.y + delta[1]) / layout.size),
      },
    })
  }
</script>

{#snippet controls(pin: Pin, chosen: boolean)}
  <button class={['tick', { chosen }]} data-tip={chosen ? 'Deselect' : 'Select'} aria-label={`Select ${pin.title}`} aria-pressed={chosen}
    onclick={(e) => select(pin, e.shiftKey)}>
    {#if chosen}<Check size={14} strokeWidth={3} />{:else}<Circle size={19} />{/if}
  </button>
  {#if !pin.deleted}
    <button class={['star', { favorite: pin.favorite }]} data-tip={pin.favorite ? 'Unfavorite' : 'Favorite'} aria-pressed={pin.favorite}
      aria-label={pin.favorite ? `Unfavorite ${pin.title}` : `Favorite ${pin.title}`}
      onclick={e => { pop(e.currentTarget); change([pin.id], { favorite: !pin.favorite }) }}>
      <Star size={13} fill={pin.favorite ? 'currentColor' : 'none'} />
    </button>
  {:else}
    <button class="star restore" data-tip="Restore" aria-label={`Restore ${pin.title}`} onclick={() => change([pin.id], { deleted: false })}>
      <Undo2 size={14} />
    </button>
  {/if}
  <button class="expand" data-tip="Expand" aria-label={`Expand ${pin.title}`} onclick={() => preview(pin)}>
    <Maximize2 size={14} />
  </button>
  <a class="original" data-tip="Open link" href={pin.url} target="_blank" rel="noreferrer" aria-label={`Open ${pin.title} on ${pin.source}`}>
    <ArrowUpRight size={16} />
  </a>
{/snippet}

<div bind:this={grid} bind:clientWidth={width} class={['gallery', { list, selecting: selectedIds.size > 0 }]}
  style:height={list ? 'auto' : `${layout.height}px`}>
  {#if list}
    {#each pins as pin, i (pin.id)}
      {#if settings.view === 'Timeline' && (!i || day(pin.date) !== day(pins[i-1].date))}
        <h2>{day(pin.date)}</h2>
      {/if}
      {const chosen = $derived(selectedIds.has(pin.id))}
      {const broken = $derived(!pending.includes(pin.id) && isPinUnavailable(pin))}
      <article class={['row', { active: current === pin.id, selected: chosen, unavailable: broken, 'previewing-source': previewing === pin.id }]} {@attach reveal(i)}>
        <button class="item" onclick={e => open(e, pin)}
          onkeydown={e => { if (e.key === ' ') { e.preventDefault(); e.stopPropagation(); preview(pin) } }}>
          <span class="thumb" data-pin-thumb={pin.id}><Artwork {pin} hidden={!settings.previews} onUnavailable={() => unavailable?.(pin)} /></span>
          <span class="row-text"><b>{pin.title}</b><span><Source source={pin.source} size={13} />{pin.source} · {timeAgo(pin.date)}{#if broken}<em class="row-status">Unavailable</em>{/if}</span></span>
          <span class="row-tags">{pin.tags.join(' · ')}</span>
        </button>
        {@render controls(pin, chosen)}
      </article>
    {/each}
  {:else if width}
    {#each layout.cards as card, i (card.pin.id)}
      {const pin = $derived(card.pin)}
      {const moving = $derived(drag?.id === pin.id)}
      {const chosen = $derived(selectedIds.has(pin.id))}
      {const broken = $derived(!pending.includes(pin.id) && isPinUnavailable(pin))}
      <article data-layout class={['tile', { moving, active: current === pin.id, selected: chosen,
        captioned: card.captionHeight > 0, unavailable: broken, 'previewing-source': previewing === pin.id }]} style:width={`${layout.size}px`}
        style:contain-intrinsic-height={`${card.imageHeight + card.captionHeight}px`}
        style:left={`${moving && drag ? drag.x : card.x}px`} style:top={`${moving && drag ? drag.y : card.y}px`}>
        {#key scope}
        <div class="inside" {@attach reveal(i)}>
          <button class="item" onclick={e => open(e, pin)} aria-label={`Inspect ${pin.title}`}
            onkeydown={e => { if (e.key === ' ') { e.preventDefault(); e.stopPropagation(); preview(pin) } }}>
            <span class="image" data-pin-thumb={pin.id} style:height={`${card.imageHeight}px`}>
              <Artwork {pin} hidden={!settings.previews} eager={i < 21}
                boxRatio={card.imageHeight / layout.size}
                onRatio={r => { if (Math.abs((ratios[pin.id] || 0) - r) > 0.01) ratios[pin.id] = r }}
                onUnavailable={() => unavailable?.(pin)} />
              {#if !card.captionHeight && pin.source !== 'GitHub'}
                <span class="overlay"><span><Source source={pin.source} size={15} />{pin.source}</span><b>{pin.title}</b></span>
              {/if}
            </span>
            {#if settings.titles}
              <span class="title"><b>{pin.title}</b><span><Source source={pin.source} size={12} />{new URL(pin.url).hostname.replace(/^www\./,'')}</span></span>
            {/if}
            {#if settings.summary && (pin.description || pin.note)}
              <span class="summary"><span>{pin.description || pin.note}</span></span>
            {/if}
            {#if settings.tags && pin.tags.length}
              <span class="tags">{#each pin.tags as tag}<span>#{tag}</span>{/each}</span>
            {/if}
          </button>
          {@render controls(pin, chosen)}
          {#if pending.includes(pin.id)}<span class="loading">Fetching preview…</span>
          {:else if broken}<span class="status-badge">Unavailable</span>{/if}
          {#if canvas}
            <button class="handle" data-tip="Move" aria-label={`Move ${pin.title} with arrow keys or drag`}
              onpointerdown={(e) => {
                e.currentTarget.setPointerCapture(e.pointerId)
                drag = { id: pin.id, clientX: e.clientX, clientY: e.clientY, startX: card.x, startY: card.y, x: card.x, y: card.y }
              }}
              onpointermove={e => { if (moving) move(e, card) }}
              onpointerup={e => { if (moving) move(e, card) }}
              onpointercancel={e => { settle(e.currentTarget.closest<HTMLElement>('.tile')); drag = null }} onkeydown={e => nudge(e, card)}>
              <Grip size={16} />
            </button>
          {/if}
        </div>
        {/key}
      </article>
    {/each}
  {/if}
</div>

<style>
  .gallery { position: relative; width: 100%; isolation: isolate }
  .tile { position: absolute; top: 0; left: 0; border-radius: 10px; overflow: hidden; background: var(--tile-bg);
    /* cardLayout supplies the full height even when the browser skips the contents. */
    content-visibility: auto;
    container-type: inline-size; container-name: tile;
    box-shadow: 0 0 0 1px var(--tile-ring); transition: box-shadow .2s, background-color .18s }
  .captioned { background: var(--elevated); box-shadow: var(--tile-captioned-shadow) }
  .tile:hover, .tile:focus-within { z-index: 1; box-shadow: var(--tile-shadow-hover) }
  .tile.moving { z-index: 4; box-shadow: var(--shadow); transform: scale(1.035) }
  article:is(.selected,.active,.active:hover,.selected:hover) { outline: 3px solid var(--accent); outline-offset: -3px;
    box-shadow: 0 0 0 2px var(--canvas), 0 3px 14px var(--accent-ring) }
  article:is(.selected,.active)::after { content: ''; position: absolute; inset: 0; border: 3px solid var(--accent);
    border-radius: inherit; pointer-events: none }
  .item { width: 100%; display: block; text-align: left; border-radius: inherit }
  .image { display: block; position: relative; overflow: hidden }
  .image :global(img.subject) { transition: transform .32s cubic-bezier(.22,.71,.25,1) }
  @media (hover: hover) { .tile:not(.selected):hover .image :global(img.subject) { transform: scale(1.025) } }
  .overlay { display: flex; flex-direction: column; position: absolute; inset: auto 0 0; z-index: 1;
    padding: 42px 40px 12px 13px; color: white; opacity: 0; transform: translateY(5px); transition: .22s;
    background: linear-gradient(transparent, #000a); gap: 4px; pointer-events: none }
  article:hover .overlay, .item:focus-visible .overlay { transform: none; opacity: 1 }
  .overlay span, .title span, .row-text span { display: flex; align-items: center; gap: 6px; font-size: var(--text-sm); opacity: .9 }
  .title { display: grid; height: 54px; padding: 9px 12px; gap: 4px; font-size: var(--text-base) }
  .title span, .row-text span { color: var(--muted) }
  b, .title span, .row-tags { display: block; white-space: nowrap; overflow: hidden; text-overflow: ellipsis; min-width: 0 }
  .title span :global(.source-icon) { margin-right: 6px; vertical-align: -2px }
  .summary { display: block; padding: 6px 12px; height: 50px; font-size: var(--text-base); color: var(--muted) }
  .summary span { display: -webkit-box; -webkit-line-clamp: 2; line-clamp: 2; -webkit-box-orient: vertical; overflow: hidden }
  .tags { padding: 0 12px; overflow: hidden; display: flex; align-items: center; gap: 9px; height: 32px;
    font-size: var(--text-sm); color: var(--muted); white-space: nowrap }
  article :is(.star,.original,.expand,.tick,.handle,.loading) {
    display: grid; place-items: center; position: absolute; width: 28px; height: 28px; opacity: 0;
    background: var(--control-bg); backdrop-filter: blur(14px) saturate(1.4); box-shadow: 0 2px 8px rgb(0 0 0 / 0.28), inset 0 0 0 1px var(--control-ring);
    border-radius: 50%; color: var(--control-ink); transition: opacity .15s, scale .16s, background-color .16s; z-index: 2;
  }
  .tile .star { top: 8px; left: 8px }
  .tile .expand { top: 8px; right: 8px }
  .tile .original { right: 8px; bottom: 8px }
  .tile .tick { top: 8px; right: 41px }
  .tile .loading { opacity: 1; width: auto; border-radius: 6px; font-size: var(--text-sm); left: 9px; bottom: 9px; padding: 0 7px }
  .tile.unavailable .image { opacity: .9 }
  .status-badge { position: absolute; left: 8px; bottom: 8px; padding: 2px 7px; border-radius: 6px;
    font-size: var(--text-xs); font-weight: var(--weight-semibold); background: rgb(20 20 23 / 0.78); color: #f7f7f9;
    backdrop-filter: blur(10px); box-shadow: inset 0 0 0 1px rgb(255 255 255 / 0.16); pointer-events: none; z-index: 1; transition: opacity .15s }
  article:hover .status-badge, .tile:focus-within .status-badge { opacity: 0 }
  .row-status { font-style: normal; font-size: var(--text-xs); font-weight: var(--weight-semibold); padding: 1px 6px;
    border-radius: 99px; background: var(--panel); color: var(--muted); margin-left: 2px }
  .row.unavailable .thumb { opacity: .78 }
  .tile.previewing-source .image > :global(:not(.framed)) { opacity: 0 }
  .tile.previewing-source .image :global(.media.framed .subject) { opacity: 0 }
  .row.previewing-source .thumb { opacity: 0 }
  .tile .handle { top: 8px; left: calc(50% - 14px); opacity: .88; cursor: grab; touch-action: none }
  .tile.moving .handle { cursor: grabbing }
  .tile .favorite { height: 22px; width: 22px; opacity: 1; color: #ffd84d; background: var(--control-bg);
    backdrop-filter: blur(14px) saturate(1.4); box-shadow: 0 2px 6px rgb(0 0 0 / 0.28), inset 0 0 0 1px var(--control-ring) }
  .tile .favorite::before, .tile .tick::before { position: absolute; inset: -4px; content: '' }
  .tile .favorite :global(svg) { stroke-width: 1.1px }
  article:is(:hover,:focus-within) :is(.star,.original,.expand,.tick), article .restore, .selecting .tick { opacity: 1 }
  article :is(.star,.original,.expand,.tick):hover { scale: 1.1; background: var(--control-hover) }
  .selecting .tile .tick { right: auto; left: 8px; height: 23px; width: 23px }
  .selecting .tile .star { display: none }
  article .tick.chosen { background: var(--accent); color: var(--accent-ink); border: 1px solid var(--canvas) }
  .row { position: relative; border-bottom: 1px solid var(--line); border-radius: 7px }
  .row:hover { background: var(--panel-subtle) }
  .row .item { display: flex; align-items: center; gap: 14px; padding: 10px 120px 10px 40px }
  .thumb { width: 60px; height: 52px; border-radius: 6px; flex-shrink: 0; overflow: hidden }
  .row-text { display: grid; min-width: 0; gap: 5px; flex: 1 }
  .row-tags { color: var(--muted); max-width: 32%; font-size: var(--text-sm) }
  .row :is(.tick,.star,.original,.expand) { top: calc(50% - 14px); background: none; box-shadow: none; backdrop-filter: none; color: var(--muted); opacity: .78 }
  .row :is(.tick,.star,.original,.expand):hover { background: var(--panel-hover); color: var(--ink) }
  .row .tick { left: 5px }
  .row .star { right: 80px }
  .row .favorite { color: #eca90e; opacity: 1 }
  .row .expand { right: 44px }
  .row .original { right: 8px }
  h2 { margin: 22px 0 7px 6px; color: var(--muted); font-size: var(--text-base); font-weight: var(--weight-semibold) }
  h2:first-child { margin-top: 5px }
  @container tile (width < 175px) {
    .tile :is(.star,.original,.expand,.tick,.handle) { width: 24px; height: 24px }
    .tile .star { top: 6px; left: 6px }
    .tile .expand { top: 6px; right: 6px }
    .tile .tick { top: 6px; right: 34px }
    .tile .original { right: 6px; bottom: 6px }
    .tile .handle { top: 6px; left: calc(50% - 12px) }
    .tile .favorite { width: 19px; height: 19px }
    .status-badge { left: 6px; bottom: 6px; font-size: 10.5px; padding: 2px 6px }
    .selecting .tile .tick { right: auto; left: 6px; width: 22px; height: 22px }
    .overlay { padding: 34px 34px 9px 9px; gap: 2px; font-size: 12px }
    .overlay span { font-size: 11px; gap: 4px }
    .title { padding: 8px 9px; font-size: 12px }
    .summary { padding: 5px 9px; font-size: 12px }
    .tags { padding: 0 9px; gap: 6px; font-size: 11px }
  }
  @container tile (width < 130px) {
    .tile :is(.star,.original,.expand,.tick,.handle) { width: 22px; height: 22px }
    .tile .star { top: 5px; left: 5px }
    .tile .expand { top: 5px; right: 5px }
    .tile .tick { top: 5px; right: 30px }
    .tile .original { right: 5px; bottom: 5px }
    .tile .handle { top: 5px; left: calc(50% - 11px) }
    .tile .favorite { width: 17px; height: 17px }
    .status-badge { left: 5px; bottom: 5px; font-size: 10px; padding: 1px 5px }
    .selecting .tile .tick { right: auto; left: 5px; width: 20px; height: 20px }
    .overlay { padding: 26px 30px 7px 7px; font-size: 11px }
    .overlay span { display: none }
    .title { padding: 7px 8px; font-size: 11.5px }
    .summary { padding: 4px 8px; font-size: 11.5px }
    .tags { padding: 0 8px; gap: 5px; font-size: 10.5px }
  }
  @media (hover: none) {
    .tile .tick:not(.chosen) { right: 7px; top: 7px; width: 24px; height: 24px; opacity: .72; background: var(--control-bg) }
    .tile .expand, .tile .original, .tile .overlay { display: none }
    .tile .star:not(.favorite,.restore) { display: none }
  }
  @media (max-width: 700px) {
    .row .item { padding-right: 44px; gap: 9px }
    .row .expand, .row .original, .row-tags { display: none }
    .row .star { right: 7px }
    .tile { border-radius: 8px }
  }
</style>
