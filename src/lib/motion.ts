import { animate, animateLayout, flushLayoutSnapshots } from 'motion'
import { tick } from 'svelte'
import type { Attachment } from 'svelte/attachments'
import type { TransitionConfig } from 'svelte/transition'

export type AppearKind = 'inspector' | 'toolbar' | 'popover' | 'preview' | 'dialog' | 'sidebar' | 'toast'
export type ExitKind = 'popover' | 'inspector' | 'toolbar' | 'toast' | 'sidebar' | 'shade'

export interface RectSnapshot {
  left: number
  top: number
  width: number
  height: number
}

export const springs = {
  snappy: { type: 'spring' as const, visualDuration: 0.22, bounce: 0.08 },
  calm: { type: 'spring' as const, visualDuration: 0.3, bounce: 0.04 },
  reflow: { type: 'spring' as const, visualDuration: 0.34, bounce: 0.06 },
  dock: { type: 'spring' as const, visualDuration: 0.32, bounce: 0.1 },
  pop: { type: 'spring' as const, visualDuration: 0.26, bounce: 0.42 },
  settle: { type: 'spring' as const, visualDuration: 0.28, bounce: 0.12 },
}

export const exitEase: [number, number, number, number] = [0.32, 0.72, 0, 1]

export const isReducedMotion = (): boolean =>
  typeof matchMedia !== 'undefined' && matchMedia('(prefers-reduced-motion: reduce)').matches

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
  }[kind]
  const controls = animate(node, config.frames, config.spring)
  return () => controls.cancel()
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

export function findPinRect(id: string): RectSnapshot | null {
  if (typeof document === 'undefined') return null
  const escaped = typeof CSS !== 'undefined' && CSS.escape ? CSS.escape(id) : id.replace(/"/g, '\\"')
  const el =
    document.querySelector<HTMLElement>(`[data-pin-cover="${escaped}"]`) ||
    document.querySelector<HTMLElement>(`[data-pin-thumb="${escaped}"]`)
  if (!el) return null
  const r = el.getBoundingClientRect()
  if (r.width <= 0 || r.height <= 0 || r.bottom <= 0 || r.top >= innerHeight) return null
  return { left: r.left, top: r.top, width: r.width, height: r.height }
}

export function quickLookEnter(frame: HTMLElement, from: RectSnapshot | null): void {
  if (isReducedMotion()) return
  const target = frame.getBoundingClientRect()
  if (!from || target.width <= 0 || target.height <= 0) {
    animate(frame, { opacity: [0, 1], scale: [0.9, 1] }, springs.calm)
    return
  }
  const dx = from.left + from.width / 2 - (target.left + target.width / 2)
  const dy = from.top + from.height / 2 - (target.top + target.height / 2)
  const sx = Math.max(0.12, Math.min(1, Math.min(from.width / target.width, from.height / target.height)))
  animate(frame, { x: [dx, 0], y: [dy, 0], scale: [sx, 1], opacity: [0.85, 1] }, springs.calm)
}

export async function quickLookExit(frame: HTMLElement | null, to: RectSnapshot | null): Promise<void> {
  if (isReducedMotion() || !frame) return
  const current = frame.getBoundingClientRect()
  if (!to || current.width <= 0 || current.height <= 0) {
    await animate(frame, { scale: [1, 0.9], opacity: [1, 0] }, { duration: 0.18, ease: exitEase }).finished
    return
  }
  const dx = to.left + to.width / 2 - (current.left + current.width / 2)
  const dy = to.top + to.height / 2 - (current.top + current.height / 2)
  const sx = Math.max(0.12, Math.min(1, Math.min(to.width / current.width, to.height / current.height)))
  await animate(
    frame,
    { x: [0, dx], y: [0, dy], scale: [1, sx], opacity: [1, 0.2] },
    { duration: 0.2, ease: exitEase },
  ).finished
}
