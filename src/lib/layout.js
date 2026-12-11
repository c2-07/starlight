import { thumbnailRatio } from './github.js'

export function cardLayout(pins, width, settings) {
  const gap = settings.gap
  const limit = width < 510 ? 2 : width < 720 ? 3 : width < 845 ? 4 : Math.max(5, Math.floor(width / 175))
  const columns = Math.min(settings.columns, limit)
  const size = (width - gap * (columns - 1)) / columns
  const heights = new Array(columns).fill(0)
  const canvas = settings.view === 'Canvas'
  let height = 0
  const cards = pins.map(pin => {
    const column = heights.indexOf(Math.min(...heights))
    const ratio = settings.shape === 'Square' ? 1 : settings.shape === 'Landscape' ? .625
      : thumbnailRatio(pin)
    const imageHeight = Math.round(ratio * size)
    const captionHeight = (settings.titles ? 54 : 0) + (settings.tags && pin.tags.length ? 32 : 0) +
      (settings.summary && (pin.description || pin.note) ? 50 : 0)
    const left = column * (size + gap)
    const top = heights[column]
    heights[column] += imageHeight + captionHeight + gap
    const x = canvas && pin.position ? pin.position.x * (width - size) : left
    const y = canvas && pin.position ? pin.position.y * size : top
    height = Math.max(height, y + imageHeight + captionHeight)
    return { pin, x, y, imageHeight, captionHeight }
  })
  return { cards, height, size }
}
