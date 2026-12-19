<script>
  import {
    X, ArrowUpRight, Copy, Star, Pencil, Trash2, Maximize2, Undo2, FolderPlus, Download, ChevronLeft, Plus, Image as ImageIcon,
  } from './icons.js'
  import { relatedPins } from './library.js'
  import { thumbnailImage, thumbnailRatio } from './github.js'
  import { appear } from './motion.js'
  import Artwork from './Artwork.svelte'
  import Source from './Source.svelte'

  let { pin, library, inspect, close, preview, edit, change, remove, modal, download, notify, navigate, filterTag, pending, thumbnails } = $props()
  let related = $derived(relatedPins(library, pin))
  let expanded = $state(false)
  let palette = $state([])
  let content = $state()
  let groups = $derived(library.collections.filter(group => pin.collections.includes(group.id)))

  $effect(() => {
    const image = thumbnailImage(pin)
    palette = []
    if (!image?.startsWith('/')) return
    const img = new Image()
    img.onload = () => {
      const canvas = document.createElement('canvas')
      canvas.width = 24
      canvas.height = 24
      const ctx = canvas.getContext('2d')
      ctx.drawImage(img, 0, 0, 24, 24)
      const pixels = ctx.getImageData(0, 0, 24, 24).data
      const colors = []
      for (let i = 0; i < pixels.length; i += 4) colors.push([...pixels.slice(i, i + 3)])
      const brightness = ([r,g,b]) => r * .299 + g * .587 + b * .114
      colors.sort((a,b) => brightness(a) - brightness(b))
      palette = [.06,.28,.5,.72,.94].map(t => '#' + colors[Math.floor(t * colors.length)]
        .map(channel => channel.toString(16).padStart(2, '0')).join(''))
    }
    img.src = image
    return () => { img.onload = null }
  })

  async function copy(text) {
    try {
      await navigator.clipboard.writeText(text)
      notify(text.startsWith('#') ? `Copied ${text}` : 'Link copied')
    } catch { notify('Clipboard access is unavailable') }
  }

  function openRelated(item) {
    expanded = false
    content.scrollTop = 0
    inspect(item)
  }
</script>

<aside aria-label="Pin details" {@attach appear('inspector')}>
  <header>
    {#if expanded}
      <button class="icon" aria-label="Back to info" onclick={() => expanded = false}><ChevronLeft size={16} /></button>
      Related pins
    {:else}Info{/if}
    <button class="icon close" aria-label="Close inspector" onclick={close}><X size={16} /></button>
  </header>
  <div class="details" bind:this={content}>
    {#if expanded}
      <p>Shared tags or collections with “{pin.title}”</p>
      <div class="related">
        {#each related as item}
          <button onclick={() => openRelated(item)} title={item.title} style:aspect-ratio={1 / thumbnailRatio(item)}><Artwork pin={item} /></button>
        {/each}
      </div>
    {:else}
      <button class="cover" aria-label="Expand preview" onclick={() => preview(pin)}
        style:aspect-ratio={1 / thumbnailRatio(pin)}><Artwork {pin} eager /></button>
      {#if palette.length}
        <div class="palette">
          {#each palette as color}
            <button style:background={color} title={`Copy ${color}`} aria-label={`Copy ${color}`} onclick={() => copy(color)}></button>
          {/each}
        </div>
      {/if}
      {#if pin.source === 'GitHub' && !pin.deleted}
        <button class="link thumbnail" onclick={thumbnails}><ImageIcon size={14} />Change thumbnail</button>
      {/if}
      {#if related.length && !pin.deleted}
        <h3>Related pins <button class="link" onclick={() => expanded = true}>See all</button></h3>
        <div class="strip">
          {#each related.slice(0,5) as item}
            <button onclick={() => openRelated(item)} title={item.title}><Artwork pin={item} /></button>
          {/each}
        </div>
      {/if}
      <h3>{pin.sample ? 'Example pin' : pin.type} <span>{new Date(pin.date).toLocaleDateString()}</span></h3>
      <h2>{pin.title}</h2>
      {#if pin.note}<p class="note">{pin.note}</p>
      {:else if !pin.deleted}<button class="link add" onclick={() => edit(pin)}><Plus size={13} />Add note</button>{/if}
      {#if pending}<p>Fetching preview…</p>
      {:else if pin.limited}<p>Preview unavailable. You can still open the original link.</p>
      {:else if pin.description}<p>{pin.description}</p>{/if}
      <h3>Source</h3>
      <div class="source">
        <a href={pin.url} target="_blank" rel="noreferrer" title={pin.url}>
          <Source source={pin.source} size={18} /><span>{pin.source}<small>{pin.url.slice(8)}</small></span>
          <ArrowUpRight size={16} />
        </a>
        <button class="icon" aria-label="Copy link" title="Copy link" onclick={() => copy(pin.url)}><Copy size={15} /></button>
      </div>
      <h3>Tags</h3>
      <div class="chips">
        {#each pin.tags as tag}
          <button onclick={() => filterTag(tag)}>#{tag}</button>
        {/each}
        {#if !pin.deleted}<button onclick={() => edit(pin)}><Plus size={13} />Add</button>{/if}
      </div>
      <h3>Collections</h3>
      <div class="chips">
        {#each groups as group}
          <button onclick={() => navigate(group.id)}>{group.name}</button>
        {/each}
        {#if !pin.deleted}<button onclick={() => edit(pin)}><Plus size={13} />Add</button>{/if}
      </div>
    {/if}
  </div>
  <footer>
    <button class="icon" aria-label="Expand" title="Expand" onclick={() => preview(pin)}><Maximize2 size={16} /></button>
    {#if !pin.deleted}
      <button class="icon" aria-label="Edit pin" title="Edit pin" onclick={() => edit(pin)}><Pencil size={16} /></button>
      <button class="icon" aria-label="Add to collections" title="Add to collections" onclick={() => modal({kind:'groups', ids: [pin.id]})}><FolderPlus size={17} /></button>
      <button class="icon" aria-label="Export pin" title="Export pin as JSON" onclick={() => download([pin])}><Download size={17} /></button>
      <button class="icon" aria-label="Toggle favorite" title="Favorite" aria-pressed={pin.favorite}
        onclick={() => change([pin.id], { favorite: !pin.favorite })}>
        <Star size={18} fill={pin.favorite ? '#ffce39' : 'none'} />
      </button>
    {:else}
      <button class="secondary" onclick={() => change([pin.id], { deleted: false })}><Undo2 size={15} />Restore</button>
    {/if}
    <button class="icon" title={pin.deleted ? 'Delete permanently' : 'Move to trash'} aria-label={pin.deleted ? 'Delete permanently' : 'Move to trash'}
      onclick={() => remove([pin.id])}><Trash2 size={17} /></button>
  </footer>
</aside>

<style>
  aside { width: clamp(278px, 21vw, 360px); min-width: 0; display: flex; flex-direction: column; background: white;
    flex: none; border-radius: var(--radius); box-shadow: var(--surface); margin-left: 8px; z-index: 3 }
  header, footer, .source, .source a, h3, .chips, .chips button, .link, .palette { display: flex; align-items: center }
  header { padding: 0 12px 0 16px; min-height: 51px; font-weight: 630; gap: 6px }
  .close { margin-left: auto; background: #f4f4f4 }
  .details { overflow-y: auto; flex: 1; padding: 0 15px 25px; scrollbar-width: thin; overflow-wrap: anywhere }
  .cover, .strip button, .related button { border-radius: 9px; display: block; width: 100%; overflow: hidden }
  .cover { max-height: 39dvh; box-shadow: 0 4px 13px #0001; cursor: zoom-in }
  .palette { position: relative; width: fit-content; padding: 7px 15px; margin: -16px auto 0; gap: 8px;
    background: #ffffffdc; border: 1px solid #fff9; border-radius: 12px; backdrop-filter: blur(16px); box-shadow: 0 3px 12px #0002 }
  .palette button { width: 18px; height: 18px; border-radius: 6px; box-shadow: inset 0 0 0 1px #0001 }
  .palette button:hover { scale: 1.17 }
  .strip { display: grid; grid-template-columns: repeat(5,1fr); gap: 6px }
  .strip button { aspect-ratio: 1 }
  .related { columns: 2; column-gap: 7px }
  .related button { margin-bottom: 7px; break-inside: avoid }
  h3 { text-transform: uppercase; font-size: 10px; letter-spacing: .06em; color: var(--muted); font-weight: 590;
    justify-content: space-between; margin: 21px 0 8px }
  h3 span { font-size: 11px; font-weight: 480 }
  .link { color: var(--muted); font-size: 12px; gap: 3px }
  .link:hover { color: var(--ink) }
  .thumbnail { margin: 13px auto 0; gap: 6px }
  h2 { font-size: 21px; line-height: 1.22; font-weight: 620; margin: 0 0 7px; letter-spacing: -.5px }
  .source { padding: 8px 6px 8px 11px; gap: 3px; border-radius: 10px; border: 1px solid var(--line); box-shadow: 0 2px 5px #00000006 }
  .source a { flex: 1; min-width: 0; gap: 10px; font-size: 13px; font-weight: 560 }
  .source a:hover { color: var(--blue) }
  .source span { flex: 1; min-width: 0 }
  small { display: block; margin-top: 3px; text-overflow: ellipsis; white-space: nowrap; overflow: hidden; color: var(--muted); font-weight: 450 }
  p { color: var(--muted); font-size: 13px; line-height: 1.5 }
  p.note { white-space: pre-wrap; color: #37373a }
  .chips { flex-wrap: wrap; gap: 6px }
  .chips button { background: #f4f4f4; padding: 5px 8px; border-radius: 7px; font-size: 12px; gap: 3px; max-width: 100% }
  .chips button:hover { background: var(--line) }
  footer { justify-content: space-between; gap: 5px; padding: 10px 13px; border-top: 1px solid var(--line); color: #57575b }
  @media (max-width: 980px) {
    aside { position: absolute; inset: 6px 6px 6px auto; width: min(360px, calc(100% - 12px)); box-shadow: var(--shadow); z-index: 6 }
    :global(.picking) .details { padding-bottom: 175px }
  }
</style>
