import { animate, animateLayout, flushLayoutSnapshots } from 'motion'
import { tick } from 'svelte'
import type { Attachment } from 'svelte/attachments'
import type { TransitionConfig } from 'svelte/transition'

export type AppearKind = 'inspector' | 'toolbar' | 'popover' | 'preview' | 'dialog' | 'sidebar' | 'toast' | 'shade'
export type ExitKind = 'popover' | 'inspector' | 'toolbar' | 'toast' | 'sidebar' | 'shade'

export interface RectSnapshot {
  left: number
  top: number
  width: number
  height: number
  radius: number
}

export interface PanelTransitionParams {
  side: 'left' | 'right'
  overlay: boolean
  floating?: boolean
}

export const springs = {
  snappy: { type: 'spring' as const, visualDuration: 0.22, bounce: 0.08 },
  calm: { type: 'spring' as const, visualDuration: 0.3, bounce: 0.04 },
  drawer: { type: 'spring' as const, visualDuration: 0.34, bounce: 0 },
  peekIn: { type: 'spring' as const, visualDuration: 0.28, bounce: 0.04 },
  reflow: { type: 'spring' as const, visualDuration: 0.34, bounce: 0.06 },
  dock: { type: 'spring' as const, visualDuration: 0.32, bounce: 0.1 },
  pop: { type: 'spring' as const, visualDuration: 0.26, bounce: 0.42 },
  settle: { type: 'spring' as const, visualDuration: 0.28, bounce: 0.12 },
  commandIn: { type: 'spring' as const, visualDuration: 0.3, bounce: 0.04 },
  quickLookIn: { type: 'spring' as const, visualDuration: 0.36, bounce: 0.08 },
  quickLookOut: { type: 'spring' as const, visualDuration: 0.28, bounce: 0 },
}

export const exitEase: [number, number, number, number] = [0.32, 0.72, 0, 1]
export const notionEase: [number, number, number, number] = [0.22, 1, 0.36, 1]

export const isReducedMotion = (): boolean =>
  typeof matchMedia !== 'undefined' && matchMedia('(prefers-reduced-motion: reduce)').matches

const panelAnims = new WeakMap<HTMLElement, Array<ReturnType<typeof animate>>>()
const panelGens = new WeakMap<HTMLElement, number>()

function cancelPanelAnims(node: HTMLElement): number {
  const prev = panelAnims.get(node)
  if (prev) {
    for (const a of prev) a.cancel()
    panelAnims.delete(node)
  }
  const nextGen = (panelGens.get(node) ?? 0) + 1
  panelGens.set(node, nextGen)
  return nextGen
}

function clearPanelStyles(node: HTMLElement, inner: HTMLElement | null): void {
  node.style.width = ''
  node.style.paddingLeft = ''
  node.style.overflow = ''
  node.style.minWidth = ''
  node.style.transform = ''
  node.style.pointerEvents = ''
  if (inner) {
    inner.style.transform = ''
    inner.style.opacity = ''
  }
}

export function panelIn(node: HTMLElement, params: PanelTransitionParams): TransitionConfig {
  const { side, overlay, floating = false } = params
  const inner = node.firstElementChild instanceof HTMLElement ? node.firstElementChild : null
  const gen = cancelPanelAnims(node)

  if (isReducedMotion()) {
    clearPanelStyles(node, inner)
    return { duration: 0 }
  }

  node.style.pointerEvents = ''

  if (overlay) {
    node.style.width = ''
    node.style.paddingLeft = ''
    node.style.overflow = ''
    node.style.minWidth = ''
    const startX = side === 'left' ? '-100%' : '104%'
    const anim = animate(node, { x: [startX, '0%'] }, springs.drawer)
    panelAnims.set(node, [anim])
    anim.finished
      .then(() => {
        if (panelGens.get(node) === gen) {
          node.style.transform = ''
          panelAnims.delete(node)
        }
      })
      .catch(() => {})
    return { duration: 360 }
  }

  if (side === 'left') {
    const anims: Array<ReturnType<typeof animate>> = floating
      ? [
          animate(node, { x: [-28, 0] }, springs.peekIn),
          animate(node, { opacity: [0, 1] }, { duration: 0.12, ease: notionEase }),
        ]
      : [animate(node, { x: [-24, 0], opacity: [0, 1] }, { duration: 0.24, ease: notionEase })]
    panelAnims.set(node, anims)
    Promise.all(anims.map((a) => a.finished))
      .then(() => {
        if (panelGens.get(node) === gen) {
          node.style.transform = ''
          node.style.opacity = ''
          panelAnims.delete(node)
        }
      })
      .catch(() => {})
    return { duration: floating ? 280 : 240 }
  }

  const startW = node.style.width ? parseFloat(node.style.width) || 0 : 0
  const startPad = side === 'right' && node.style.paddingLeft ? parseFloat(node.style.paddingLeft) || 0 : 0

  node.style.width = ''
  node.style.paddingLeft = ''
  const targetW = node.getBoundingClientRect().width
  const targetPad = side === 'right' ? parseFloat(getComputedStyle(node).paddingLeft) || 8 : 0

  node.style.overflow = 'hidden'
  node.style.minWidth = '0'

  const anims: Array<ReturnType<typeof animate>> = []
  const outerFrames =
    side === 'right'
      ? { width: [`${startW}px`, `${targetW}px`], paddingLeft: [`${startPad}px`, `${targetPad}px`] }
      : { width: [`${startW}px`, `${targetW}px`] }
  const outerAnim = animate(node, outerFrames, springs.drawer)
  anims.push(outerAnim)

  if (inner) {
    const innerAnim = animate(
      inner,
      { x: [32, 0], opacity: [0, 1] },
      springs.drawer,
    )
    anims.push(innerAnim)
  }

  panelAnims.set(node, anims)
  Promise.all(anims.map((a) => a.finished))
    .then(() => {
      if (panelGens.get(node) === gen) {
        clearPanelStyles(node, inner)
        panelAnims.delete(node)
      }
    })
    .catch(() => {})

  return { duration: 340 }
}

export function panelOut(node: HTMLElement, params: PanelTransitionParams): TransitionConfig {
  const { side, overlay, floating = false } = params
  const inner = node.firstElementChild instanceof HTMLElement ? node.firstElementChild : null
  cancelPanelAnims(node)

  if (isReducedMotion()) {
    clearPanelStyles(node, inner)
    return { duration: 0 }
  }

  node.style.pointerEvents = 'none'

  if (overlay) {
    const endX = side === 'left' ? '-100%' : '104%'
    const anim = animate(node, { x: [endX] }, { duration: 0.25, ease: exitEase })
    panelAnims.set(node, [anim])
    return { duration: 250 }
  }

  if (side === 'left') {
    const endX = floating ? -18 : -24
    const duration = floating ? 0.15 : 0.22
    const anim = animate(node, { x: [0, endX], opacity: [1, 0] }, { duration, ease: exitEase })
    panelAnims.set(node, [anim])
    return { duration: Math.round(duration * 1000) }
  }

  const currentW = node.getBoundingClientRect().width
  const currentPad = side === 'right' ? parseFloat(getComputedStyle(node).paddingLeft) || 0 : 0

  node.style.overflow = 'hidden'
  node.style.minWidth = '0'

  const anims: Array<ReturnType<typeof animate>> = []
  const outerFrames =
    side === 'right'
      ? { width: [`${currentW}px`, '0px'], paddingLeft: [`${currentPad}px`, '0px'] }
      : { width: [`${currentW}px`, '0px'] }
  anims.push(animate(node, outerFrames, { duration: 0.26, ease: exitEase }))

  if (inner) {
    anims.push(
      animate(inner, { x: [0, 32], opacity: [1, 0] }, { duration: 0.22, ease: exitEase }),
    )
  }

  panelAnims.set(node, anims)
  return { duration: 260 }
}

export const appear = (kind: AppearKind = 'popover'): Attachment<HTMLElement> => (node) => {
  if (isReducedMotion()) return
  const config = {
    popover: { frames: { opacity: [0, 1], y: [-6, 0], scale: [0.96, 1] }, spring: springs.snappy },
    toolbar: { frames: { opacity: [0, 1], y: [18, 0], scale: [0.94, 1] }, spring: springs.snappy },
    toast: { frames: { opacity: [0, 1], y: [14, 0], scale: [0.95, 1] }, spring: springs.snappy },
    inspector: { frames: { opacity: [0, 1], x: [32, 0] }, spring: springs.calm },
    dialog: { frames: { opacity: [0, 1], y: [10, 0], scale: [0.96, 1] }, spring: springs.calm },
    sidebar: { frames: { opacity: [0, 1], x: [-20, 0] }, spring: springs.calm },
    preview: { frames: { opacity: [0, 1], scale: [0.9, 1] }, spring: springs.calm },
    shade: { frames: { opacity: [0, 1] }, spring: { duration: 0.22, ease: exitEase } },
  }[kind]
  const controls = animate(node, config.frames, config.spring)
  return () => controls.cancel()
}

export function commandIn(node: HTMLElement): TransitionConfig {
  if (isReducedMotion()) {
    node.style.transform = ''
    node.style.opacity = ''
    return { duration: 0 }
  }
  node.style.opacity = '0'
  node.style.transform = 'translateY(-48px) scale(0.97)'
  const anim = animate(
    node,
    { opacity: [0, 1], y: [-48, 0], scale: [0.97, 1] },
    { ...springs.commandIn, delay: 0.03 },
  )
  anim.finished
    .then(() => {
      node.style.transform = ''
      node.style.opacity = ''
    })
    .catch(() => {})
  return { duration: 330 }
}

export function commandOut(node: HTMLElement): TransitionConfig {
  node.style.pointerEvents = 'none'
  if (isReducedMotion()) return { duration: 0 }
  animate(
    node,
    { opacity: [1, 0], scale: [1, 1.035], y: [0, -14] },
    { duration: 0.18, ease: exitEase },
  )
  return { duration: 180 }
}

export function exit(node: HTMLElement, kind: ExitKind = 'popover'): TransitionConfig {
  node.style.pointerEvents = 'none'
  if (isReducedMotion()) return { duration: 0 }
  const duration = kind === 'inspector' || kind === 'sidebar' ? 190 : 150
  const frames = {
    popover: { opacity: [1, 0], y: [0, -4], scale: [1, 0.96] },
    toolbar: { opacity: [1, 0], y: [0, 14], scale: [1, 0.95] },
    toast: { opacity: [1, 0], y: [0, 10], scale: [1, 0.96] },
    inspector: { opacity: [1, 0], x: [0, 28] },
    sidebar: { opacity: [1, 0], x: [0, -20] },
    shade: { opacity: [1, 0] },
  }[kind]
  animate(node, frames, { duration: duration / 1000, ease: exitEase })
  return { duration }
}

// Measure before Svelte reconciles the keyed cards, then spring them to their new bounds.
export function reflow(container: HTMLElement | undefined): void {
  if (!container || isReducedMotion()) return
  animateLayout(container, () => tick(), springs.reflow)
  flushLayoutSnapshots()
}

export const reveal = (index: number): Attachment<HTMLElement> => (node) => {
  if (isReducedMotion() || index > 28) return
  const controls = animate(
    node,
    { opacity: [0, 1], y: [10, 0], scale: [0.985, 1] },
    {
      type: 'spring',
      visualDuration: 0.24,
      bounce: 0.05,
      delay: Math.min(index, 12) * 0.014,
    },
  )
  return () => controls.cancel()
}

export function pop(node: HTMLElement | null | undefined): void {
  if (!node || isReducedMotion()) return
  animate(node, { scale: [1, 1.32, 0.94, 1] }, springs.pop)
}

export function settle(node: HTMLElement | null | undefined): void {
  if (!node || isReducedMotion()) return
  animate(node, { scale: [1.035, 0.992, 1] }, springs.settle)
}

export function glideX(
  pill: HTMLElement | null | undefined,
  left: number,
  width: number,
  instant = false,
): void {
  if (!pill) return
  pill.style.opacity = width > 0 ? '1' : '0'
  if (instant || isReducedMotion()) {
    pill.style.transform = `translateX(${left}px)`
    pill.style.width = `${width}px`
    return
  }
  animate(pill, { x: left, width }, springs.snappy)
}

export function glideY(
  pill: HTMLElement | null | undefined,
  top: number,
  height: number,
  instant = false,
): void {
  if (!pill) return
  pill.style.opacity = height > 0 ? '1' : '0'
  if (instant || isReducedMotion()) {
    pill.style.transform = `translateY(${top}px)`
    pill.style.height = `${height}px`
    return
  }
  animate(pill, { y: top, height }, springs.snappy)
}

function escapeId(id: string): string {
  return typeof CSS !== 'undefined' && CSS.escape ? CSS.escape(id) : id.replace(/"/g, '\\"')
}

function isRectOnScreen(r: DOMRect): boolean {
  return r.width > 0 && r.height > 0 && r.bottom > 0 && r.top < innerHeight && r.right > 0 && r.left < innerWidth
}

export function findPinRect(id: string): RectSnapshot | null {
  if (typeof document === 'undefined') return null
  const escaped = escapeId(id)
  const cover = document.querySelector<HTMLElement>(`[data-pin-cover="${escaped}"]`)
  if (cover) {
    const r = cover.getBoundingClientRect()
    if (isRectOnScreen(r)) {
      const radius = parseFloat(getComputedStyle(cover).borderRadius) || 10
      return { left: r.left, top: r.top, width: r.width, height: r.height, radius }
    }
  }
  const thumb = document.querySelector<HTMLElement>(`[data-pin-thumb="${escaped}"]`)
  if (!thumb) return null
  const subject = thumb.querySelector<HTMLElement>('.media.framed .subject')
  if (subject) {
    const sr = subject.getBoundingClientRect()
    if (isRectOnScreen(sr)) {
      const radius = parseFloat(getComputedStyle(subject).borderRadius) || 0
      return { left: sr.left, top: sr.top, width: sr.width, height: sr.height, radius }
    }
  }
  const r = thumb.getBoundingClientRect()
  if (!isRectOnScreen(r)) return null
  const host = thumb.closest<HTMLElement>('.tile, .cover, .thumb') || thumb
  const radius = parseFloat(getComputedStyle(host).borderRadius) || 10
  return { left: r.left, top: r.top, width: r.width, height: r.height, radius }
}

export function scrollPinIntoView(id: string): void {
  if (typeof document === 'undefined') return
  const escaped = escapeId(id)
  if (document.querySelector(`[data-pin-cover="${escaped}"]`)) return
  const thumb = document.querySelector<HTMLElement>(`[data-pin-thumb="${escaped}"]`)
  if (thumb) {
    thumb.scrollIntoView({ block: 'nearest', inline: 'nearest' })
  }
}

function quickLookGeometry(from: RectSnapshot, target: DOMRect, targetRadius = 12) {
  const dx = from.left + from.width / 2 - (target.left + target.width / 2)
  const dy = from.top + from.height / 2 - (target.top + target.height / 2)
  const s = Math.max(0.08, Math.min(1.5, Math.max(from.width / target.width, from.height / target.height)))
  const insetX = Math.max(0, (target.width - from.width / s) / 2)
  const insetY = Math.max(0, (target.height - from.height / s) / 2)
  const rFrom = Math.min(Math.min(target.width, target.height) / 2, (from.radius || 0) / s)
  const fromClip = `inset(${insetY.toFixed(2)}px ${insetX.toFixed(2)}px ${insetY.toFixed(2)}px ${insetX.toFixed(2)}px round ${rFrom.toFixed(2)}px)`
  const toClip = `inset(0px 0px 0px 0px round ${targetRadius}px)`
  return { dx, dy, s, fromClip, toClip }
}

export function quickLookEnter(frame: HTMLElement, from: RectSnapshot | null): void {
  if (isReducedMotion()) {
    frame.style.opacity = '1'
    frame.style.transform = ''
    frame.style.clipPath = ''
    return
  }
  const target = frame.getBoundingClientRect()
  if (!from || target.width <= 0 || target.height <= 0) {
    const anim = animate(frame, { opacity: [0, 1], scale: [0.9, 1] }, springs.quickLookIn)
    anim.finished
      .then(() => {
        frame.style.transform = ''
        frame.style.opacity = '1'
      })
      .catch(() => {})
    return
  }
  const { dx, dy, s, fromClip, toClip } = quickLookGeometry(from, target, 12)
  const anim = animate(
    frame,
    { x: [dx, 0], y: [dy, 0], scale: [s, 1], clipPath: [fromClip, toClip], opacity: [0.96, 1] },
    springs.quickLookIn,
  )
  anim.finished
    .then(() => {
      frame.style.clipPath = ''
      frame.style.transform = ''
      frame.style.opacity = '1'
    })
    .catch(() => {})
}

export async function quickLookExit(frame: HTMLElement | null, to: RectSnapshot | null): Promise<void> {
  if (isReducedMotion() || !frame) return
  const current = frame.getBoundingClientRect()
  if (!to || current.width <= 0 || current.height <= 0) {
    await animate(frame, { scale: [1, 0.88], opacity: [1, 0] }, { duration: 0.2, ease: exitEase }).finished
    return
  }
  const { dx, dy, s, fromClip, toClip } = quickLookGeometry(to, current, 12)
  await animate(
    frame,
    { x: [0, dx], y: [0, dy], scale: [1, s], clipPath: [toClip, fromClip], opacity: [1, 0.92] },
    springs.quickLookOut,
  ).finished
}
