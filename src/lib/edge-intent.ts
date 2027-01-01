export interface EdgeIntentOptions {
  hardEdgePx?: number
  innerEdgePx?: number
  edgeZonePx?: number
  topCornerY?: number
  historyWindowMs?: number
  velocityWindowMs?: number
  minVelocityDtMs?: number
  dismissResetX?: number
  pushPressurePx?: number
  pushDelayMs?: number
  slideDelayMs?: number
  fastFlickDelayMs?: number
  hardEdgeDwellMs?: number
  innerEdgeDwellMs?: number
  edgeZoneDwellMs?: number
  reentryDwellMs?: number
  seamReturnDwellMs?: number
  verticalDwellMs?: number
  closeBriskMs?: number
  closeGraceMs?: number
  closeReturnMs?: number
}

export interface EdgeMoveInput {
  x: number
  y: number
  t: number
  movementX?: number
  buttons: number
  enabled: boolean
  overTrigger: boolean
  navVisible: boolean
  scrolling: boolean
}

export type EdgeOpenDecision =
  | { kind: 'none' }
  | { kind: 'cancel' }
  | { kind: 'schedule'; delayMs: number; reason: 'push' | 'slide' | 'flick' | 'dwell' }
  | { kind: 'reset-schedule'; delayMs: number; reason: 'dwell' }

export interface PeekMoveInput {
  x: number
  y: number
  t: number
  sidebarRight: number
  sidebarTop: number
  sidebarBottom: number
  insideSidebar: boolean
  buttons: number
}

export type EdgeCloseDecision =
  | { kind: 'hold' }
  | { kind: 'schedule'; delayMs: number }

export interface DocumentLeaveInput {
  x: number
  y: number
  t: number
  peeking: boolean
}

interface PointerSample {
  x: number
  y: number
  t: number
}

interface SampleMetrics {
  vx: number
  vy: number
  recentVx: number
  speed: number
  travelX: number
  travelY: number
  maxXInWindow: number
}

export class EdgeIntentTracker {
  private readonly hardEdgePx: number
  private readonly innerEdgePx: number
  private readonly edgeZonePx: number
  private readonly topCornerY: number
  private readonly historyWindowMs: number
  private readonly velocityWindowMs: number
  private readonly minVelocityDtMs: number
  private readonly dismissResetX: number
  private readonly pushPressurePx: number
  private readonly pushDelayMs: number
  private readonly slideDelayMs: number
  private readonly fastFlickDelayMs: number
  private readonly hardEdgeDwellMs: number
  private readonly innerEdgeDwellMs: number
  private readonly edgeZoneDwellMs: number
  private readonly reentryDwellMs: number
  private readonly seamReturnDwellMs: number
  private readonly verticalDwellMs: number
  private readonly closeBriskMs: number
  private readonly closeGraceMs: number
  private readonly closeReturnMs: number

  private samples: PointerSample[] = []
  private edgePressure = 0
  private lastPressureAt = -Infinity
  private lastLeftEdgeLeaveAt = -Infinity
  private dwellAnchor: { x: number; y: number } | null = null
  private suppressUntilMoveAwayFlag = false
  private suppressUntilTime = -Infinity

  constructor(options: EdgeIntentOptions = {}) {
    this.hardEdgePx = options.hardEdgePx ?? 6
    this.innerEdgePx = options.innerEdgePx ?? 14
    this.edgeZonePx = options.edgeZonePx ?? 22
    this.topCornerY = options.topCornerY ?? 64
    this.historyWindowMs = options.historyWindowMs ?? 140
    this.velocityWindowMs = options.velocityWindowMs ?? 90
    this.minVelocityDtMs = options.minVelocityDtMs ?? 8
    this.dismissResetX = options.dismissResetX ?? 72
    this.pushPressurePx = options.pushPressurePx ?? 6
    this.pushDelayMs = options.pushDelayMs ?? 45
    this.slideDelayMs = options.slideDelayMs ?? 80
    this.fastFlickDelayMs = options.fastFlickDelayMs ?? 130
    this.hardEdgeDwellMs = options.hardEdgeDwellMs ?? 100
    this.innerEdgeDwellMs = options.innerEdgeDwellMs ?? 145
    this.edgeZoneDwellMs = options.edgeZoneDwellMs ?? 185
    this.reentryDwellMs = options.reentryDwellMs ?? 230
    this.seamReturnDwellMs = options.seamReturnDwellMs ?? 150
    this.verticalDwellMs = options.verticalDwellMs ?? 360
    this.closeBriskMs = options.closeBriskMs ?? 95
    this.closeGraceMs = options.closeGraceMs ?? 210
    this.closeReturnMs = options.closeReturnMs ?? 280
  }

  private recordSample(x: number, y: number, t: number): SampleMetrics {
    if (this.samples.length && t < this.samples[this.samples.length - 1].t) {
      this.samples = []
    }
    const cutoff = t - this.historyWindowMs
    while (this.samples.length && this.samples[0].t < cutoff) {
      this.samples.shift()
    }
    this.samples.push({ x, y, t })
    if (this.samples.length > 20) {
      this.samples.splice(0, this.samples.length - 20)
    }

    let maxXInWindow = x
    for (const s of this.samples) {
      if (s.x > maxXInWindow) maxXInWindow = s.x
    }

    const velCutoff = t - this.velocityWindowMs
    let ref: PointerSample | undefined
    for (const s of this.samples) {
      if (s.t >= velCutoff && t - s.t >= this.minVelocityDtMs) {
        ref = s
        break
      }
    }
    if (!ref) {
      for (const s of this.samples) {
        if (t - s.t >= this.minVelocityDtMs) {
          ref = s
          break
        }
      }
    }

    if (!ref) {
      return { vx: 0, vy: 0, recentVx: 0, speed: 0, travelX: 0, travelY: 0, maxXInWindow }
    }

    const dt = (t - ref.t) / 1000
    const travelX = x - ref.x
    const travelY = y - ref.y
    const vx = travelX / dt
    const vy = travelY / dt
    const speed = Math.hypot(vx, vy)

    let recentVx = vx
    for (let i = this.samples.length - 2; i >= 0; i--) {
      const s = this.samples[i]
      if (t - s.t >= this.minVelocityDtMs) {
        recentVx = ((x - s.x) / (t - s.t)) * 1000
        break
      }
    }

    return { vx, vy, recentVx, speed, travelX, travelY, maxXInWindow }
  }

  suppressUntilMoveAway(): void {
    this.suppressUntilMoveAwayFlag = true
    this.edgePressure = 0
    this.dwellAnchor = null
  }

  suppressFor(ms: number, now: number): void {
    this.suppressUntilTime = Math.max(this.suppressUntilTime, now + ms)
    this.edgePressure = 0
    this.dwellAnchor = null
  }

  clearSuppression(): void {
    this.suppressUntilMoveAwayFlag = false
    this.suppressUntilTime = -Infinity
  }

  reset(): void {
    this.samples = []
    this.edgePressure = 0
    this.lastLeftEdgeLeaveAt = -Infinity
    this.dwellAnchor = null
  }

  onMove(input: EdgeMoveInput): EdgeOpenDecision {
    const { x, y, t } = input
    const metrics = this.recordSample(x, y, t)

    if (this.suppressUntilMoveAwayFlag && x > this.dismissResetX) {
      this.suppressUntilMoveAwayFlag = false
    }

    if (
      !input.enabled ||
      input.buttons !== 0 ||
      input.overTrigger ||
      input.scrolling ||
      this.suppressUntilMoveAwayFlag ||
      t < this.suppressUntilTime
    ) {
      this.edgePressure = 0
      this.dwellAnchor = null
      return { kind: 'cancel' }
    }

    if (x > this.edgeZonePx) {
      this.edgePressure = 0
      this.lastLeftEdgeLeaveAt = -Infinity
      this.dwellAnchor = null
      return { kind: 'cancel' }
    }

    if (x <= this.hardEdgePx) {
      if (t - this.lastPressureAt > 180) {
        this.edgePressure = 0
      }
      const movementX = input.movementX ?? 0
      if (movementX < 0) {
        this.edgePressure += Math.abs(movementX)
        this.lastPressureAt = t
      }
    } else {
      this.edgePressure = 0
    }

    const { vx, vy, speed, travelX, maxXInWindow } = metrics

    // Reject top-left corner escape trajectory.
    if (y < this.topCornerY && vy < -120) {
      this.dwellAnchor = null
      return { kind: 'cancel' }
    }
    if (y < this.topCornerY && input.navVisible && x > this.hardEdgePx) {
      this.dwellAnchor = null
      return { kind: 'cancel' }
    }

    // Rightward rebound or re-entry inside edge zone: reset dwell so passing through cancels,
    // while parking inside the left gutter still opens naturally.
    if (vx > 60 || (travelX > 4 && speed > 80)) {
      this.dwellAnchor = null
      const recentSeamReturn = t - this.lastLeftEdgeLeaveAt <= 350
      return {
        kind: 'reset-schedule',
        delayMs: recentSeamReturn ? this.seamReturnDwellMs : this.reentryDwellMs,
        reason: 'dwell',
      }
    }

    // Vertical sweeping along the left edge: resettable dwell keeps active sweeps closed
    // without deadlocking if the pointer stops and rests in the gutter.
    if (Math.abs(vy) > 160 && Math.abs(vy) > Math.abs(vx) * 1.15) {
      this.dwellAnchor = null
      return { kind: 'reset-schedule', delayMs: this.verticalDwellMs, reason: 'dwell' }
    }

    const leftSpeed = Math.max(0, -vx)
    const isHorizontalApproach =
      leftSpeed >= 80 &&
      leftSpeed >= Math.abs(vy) * 0.75 &&
      (maxXInWindow - x >= 14 || x <= this.hardEdgePx)

    // Wall push or deliberate horizontal slide into physical edge.
    if (
      x <= this.hardEdgePx &&
      (this.edgePressure >= this.pushPressurePx ||
        (isHorizontalApproach && leftSpeed >= 120 && leftSpeed <= 1600))
    ) {
      return { kind: 'schedule', delayMs: this.pushDelayMs, reason: 'push' }
    }

    // Very fast flick: confirm briefly so mouseleave can cancel if exiting to another monitor.
    if (isHorizontalApproach && leftSpeed > 1600) {
      return { kind: 'schedule', delayMs: this.fastFlickDelayMs, reason: 'flick' }
    }

    // Controlled leftward slide into outer edge band.
    if (isHorizontalApproach && leftSpeed >= 80 && leftSpeed <= 1600) {
      return { kind: 'schedule', delayMs: this.slideDelayMs, reason: 'slide' }
    }

    // Stationary / slow dwell at the edge.
    if (!this.dwellAnchor || Math.abs(y - this.dwellAnchor.y) > 24) {
      this.dwellAnchor = { x, y }
    }
    const delayMs =
      x <= this.hardEdgePx
        ? this.hardEdgeDwellMs
        : x <= this.innerEdgePx
          ? this.innerEdgeDwellMs
          : this.edgeZoneDwellMs
    return {
      kind: 'schedule',
      delayMs,
      reason: 'dwell',
    }
  }

  onPeekMove(input: PeekMoveInput): EdgeCloseDecision {
    const metrics = this.recordSample(input.x, input.y, input.t)

    if (input.insideSidebar) return { kind: 'hold' }
    if (input.x <= 12 && input.y >= input.sidebarTop - 16 && input.y <= input.sidebarBottom + 16) {
      return { kind: 'hold' }
    }
    if (input.buttons !== 0 && input.x <= input.sidebarRight + 24) {
      return { kind: 'hold' }
    }

    const overshoot = input.x - input.sidebarRight
    if (overshoot > 0) {
      if (metrics.vx < -80 || metrics.recentVx < -80) {
        return { kind: 'schedule', delayMs: this.closeReturnMs }
      }
      if (overshoot > 80 || metrics.vx > 450) return { kind: 'schedule', delayMs: this.closeBriskMs }
      return { kind: 'schedule', delayMs: this.closeGraceMs }
    }

    return { kind: 'schedule', delayMs: this.closeGraceMs }
  }

  onDocumentLeave(input: DocumentLeaveInput): 'cancel-open' | 'schedule-close' | 'hold' {
    this.samples = []
    this.edgePressure = 0
    this.dwellAnchor = null
    if (!input.peeking) {
      if (input.x <= 2) this.lastLeftEdgeLeaveAt = input.t
      return 'cancel-open'
    }
    if (input.x <= 2) return 'hold'
    return 'schedule-close'
  }
}
