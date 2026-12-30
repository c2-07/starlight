<script lang="ts">
  import { animate } from 'motion'
  import { untrack } from 'svelte'
  import type { Attachment } from 'svelte/attachments'
  import { ArrowUpRight, ChevronLeft, ChevronRight, X } from './icons.ts'
  import Artwork from './Artwork.svelte'
  import { exitEase, findPinRect, isReducedMotion, quickLookEnter, quickLookExit, springs } from './motion.ts'
  import type { RectSnapshot } from './motion.ts'
  import { thumbnailImage } from './github.ts'
  import type { Pin } from './types.ts'

  let {
    pin,
    origin = null,
    close,
    previous,
    next,
  }: {
    pin: Pin
    origin?: RectSnapshot | null
    close: () => void
    previous: (() => void) | null
    next: (() => void) | null
  } = $props()

  let dialogEl = $state<HTMLDialogElement | undefined>()
  let frameEl = $state<HTMLSpanElement | undefined>()
  let backdropEl = $state<HTMLImageElement | undefined>()
  let closing = false
  let hasEntered = false
  let stepDir = 0
  let lastId = untrack(() => pin.id)
  let image = $derived(thumbnailImage(pin))

  const show: Attachment<HTMLDialogElement> = (node) => {
    node.showModal()
    if (!isReducedMotion()) {
      animate(node, { opacity: [0, 1] }, { duration: 0.2, ease: exitEase })
    }
    return () => {
      if (node.open) node.close()
    }
  }

  $effect(() => {
    const id = pin.id
    const el = frameEl
    if (!el) return
    if (!hasEntered) {
      hasEntered = true
      quickLookEnter(el, origin)
      lastId = id
      return
    }
    if (lastId !== id) {
      lastId = id
      const dir = stepDir
      stepDir = 0
      if (!isReducedMotion()) {
        if (dir) {
          animate(el, { x: [dir * 32, 0], opacity: [0.45, 1] }, springs.snappy)
        } else {
          animate(el, { scale: [0.96, 1], opacity: [0.55, 1] }, springs.snappy)
        }
      }
    }
  })

  function step(dir: -1 | 1, fn: () => void): void {
    stepDir = dir
    fn()
  }

  async function dismiss(): Promise<void> {
    if (closing) return
    closing = true
    if (dialogEl) dialogEl.style.pointerEvents = 'none'
    const target = findPinRect(pin.id)
    if (backdropEl && !isReducedMotion()) {
      animate(backdropEl, { opacity: 0 }, { duration: 0.18, ease: exitEase })
    }
    await Promise.all([
      quickLookExit(frameEl ?? null, target),
      dialogEl && !isReducedMotion()
        ? animate(dialogEl, { opacity: [1, 0] }, { duration: 0.2, ease: exitEase }).finished
        : Promise.resolve(),
    ])
    close()
  }
</script>

<dialog bind:this={dialogEl} {@attach show}
  oncancel={e => { e.preventDefault(); dismiss() }}
  aria-label={`Preview ${pin.title}`}>
  {#key pin.id}
    {#if image}<img bind:this={backdropEl} class="backdrop" src={image} alt="" referrerpolicy="no-referrer" />{/if}
    <button class="stage" aria-label="Dismiss preview" onclick={dismiss}>
      <span class="frame" bind:this={frameEl}><Artwork {pin} full /></span>
    </button>
    <a href={pin.url} target="_blank" rel="noreferrer">{pin.title}<ArrowUpRight size={16} /></a>
  {/key}
  <button class="icon close" data-tip="Close" aria-label="Close preview" onclick={dismiss}><X size={20} /></button>
  {#if previous}<button class="icon prev" data-tip="Previous" aria-label="Previous pin" onclick={() => step(-1, previous)}><ChevronLeft /></button>{/if}
  {#if next}<button class="icon next" data-tip="Next" aria-label="Next pin" onclick={() => step(1, next)}><ChevronRight /></button>{/if}
</dialog>

<style>
  dialog { border: 0; padding: 0; margin: 0; max-height: none; max-width: none; width: 100%; height: 100%;
    background: #1b1b1e; color: white; overflow: hidden; isolation: isolate }
  .backdrop { z-index: -1; position: absolute; width: 110%; height: 110%; inset: -5%;
    object-fit: cover; filter: blur(85px) brightness(.68) saturate(.85); transform: scale(1.3) }
  .stage { display: grid; place-items: center; width: 100%; height: 100%; cursor: zoom-out }
  .frame { display: block; overflow: hidden; border-radius: 12px; will-change: transform, opacity;
    filter: drop-shadow(0 22px 34px rgb(0 0 0 / 0.5)) }
  .icon, a { position: absolute; background: rgb(20 20 23 / 0.64); color: #f7f7f9;
    backdrop-filter: blur(18px) saturate(1.3); border-radius: 30px;
    box-shadow: inset 0 0 0 1px rgb(255 255 255 / 0.18), 0 4px 14px rgb(0 0 0 / 0.25) }
  .icon { width: 40px; height: 40px }
  .icon:hover, a:hover { background: rgb(20 20 23 / 0.85) }
  .close { top: 18px; right: 18px }
  .prev, .next { top: calc(50% - 20px) }
  .prev { left: 18px }
  .next { right: 18px }
  a { display: flex; gap: 9px; align-items: center; padding: 10px 16px; font-weight: var(--weight-medium);
    font-size: var(--text-base); left: 50%; bottom: 23px; transform: translateX(-50%); width: max-content;
    max-width: 70%; overflow-wrap: anywhere }
  @media (max-width: 700px) {
    .prev, .next { top: auto; bottom: 20px }
    a { max-width: calc(100% - 144px); bottom: 20px }
  }
</style>
