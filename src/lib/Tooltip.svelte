<script lang="ts">
  import { animate } from 'motion'
  import { onMount, tick } from 'svelte'
  import { isReducedMotion, springs } from './motion.ts'

  const SHOW_DELAY = 420
  const WARM_DELAY = 40
  const FOCUS_DELAY = 180
  const LEAVE_GRACE = 80
  const WARM_WINDOW = 300
  const GAP = 8
  const EDGE = 8

  let el = $state<HTMLDivElement | undefined>()
  let text = $state('')
  let visible = $state(false)
  let topLayer = $state(false)

  let activeTarget: HTMLElement | null = null
  let pendingTarget: HTMLElement | null = null
  let showTimer: ReturnType<typeof setTimeout> | undefined
  let hideTimer: ReturnType<typeof setTimeout> | undefined
  let anim: ReturnType<typeof animate> | null = null
  let lastClosedAt = 0
  let showGen = 0

  function clearTimers(): void {
    clearTimeout(showTimer)
    clearTimeout(hideTimer)
    showTimer = undefined
    hideTimer = undefined
  }

  function safeShowPopover(node: HTMLDivElement): void {
    if (!topLayer || typeof node.showPopover !== 'function') return
    try {
      if (!node.matches(':popover-open')) node.showPopover()
    } catch {
      /* Ignore popover state race conditions. */
    }
  }

  function safeHidePopover(node: HTMLDivElement): void {
    if (!topLayer || typeof node.hidePopover !== 'function') return
    try {
      if (node.matches(':popover-open')) node.hidePopover()
    } catch {
      /* Ignore popover state race conditions. */
    }
  }

  function hide(recordWarm = false): void {
    clearTimers()
    showGen++
    anim?.cancel()
    anim = null
    if (visible && recordWarm) lastClosedAt = Date.now()
    activeTarget = null
    pendingTarget = null
    visible = false
    if (el) safeHidePopover(el)
  }

  async function reveal(target: HTMLElement): Promise<void> {
    if (!el || !target.isConnected) return
    const label = target.getAttribute('data-tip')?.trim()
    if (!label) return

    const rect = target.getBoundingClientRect()
    if (rect.width <= 0 && rect.height <= 0) return

    const gen = ++showGen
    activeTarget = target
    pendingTarget = null
    text = label
    visible = true
    safeShowPopover(el)
    await tick()
    if (gen !== showGen || !el || !target.isConnected) return

    const fresh = target.getBoundingClientRect()
    const tipRect = el.getBoundingClientRect()
    const tipW = tipRect.width || el.offsetWidth
    const tipH = tipRect.height || el.offsetHeight

    let top = fresh.top - tipH - GAP
    let flipped = false
    if (top < EDGE) {
      top = fresh.bottom + GAP
      flipped = true
    }
    const maxLeft = Math.max(EDGE, window.innerWidth - tipW - EDGE)
    const left = Math.min(maxLeft, Math.max(EDGE, fresh.left + fresh.width / 2 - tipW / 2))

    el.style.left = `${Math.round(left)}px`
    el.style.top = `${Math.round(top)}px`

    anim?.cancel()
    if (isReducedMotion()) {
      el.style.opacity = '1'
      el.style.transform = ''
      return
    }
    anim = animate(
      el,
      { opacity: [0, 1], y: [flipped ? -4 : 4, 0], scale: [0.95, 1] },
      springs.snappy,
    )
  }

  function schedule(target: HTMLElement, delay: number): void {
    clearTimers()
    pendingTarget = target
    showTimer = setTimeout(() => {
      showTimer = undefined
      reveal(target)
    }, delay)
  }

  function findTipTarget(node: EventTarget | null): HTMLElement | null {
    if (!(node instanceof Element)) return null
    const found = node.closest<HTMLElement>('[data-tip]')
    if (!found || !found.getAttribute('data-tip')?.trim()) return null
    return found
  }

  onMount(() => {
    topLayer = typeof HTMLElement !== 'undefined' && 'showPopover' in HTMLElement.prototype

    const onPointerOver = (e: PointerEvent): void => {
      if (e.pointerType === 'touch') return
      const target = findTipTarget(e.target)
      if (!target) return
      if (target === activeTarget && visible) {
        clearTimeout(hideTimer)
        hideTimer = undefined
        return
      }
      if (target === pendingTarget) return
      const warm = visible || Date.now() - lastClosedAt < WARM_WINDOW
      schedule(target, warm ? WARM_DELAY : SHOW_DELAY)
    }

    const onPointerOut = (e: PointerEvent): void => {
      if (e.pointerType === 'touch') return
      const target = findTipTarget(e.target)
      if (!target) return
      const related = e.relatedTarget
      if (related instanceof Node && target.contains(related)) return
      if (target === pendingTarget) {
        clearTimeout(showTimer)
        showTimer = undefined
        pendingTarget = null
        return
      }
      if (target === activeTarget) {
        clearTimeout(hideTimer)
        hideTimer = setTimeout(() => hide(true), LEAVE_GRACE)
      }
    }

    const onFocusIn = (e: FocusEvent): void => {
      const target = findTipTarget(e.target)
      if (!target) return
      let focusVisible = false
      try {
        focusVisible = target.matches(':focus-visible')
      } catch {
        focusVisible = false
      }
      if (!focusVisible) return
      schedule(target, visible || Date.now() - lastClosedAt < WARM_WINDOW ? WARM_DELAY : FOCUS_DELAY)
    }

    const onFocusOut = (): void => {
      if (activeTarget || pendingTarget) hide(false)
    }

    const onPointerDown = (): void => {
      if (activeTarget || pendingTarget) hide(false)
    }

    const onClick = (): void => {
      if (activeTarget || pendingTarget) hide(false)
    }

    const onScroll = (): void => {
      if (visible || pendingTarget) hide(false)
    }

    const onKeyDown = (e: KeyboardEvent): void => {
      if (e.key === 'Escape' && (visible || pendingTarget)) {
        hide(false)
      }
    }

    document.addEventListener('pointerover', onPointerOver, true)
    document.addEventListener('pointerout', onPointerOut, true)
    document.addEventListener('focusin', onFocusIn, true)
    document.addEventListener('focusout', onFocusOut, true)
    document.addEventListener('pointerdown', onPointerDown, true)
    document.addEventListener('click', onClick, true)
    document.addEventListener('scroll', onScroll, true)
    document.addEventListener('keydown', onKeyDown, true)

    return () => {
      hide(false)
      document.removeEventListener('pointerover', onPointerOver, true)
      document.removeEventListener('pointerout', onPointerOut, true)
      document.removeEventListener('focusin', onFocusIn, true)
      document.removeEventListener('focusout', onFocusOut, true)
      document.removeEventListener('pointerdown', onPointerDown, true)
      document.removeEventListener('click', onClick, true)
      document.removeEventListener('scroll', onScroll, true)
      document.removeEventListener('keydown', onKeyDown, true)
    }
  })
</script>

{#if topLayer}
  <div bind:this={el} class={['tip', { visible }]} popover="manual" role="tooltip" aria-hidden={!visible}>{text}</div>
{:else}
  <div bind:this={el} class={['tip', 'fallback', { visible }]} role="tooltip" aria-hidden={!visible}>{text}</div>
{/if}

<style>
  .tip {
    position: fixed;
    inset: auto;
    margin: 0;
    border: 0;
    padding: 5px 9px;
    border-radius: 7px;
    background: var(--toast-bg);
    color: var(--toast-ink);
    font-family: var(--font-sans);
    font-size: var(--text-xs);
    font-weight: var(--weight-medium);
    line-height: 1.25;
    white-space: nowrap;
    max-width: calc(100vw - 16px);
    overflow: hidden;
    text-overflow: ellipsis;
    pointer-events: none;
    user-select: none;
    box-shadow: 0 4px 14px rgb(0 0 0 / 0.24), inset 0 0 0 1px rgb(255 255 255 / 0.12);
    backdrop-filter: blur(14px) saturate(1.2);
    z-index: 9999;
    will-change: transform, opacity;
  }
  .tip.fallback { display: none }
  .tip.fallback.visible { display: block }
  @media (forced-colors: active) {
    .tip { border: 1px solid ButtonBorder }
  }
</style>
