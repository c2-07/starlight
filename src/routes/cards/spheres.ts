// Sample a banded gas texture through an orthographic projection. Cache the
// surface normals, light and base longitude so only the texture moves on drag.
export function gasGiant(canvas: HTMLCanvasElement) {
  const ctx = canvas.getContext('2d')!
  const size = canvas.width
  const frame = ctx.createImageData(size, size)
  const texture = new Float32Array(size * 2 * size)
  const light = new Float32Array(size * size)
  const longitude = new Int16Array(size * size)
  for (let j = 0; j < size; j++) {
    const lat = Math.asin(j * 2 / size - 1)
    for (let i = 0; i < size * 2; i++) {
      const lon = i * Math.PI / size
      const t = lat + .012 * Math.sin(lon * 3 + lat * 19) + .005 * Math.sin(7 * lon - lat * 28)
      texture[j * size * 2 + i] = .87 + .1 * Math.sin(t * 14) + .06 * Math.cos(t * 47) +
        .032 * Math.sin(t * 155) + .027 * Math.sin(t * 253 + Math.cos(lon * 5)) + .025 * Math.cos(13 * lon + 38 * t)
    }
    for (let i = 0; i < size; i++) {
      const x = i * 2 / size - 1, y = j * 2 / size - 1, z2 = 1 - x*x - y*y
      if (z2 < 0) continue
      const z = Math.sqrt(z2)
      const k = j * size + i
      longitude[k] = Math.round(size * Math.atan2(x, z) / Math.PI) + size
      light[k] = .16 + .95 * Math.pow(Math.max(0, -.66*x - .36*y + .58*z), .65)
      frame.data[4*k+3] = 255
    }
  }
  return (angle: number) => {
    const shift = Math.round(angle * size / 180)
    for (let k = 0; k < light.length; k++) {
      if (!light[k]) continue
      const pos = Math.floor(k/size)*size*2 + (longitude[k] + shift) % (size*2)
      const v = texture[pos] * light[k]
      frame.data[4*k] = v * 245 + 7
      frame.data[4*k+1] = v * 199 + 8
      frame.data[4*k+2] = v * 138 + 17
    }
    ctx.putImageData(frame, 0, 0)
  }
}

