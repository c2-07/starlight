<script>
  import { ArrowUpRight, ChevronLeft, ChevronRight, X } from './icons.js'
  import Artwork from './Artwork.svelte'
  import { appear } from './motion.js'
  import { thumbnailImage } from './github.js'

  let { pin, close, previous, next } = $props()
  let image = $derived(thumbnailImage(pin))
  function show(node) {
    node.showModal()
    return () => node.close()
  }
</script>

<dialog {@attach show} oncancel={close} aria-label={`Preview ${pin.title}`}>
  {#key pin.id}
    {#if image}<img class="backdrop" src={image} alt="" referrerpolicy="no-referrer" />{/if}
    <button class="stage" aria-label="Dismiss preview" onclick={close}>
      <span {@attach appear('preview')}><Artwork {pin} full /></span>
    </button>
    <a href={pin.url} target="_blank" rel="noreferrer">{pin.title}<ArrowUpRight size={16} /></a>
  {/key}
  <button class="icon close" aria-label="Close preview" onclick={close}><X size={20} /></button>
  {#if previous}<button class="icon prev" aria-label="Previous pin" onclick={previous}><ChevronLeft /></button>{/if}
  {#if next}<button class="icon next" aria-label="Next pin" onclick={next}><ChevronRight /></button>{/if}
</dialog>

<style>
  dialog { border: 0; padding: 0; margin: 0; max-height: none; max-width: none; width: 100%; height: 100%;
    background: #323337; color: white; overflow: hidden; isolation: isolate }
  .backdrop { z-index: -1; position: absolute; width: 110%; height: 110%; inset: -5%;
    object-fit: cover; filter: blur(85px) brightness(.72) saturate(.8); transform: scale(1.3) }
  .stage { display: grid; place-items: center; width: 100%; height: 100%; cursor: zoom-out }
  .stage span { overflow: hidden; border-radius: 11px; filter: drop-shadow(0 19px 26px #0006) }
  .icon, a { position: absolute; background: #17171940; color: white; backdrop-filter: blur(18px); border-radius: 30px }
  .icon { width: 40px; height: 40px }
  .icon:hover, a:hover { background: #17171980 }
  .close { top: 18px; right: 18px }
  .prev, .next { top: calc(50% - 20px) }
  .prev { left: 18px }
  .next { right: 18px }
  a { display: flex; gap: 9px; align-items: center; padding: 10px 16px; font-weight: 520; font-size: 13px;
    left: 50%; bottom: 23px; transform: translateX(-50%); width: max-content; max-width: 70%; overflow-wrap: anywhere }
  @media (max-width: 700px) {
    .prev,.next { top: auto; bottom: 20px }
    a { max-width: calc(100% - 144px); bottom: 20px }
  }
</style>
