import { animate, animateLayout, flushLayoutSnapshots } from 'motion'
import { tick } from 'svelte'

const reduced = () => matchMedia('(prefers-reduced-motion: reduce)').matches
const ease = [0.2, 0.75, 0.25, 1]

export const appear = (kind = 'popover') => node => {
  if (reduced()) return
  const frames = {
    inspector: { x: [28, 0] },
    toolbar: { y: [20, 0], scale: [.95, 1] },
    popover: { y: [-4, 0], scale: [.97, 1] },
    preview: { scale: [.89, 1] },
    dialog: { y: [8, 0], scale: [.96, 1] },
    sidebar: { x: [-18, 0] },
  }[kind]
  const controls = animate(node, { opacity: [0, 1], ...frames },
    { duration: kind === 'preview' ? .32 : .22, ease })
  return () => controls.cancel()
}

// Measure before Svelte reconciles the keyed cards, then animate their new bounds.
export function reflow(container) {
  if (!container || reduced()) return
  animateLayout(container, () => tick(), { duration: .32, ease })
  flushLayoutSnapshots()
}

export const reveal = index => node => {
  if (reduced() || index > 24) return
  const controls = animate(node, { opacity: [0, 1], y: [8, 0] },
    { duration: .26, delay: Math.min(index, 10) * .018, ease })
  return () => controls.cancel()
}
