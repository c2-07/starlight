import { thumbnailRatio } from './github.ts'
import type { CardLayoutResult, CardShape, Pin, Settings } from './types.ts'

export const PORTRAIT_RATIO = 4 / 3
export const SMART_FRAME_THRESHOLD = 1.55
const REFERENCE_CARD_WIDTH = 240

export type FrameMode = 'cover' | 'wide' | 'tall'

export function shapeRatio(
  shape: CardShape,
  pin: Pin,
  measuredRatios?: Record<string, number>,
): number {
  if (shape === 'Portrait') return PORTRAIT_RATIO
  if (shape === 'Square') return 1
  if (shape === 'Landscape') return 0.625
  const measured = pin.source !== 'GitHub' ? measuredRatios?.[pin.id] : undefined
  if (measured && measured > 0) return measured
  return thumbnailRatio(pin)
}

export function frameMode(
  naturalRatio: number | undefined,
  boxRatio: number | undefined,
): FrameMode {
  if (!naturalRatio || naturalRatio <= 0 || !boxRatio || boxRatio <= 0) return 'cover'
  if (boxRatio / naturalRatio > SMART_FRAME_THRESHOLD) return 'wide'
  if (naturalRatio / boxRatio > SMART_FRAME_THRESHOLD) return 'tall'
  return 'cover'
}

export function cardLayout(
  pins: Pin[],
  width: number,
  settings: Settings,
  measuredRatios?: Record<string, number>,
): CardLayoutResult {
  const gap = settings.gap
  const limit =
    width < 510 ? 2 : width < 700 ? 3 : width < 845 ? 4 : Math.max(5, Math.floor(width / 125))
  const columns = Math.min(Math.max(1, settings.columns), limit)
  const size = (width - gap * (columns - 1)) / columns
  const heights = new Array<number>(columns).fill(0)
  const rankHeights = new Array<number>(columns).fill(0)
  const canvas = settings.view === 'Canvas'
  let height = 0
  const cards = pins.map((pin) => {
    let column = 0
    for (let c = 1; c < columns; c++) {
      if (rankHeights[c] < rankHeights[column] - 1e-9) column = c
    }
    const ratio = shapeRatio(settings.shape, pin, measuredRatios)
    const imageHeight = Math.round(ratio * size)
    const captionHeight =
      (settings.titles ? 54 : 0) +
      (settings.tags && pin.tags.length ? 32 : 0) +
      (settings.summary && (pin.description || pin.note) ? 50 : 0)
    const left = column * (size + gap)
    const top = heights[column]
    heights[column] += imageHeight + captionHeight + gap
    rankHeights[column] += ratio + (captionHeight + gap) / REFERENCE_CARD_WIDTH
    const x = canvas && pin.position ? pin.position.x * (width - size) : left
    const y = canvas && pin.position ? pin.position.y * size : top
    height = Math.max(height, y + imageHeight + captionHeight)
    return { pin, x, y, imageHeight, captionHeight }
  })
  return { cards, height, size }
}
