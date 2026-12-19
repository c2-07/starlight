<script>
  import { Check, Star, Maximize2, ArrowUpRight, Grip, Undo2, Circle } from './icons.js'
  import Artwork from './Artwork.svelte'
  import Source from './Source.svelte'
  import { timeAgo } from './library.js'
  import { reveal, reflow } from './motion.js'
  import { cardLayout } from './layout.js'

  let { pins, settings, current, selected, pending, select, inspect, preview, change } = $props()
  let grid = $state()
  let width = $state(0)
  let drag = $state(null)
  let list = $derived(['List', 'Timeline'].includes(settings.view))
  let canvas = $derived(settings.view === 'Canvas')
  let layout = $derived(cardLayout(pins, Math.max(280, width), settings))
  let lastView = ''
  let lastWidth = 0
  const day = date => new Date(date).toLocaleDateString(undefined, { dateStyle: 'long' })

  $effect.pre(() => {
    // Include sort, shape, column, caption and filter changes.
    const { size, cards } = layout
    if (!list && lastView === settings.view && lastWidth && size && cards.length) reflow(grid)
    lastView = settings.view
    lastWidth = width
  })

  function open(event, pin) {
    if (event.metaKey || event.ctrlKey || event.shiftKey || selected.length) select(pin, event.shiftKey)
    else if (event.detail > 1) preview(pin)
    else inspect(pin)
  }

  function move(event, card) {
    const target = event.currentTarget
    const x = Math.max(0, Math.min(width - layout.size, drag.startX + event.clientX - drag.clientX))
    const y = Math.max(0, drag.startY + event.clientY - drag.clientY)
    drag.x = x
    drag.y = y
    if (event.type === 'pointerup') {
      target.releasePointerCapture(event.pointerId)
      drag = null
      change([card.pin.id], { position: { x: x / Math.max(1, width - layout.size), y: y / layout.size } })
    }
  }

  function nudge(event, card) {
    const delta = { ArrowLeft: [-16, 0], ArrowUp: [0, -16], ArrowRight: [16, 0], ArrowDown: [0, 16] }[event.key]
    if (!delta) return
    event.preventDefault()
    change([card.pin.id], { position: {
      x: Math.min(1, Math.max(0, (card.x + delta[0]) / Math.max(1, width - layout.size))),
      y: Math.max(0, (card.y + delta[1]) / layout.size),
    } })
  }
</script>

{#snippet controls(pin, chosen)}
  <button class={['tick', { chosen }]} aria-label={`Select ${pin.title}`} aria-pressed={chosen}
    onclick={(e) => select(pin, e.shiftKey)}>
    {#if chosen}<Check size={14} strokeWidth={3} />{:else}<Circle size={19} />{/if}
  </button>
  {#if !pin.deleted}
    <button class={['star', { favorite: pin.favorite }]} aria-pressed={pin.favorite}
      aria-label={pin.favorite ? `Unfavorite ${pin.title}` : `Favorite ${pin.title}`}
      onclick={() => change([pin.id], { favorite: !pin.favorite })}>
      <Star size={13} fill={pin.favorite ? 'currentColor' : 'none'} />
    </button>
  {:else}
    <button class="star restore" aria-label={`Restore ${pin.title}`} onclick={() => change([pin.id], { deleted: false })}>
      <Undo2 size={14} />
    </button>
  {/if}
  <button class="expand" aria-label={`Expand ${pin.title}`} onclick={() => preview(pin)}>
    <Maximize2 size={14} />
  </button>
  <a class="original" href={pin.url} target="_blank" rel="noreferrer" aria-label={`Open ${pin.title} on ${pin.source}`}>
    <ArrowUpRight size={16} />
  </a>
{/snippet}

<div bind:this={grid} bind:clientWidth={width} class={['gallery', { list, selecting: selected.length > 0 }]}
  style:height={list ? 'auto' : `${layout.height}px`}>
  {#if list}
    {#each pins as pin, i (pin.id)}
      {#if settings.view === 'Timeline' && (!i || day(pin.date) !== day(pins[i-1].date))}
        <h2>{day(pin.date)}</h2>
      {/if}
      <article class={['row', { active: current === pin.id, selected: selected.includes(pin.id) }]} {@attach reveal(i)}>
        <button class="item" onclick={e => open(e, pin)}>
          <span class="thumb"><Artwork {pin} hidden={!settings.previews} /></span>
          <span class="row-text"><b>{pin.title}</b><span><Source source={pin.source} size={13} />{pin.source} · {timeAgo(pin.date)}</span></span>
          <span class="row-tags">{pin.tags.join(' · ')}</span>
        </button>
        {@render controls(pin, selected.includes(pin.id))}
      </article>
    {/each}
  {:else if width}
    {#each layout.cards as card, i (card.pin.id)}
      {const pin = $derived(card.pin)}
      {const moving = $derived(drag?.id === pin.id)}
      <article data-layout class={['tile', { moving, active: current === pin.id, selected: selected.includes(pin.id),
        captioned: card.captionHeight > 0 }]} style:width={`${layout.size}px`}
        style:left={`${moving ? drag.x : card.x}px`} style:top={`${moving ? drag.y : card.y}px`}>
        <div class="inside" {@attach reveal(i)}>
          <button class="item" onclick={e => open(e, pin)} aria-label={`Inspect ${pin.title}`}
            onkeydown={e => { if (e.key === ' ') { e.preventDefault(); preview(pin) } }}>
            <span class="image" style:height={`${card.imageHeight}px`}>
              <Artwork {pin} hidden={!settings.previews} eager={i < 12} />
              {#if !card.captionHeight && (pin.source !== 'GitHub' || ['Avatar', 'Social'].includes(pin.githubStyle))}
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
          {@render controls(pin, selected.includes(pin.id))}
          {#if pending.includes(pin.id)}<span class="loading">Fetching preview…</span>{/if}
          {#if canvas}
            <button class="handle" aria-label={`Move ${pin.title} with arrow keys or drag`}
              onpointerdown={(e) => {
                e.currentTarget.setPointerCapture(e.pointerId)
                drag = { id: pin.id, clientX: e.clientX, clientY: e.clientY, startX: card.x, startY: card.y, x: card.x, y: card.y }
              }}
              onpointermove={e => { if (moving) move(e, card) }}
              onpointerup={e => { if (moving) move(e, card) }}
              onpointercancel={() => drag = null} onkeydown={e => nudge(e, card)}>
              <Grip size={16} />
            </button>
          {/if}
        </div>
      </article>
    {/each}
  {/if}
</div>

<style>
  .gallery { position: relative; width: 100%; isolation: isolate }
  .tile { position: absolute; top: 0; left: 0; border-radius: 10px; overflow: hidden; background: #eee;
    box-shadow: 0 0 0 1px #00000007; transition: box-shadow .2s }
  .captioned { background: white; box-shadow: 0 2px 9px #18151210, 0 0 0 1px #0000000b }
  .tile:hover, .tile:focus-within { z-index: 1; box-shadow: 0 5px 16px #191a1a28 }
  .tile.moving { z-index: 4; box-shadow: 0 14px 30px #0003 }
  article:is(.selected,.active,.active:hover,.selected:hover) { outline: 3px solid var(--blue); outline-offset: -3px;
    box-shadow: 0 0 0 2px white, 0 3px 14px #1778eb42 }
  article:is(.selected,.active)::after { content: ''; position: absolute; inset: 0; border: 3px solid var(--blue);
    border-radius: inherit; pointer-events: none }
  .item { width: 100%; display: block; text-align: left; border-radius: inherit }
  .image { display: block; position: relative; overflow: hidden }
  .image :global(img) { transition: transform .32s cubic-bezier(.22,.71,.25,1) }
  @media (hover: hover) { .tile:not(.selected):hover .image :global(img) { transform: scale(1.025) } }
  .overlay { display: flex; flex-direction: column; position: absolute; inset: auto 0 0;
    padding: 42px 40px 12px 13px; color: white; opacity: 0; transform: translateY(5px); transition: .22s;
    background: linear-gradient(transparent, #000a); gap: 4px; pointer-events: none }
  article:hover .overlay, .item:focus-visible .overlay { transform: none; opacity: 1 }
  .overlay span, .title span, .row-text span { display: flex; align-items: center; gap: 6px; font-size: 12px; opacity: .87 }
  .title { display: grid; height: 54px; padding: 9px 12px; gap: 4px; font-size: 13px }
  .title span, .row-text span { color: var(--muted) }
  b, .title span, .row-tags { display: block; white-space: nowrap; overflow: hidden; text-overflow: ellipsis; min-width: 0 }
  .title span :global(.source-icon) { margin-right: 6px; vertical-align: -2px }
  .summary { display: block; padding: 6px 12px; height: 50px; font-size: 13px; color: var(--muted) }
  .summary span { display: -webkit-box; -webkit-line-clamp: 2; line-clamp: 2; -webkit-box-orient: vertical; overflow: hidden }
  .tags { padding: 0 12px; overflow: hidden; display: flex; align-items: center; gap: 9px; height: 32px;
    font-size: 12px; color: var(--muted); white-space: nowrap }
  article :is(.star,.original,.expand,.tick,.handle,.loading) {
    display: grid; place-items: center; position: absolute; width: 28px; height: 28px; opacity: 0;
    background: #ffffffe8; backdrop-filter: blur(12px); box-shadow: 0 1px 5px #1112;
    border-radius: 50%; color: #222; transition: opacity .15s, scale .18s, background .18s; z-index: 1;
  }
  .tile .star { top: 8px; left: 8px }
  .tile .expand { top: 8px; right: 8px }
  .tile .original { right: 8px; bottom: 8px }
  .tile .tick { top: 8px; right: 41px }
  .tile .loading { opacity: 1; width: auto; border-radius: 6px; font-size: 12px; left: 9px; bottom: 9px; padding: 0 7px }
  .tile .handle { top: 8px; left: calc(50% - 14px); opacity: .85; cursor: grab; touch-action: none }
  .tile .favorite { height: 21px; width: 21px; opacity: 1; color: #ffdc54; background: #ffffff47;
    filter: drop-shadow(0 1px 2px #0002) }
  .tile .favorite::before, .tile .tick::before { position: absolute; inset: -4px; content: '' }
  .tile .favorite :global(svg) { stroke-width: 1px; filter: drop-shadow(0 1px 1px #66471245) }
  article:is(:hover,:focus-within) :is(.star,.original,.expand,.tick), article .restore, .selecting .tick { opacity: 1 }
  article :is(.star,.original,.expand,.tick):hover { scale: 1.1; background: white }
  .selecting .tile .tick { right: auto; left: 8px; height: 23px; width: 23px }
  .selecting .tile .star { display: none }
  article .tick.chosen { background: var(--blue); color: white; border: 1px solid white }
  .row { position: relative; border-bottom: 1px solid var(--line); border-radius: 7px }
  .row:hover { background: #17171506 }
  .row .item { display: flex; align-items: center; gap: 14px; padding: 10px 120px 10px 40px }
  .thumb { width: 60px; height: 52px; border-radius: 6px; flex-shrink: 0; overflow: hidden }
  .row-text { display: grid; min-width: 0; gap: 5px; flex: 1 }
  .row-tags { color: var(--muted); max-width: 32%; font-size: 12px }
  .row :is(.tick,.star,.original,.expand) { top: calc(50% - 14px); background: none; box-shadow: none; opacity: .7 }
  .row .tick { left: 5px }
  .row .star { right: 80px }
  .row .favorite { color: #eca90e; opacity: 1 }
  .row .expand { right: 44px }
  .row .original { right: 8px }
  h2 { margin: 22px 0 7px 6px; color: var(--muted); font-size: 13px }
  h2:first-child { margin-top: 5px }
  @media (hover: none) {
    .tile .tick:not(.chosen) { right: 7px; top: 7px; width: 24px; height: 24px; opacity: .62; background: #ffffffa8 }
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
