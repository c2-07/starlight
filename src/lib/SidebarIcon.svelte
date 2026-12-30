<script lang="ts">
  import { untrack } from 'svelte'
  import { isReducedMotion } from './motion.ts'

  type IconMode = 'sidebar' | 'hamburger'

  let {
    mode,
    initial,
    size = 17,
  }: {
    mode: IconMode
    initial?: IconMode
    size?: number
  } = $props()

  interface SpringChannel {
    p: number
    v: number
    duration: number
    bounce: number
  }

  const clamp01 = (n: number): number => Math.max(0, Math.min(1, n))
  const lerp = (a: number, b: number, t: number): number => a + (b - a) * t

  // WWDC23 Session 10158 parameterization:
  // ω_n = 2π / d, ζ = 1 - b, k = ω_n², c = 2ζω_n
  function stepSpring(ch: SpringChannel, target: number, dt: number): boolean {
    const omega = (2 * Math.PI) / ch.duration
    const zeta = 1 - ch.bounce
    const k = omega * omega
    const c = 2 * zeta * omega
    const a = -k * (ch.p - target) - c * ch.v
    ch.v += a * dt
    ch.p += ch.v * dt
    if (Math.abs(ch.p - target) < 0.0005 && Math.abs(ch.v) < 0.002) {
      ch.p = target
      ch.v = 0
      return false
    }
    return true
  }

  const startPose = untrack(() => (initial ?? mode) === 'hamburger' ? 1 : 0)

  let frameP = $state(startPose)
  let bar0P = $state(startPose)
  let bar1P = $state(startPose)
  let bar2P = $state(startPose)

  const channels: SpringChannel[] = [
    { p: startPose, v: 0, duration: 0.28, bounce: 0.04 },
    { p: startPose, v: 0, duration: 0.29, bounce: 0.14 },
    { p: startPose, v: 0, duration: 0.34, bounce: 0.14 },
    { p: startPose, v: 0, duration: 0.39, bounce: 0.14 },
  ]

  function syncState(): void {
    frameP = channels[0].p
    bar0P = channels[1].p
    bar1P = channels[2].p
    bar2P = channels[3].p
  }

  let raf = 0
  let lastTime = 0

  $effect(() => {
    const target = mode === 'hamburger' ? 1 : 0
    if (isReducedMotion()) {
      cancelAnimationFrame(raf)
      raf = 0
      for (const ch of channels) {
        ch.p = target
        ch.v = 0
      }
      syncState()
      return
    }

    const needsRun = channels.some((ch) => ch.p !== target || ch.v !== 0)
    if (!needsRun) return

    let initialized = false
    const tickFrame = (now: number): void => {
      if (!initialized) {
        initialized = true
        lastTime = now
        raf = requestAnimationFrame(tickFrame)
        return
      }
      const elapsed = Math.min(0.05, Math.max(0, (now - lastTime) / 1000))
      lastTime = now
      const maxStep = 1 / 120
      let remaining = elapsed
      let moving = channels.some((ch) => Math.abs(ch.p - target) >= 0.0005 || Math.abs(ch.v) >= 0.002)
      while (remaining > 0) {
        const dt = Math.min(maxStep, remaining)
        remaining -= dt
        moving = false
        for (const ch of channels) {
          if (stepSpring(ch, target, dt)) moving = true
        }
      }
      syncState()
      if (moving) {
        raf = requestAnimationFrame(tickFrame)
      } else {
        raf = 0
      }
    }

    cancelAnimationFrame(raf)
    raf = requestAnimationFrame(tickFrame)
    return () => {
      cancelAnimationFrame(raf)
      raf = 0
    }
  })

  const barSpecs = [
    { x1a: 5.5, x2a: 7.8, ya: 8.0, x1b: 4.0, x2b: 20.0, yb: 6.5 },
    { x1a: 5.5, x2a: 7.8, ya: 12.0, x1b: 4.0, x2b: 20.0, yb: 12.0 },
    { x1a: 5.5, x2a: 7.8, ya: 16.0, x1b: 4.0, x2b: 20.0, yb: 17.5 },
  ] as const

  let frameOpacity = $derived(clamp01(1 - frameP * 1.45))
  let frameScale = $derived(1 - 0.16 * Math.max(0, Math.min(1.2, frameP)))
  let dividerOpacity = $derived(clamp01(1 - frameP * 1.6))
  let dividerInset = $derived(4 * clamp01(frameP))
  let barValues = $derived([bar0P, bar1P, bar2P])
</script>

<svg
  width={size}
  height={size}
  viewBox="0 0 24 24"
  fill="none"
  stroke="currentColor"
  stroke-width="1.75"
  stroke-linecap="round"
  stroke-linejoin="round"
  aria-hidden="true"
  data-icon-state={mode}
>
  <g transform={`translate(12, 12) scale(${frameScale.toFixed(4)}) translate(-12, -12)`} opacity={frameOpacity.toFixed(3)}>
    <rect x="3" y="4" width="18" height="16" rx="2.5" />
    <line
      x1="10"
      x2="10"
      y1={(4.5 + dividerInset).toFixed(3)}
      y2={(19.5 - dividerInset).toFixed(3)}
      opacity={dividerOpacity.toFixed(3)}
    />
  </g>
  {#each barSpecs as b, i}
    <line
      x1={lerp(b.x1a, b.x1b, barValues[i]).toFixed(3)}
      x2={lerp(b.x2a, b.x2b, barValues[i]).toFixed(3)}
      y1={lerp(b.ya, b.yb, barValues[i]).toFixed(3)}
      y2={lerp(b.ya, b.yb, barValues[i]).toFixed(3)}
    />
  {/each}
</svg>
