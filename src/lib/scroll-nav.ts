export interface ScrollNavOptions {
  scrolledThreshold?: number
  hideAfterTop?: number
  revealNearTop?: number
  downThreshold?: number
  upThreshold?: number
  minScrollable?: number
}

export interface ScrollNavSnapshot {
  scrollTop: number
  scrollHeight: number
  clientHeight: number
  locked: boolean
  now: number
}

export interface ScrollNavResult {
  scrolled: boolean
  hidden: boolean
}

export class ScrollNavController {
  private readonly scrolledThreshold: number
  private readonly hideAfterTop: number
  private readonly revealNearTop: number
  private readonly downThreshold: number
  private readonly upThreshold: number
  private readonly minScrollable: number

  private lastScrollTop = 0
  private downAccum = 0
  private upAccum = 0
  private scrolled = false
  private hidden = false
  private lastScrollAt = -Infinity

  constructor(options: ScrollNavOptions = {}) {
    this.scrolledThreshold = options.scrolledThreshold ?? 4
    this.hideAfterTop = options.hideAfterTop ?? 56
    this.revealNearTop = options.revealNearTop ?? 16
    this.downThreshold = options.downThreshold ?? 24
    this.upThreshold = options.upThreshold ?? 16
    this.minScrollable = options.minScrollable ?? 24
  }

  update(snapshot: ScrollNavSnapshot): ScrollNavResult {
    const maxScroll = Math.max(0, snapshot.scrollHeight - snapshot.clientHeight)
    const top = Math.max(0, Math.min(snapshot.scrollTop, maxScroll))
    this.scrolled = top > this.scrolledThreshold

    if (maxScroll <= this.minScrollable || top <= this.revealNearTop || snapshot.locked) {
      this.hidden = false
      this.downAccum = 0
      this.upAccum = 0
      this.lastScrollTop = top
      return { scrolled: this.scrolled, hidden: this.hidden }
    }

    const delta = top - this.lastScrollTop
    this.lastScrollTop = top

    if (Math.abs(delta) < 0.5) {
      return { scrolled: this.scrolled, hidden: this.hidden }
    }

    this.lastScrollAt = snapshot.now

    if (delta > 0) {
      this.upAccum = 0
      if (top > this.hideAfterTop) {
        this.downAccum += delta
        if (this.downAccum >= this.downThreshold) {
          this.hidden = true
          this.downAccum = 0
        }
      }
    } else {
      this.downAccum = 0
      this.upAccum += -delta
      if (this.upAccum >= this.upThreshold) {
        this.hidden = false
        this.upAccum = 0
      }
    }

    return { scrolled: this.scrolled, hidden: this.hidden }
  }

  reveal(scrollTop?: number): void {
    this.hidden = false
    this.downAccum = 0
    this.upAccum = 0
    if (typeof scrollTop === 'number' && Number.isFinite(scrollTop)) {
      this.lastScrollTop = Math.max(0, scrollTop)
    }
  }

  reset(scrollTop = 0): void {
    const top = Number.isFinite(scrollTop) ? Math.max(0, scrollTop) : 0
    this.lastScrollTop = top
    this.scrolled = top > this.scrolledThreshold
    this.hidden = false
    this.downAccum = 0
    this.upAccum = 0
  }

  isScrollingRecently(now: number, windowMs = 220): boolean {
    return now - this.lastScrollAt < windowMs
  }
}
