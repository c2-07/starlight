<script lang="ts">
  import { animate } from 'motion'
  import { untrack } from 'svelte'
  import type { Attachment } from 'svelte/attachments'
  import { ArrowUpRight, ChevronLeft, ChevronRight, X } from './icons.ts'
  import Artwork from './Artwork.svelte'
  import {
    exitEase, findPinRect, isReducedMotion, quickLookEnter, quickLookExit, scrollPinIntoView, springs,
  } from './motion.ts'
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
  let scrimEl = $state<HTMLDivElement | undefined>()
  let frameEl = $state<HTMLSpanElement | undefined>()
  let shadowEl = $state<HTMLSpanElement | undefined>()
  let backdropEl = $state<HTMLImageElement | undefined>()
  let closing = false
  let hasEntered = false
  let stepDir = 0
  let lastId = untrack(() => pin.id)
  let image = $derived(thumbnailImage(pin))

  const show: Attachment<HTMLDialogElement> = (node) => {
    node.showModal()
    node.focus({ preventScroll: true })
    return () => {
      if (node.open) node.close()
    }
  }

  function chromeEls(): HTMLElement[] {
    if (!dialogEl) return []
    return Array.from(dialogEl.querySelectorAll<HTMLElement>('.chrome'))
  }

  $effect(() => {
    const id = pin.id
    const el = frameEl
    if (!el) return
    if (!hasEntered) {
      hasEntered = true
      lastId = id
      let cancelled = false
      const run = async () => {
        if (isReducedMotion()) {
          el.style.opacity = '1'
          if (scrimEl) scrimEl.style.opacity = '1'
          if (backdropEl) backdropEl.style.opacity = '1'
          for (const c of chromeEls()) c.style.opacity = '1'
          return
        }
        el.style.opacity = '0'
        const img = el.querySelector<HTMLImageElement>('img.full')
        if (img && !img.complete) {
          await Promise.race([
            img.decode().catch(() => {}),
            new Promise((r) => setTimeout(r, 90)),
          ])
        }
        if (cancelled || closing) return
        await new Promise((r) => requestAnimationFrame(r))
        if (cancelled || closing || !el.isConnected) return
        if (scrimEl) animate(scrimEl, { opacity: [0, 1] }, { duration: 0.26, ease: exitEase })
        if (backdropEl) animate(backdropEl, { opacity: [0, 1] }, { duration: 0.3, ease: exitEase })
        for (const c of chromeEls()) {
          animate(c, { opacity: [0, 1] }, { duration: 0.2, delay: 0.08, ease: exitEase })
        }
        quickLookEnter(el, origin)
      }
      run()
      return () => {
        cancelled = true
      }
    }
    if (lastId !== id) {
      lastId = id
      const dir = stepDir
      stepDir = 0
      if (!isReducedMotion()) {
        if (dir) {
          animate(el, { x: [dir * 36, 0], opacity: [0.4, 1] }, springs.snappy)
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

  export async function dismiss(): Promise<void> {
    if (closing) return
    closing = true
    if (dialogEl) dialogEl.style.pointerEvents = 'none'
    try {
      let target = findPinRect(pin.id)
      if (!target) {
        scrollPinIntoView(pin.id)
        target = findPinRect(pin.id)
      }
      const jobs: Array<Promise<unknown>> = []
      if (!isReducedMotion()) {
        for (const c of chromeEls()) {
          jobs.push(animate(c, { opacity: 0 }, { duration: 0.11, ease: exitEase }).finished.catch(() => {}))
        }
        if (scrimEl) {
          jobs.push(animate(scrimEl, { opacity: 0 }, { duration: 0.24, ease: exitEase }).finished.catch(() => {}))
        }
        if (backdropEl) {
          jobs.push(animate(backdropEl, { opacity: 0 }, { duration: 0.2, ease: exitEase }).finished.catch(() => {}))
        }
        jobs.push(quickLookExit(frameEl ?? null, target).catch(() => {}))
      }
      await Promise.all(jobs)
    } finally {
      close()
    }
  }
</script>

<dialog bind:this={dialogEl} tabindex="-1" {@attach show}
  oncancel={e => { e.preventDefault(); dismiss() }}
  aria-label={`Preview ${pin.title}`}>
  <div class="scrim" bind:this={scrimEl}></div>
  {#if image}<img bind:this={backdropEl} class="backdrop" src={image} alt="" referrerpolicy="no-referrer" />{/if}
  {#key pin.id}
    <div class="stage" role="presentation" onclick={e => { if (e.target === e.currentTarget) dismiss() }}>
      <span class="frame-shadow" bind:this={shadowEl}>
        <span class="frame" bind:this={frameEl}><Artwork {pin} full /></span>
      </span>
    </div>
  {/key}
  <a class="chrome" href={pin.url} target="_blank" rel="noreferrer">{pin.title}<ArrowUpRight size={16} /></a>
  <button class="icon close chrome" data-tip="Close" aria-label="Close preview" onclick={dismiss}><X size={20} /></button>
  {#if previous}<button class="icon prev chrome" data-tip="Previous" aria-label="Previous pin" onclick={() => step(-1, previous)}><ChevronLeft /></button>{/if}
  {#if next}<button class="icon next chrome" data-tip="Next" aria-label="Next pin" onclick={() => step(1, next)}><ChevronRight /></button>{/if}
</dialog>

<style>
  dialog { border: 0; padding: 0; margin: 0; max-height: none; max-width: none; width: 100%; height: 100%;
    background: transparent; color: white; overflow: hidden; isolation: isolate; outline: none }
  dialog::backdrop { background: transparent }
  .scrim { position: absolute; inset: 0; background: rgb(18 18 22 / 0.88); z-index: -2; opacity: 0; pointer-events: none }
  .backdrop { z-index: -1; position: absolute; width: 110%; height: 110%; inset: -5%; opacity: 0; pointer-events: none;
    object-fit: cover; filter: blur(85px) brightness(.68) saturate(.85); transform: scale(1.3) }
  .stage { display: grid; place-items: center; width: 100%; height: 100%; cursor: zoom-out }
  .frame-shadow { display: block; cursor: default; filter: drop-shadow(0 24px 40px rgb(0 0 0 / 0.52)) }
  .frame { display: block; overflow: hidden; border-radius: 12px; will-change: transform, opacity, clip-path; opacity: 0 }
  .chrome { opacity: 0 }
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
  @media (prefers-reduced-motion: reduce) {
    .scrim, .backdrop, .frame, .chrome { opacity: 1 }
  }
  @media (max-width: 700px) {
    .prev, .next { top: auto; bottom: 20px }
    a { max-width: calc(100% - 144px); bottom: 20px }
  }
</style>
