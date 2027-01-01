import test from 'node:test'
import assert from 'node:assert/strict'
import { ScrollNavController } from '../src/lib/scroll-nav.ts'
import { EdgeIntentTracker } from '../src/lib/edge-intent.ts'
import {
  loadScrollTop,
  loadWorkspaceState,
  resolveWorkspaceState,
  saveScrollTop,
  saveWorkspaceState,
  scrollStateKey,
  workspaceContextKey,
  workspaceStateKey,
} from '../src/lib/workspace-state.ts'
import { defaults, normalizeSettings, viewDefaults } from '../src/lib/library.ts'
import { cardLayout } from '../src/lib/layout.ts'
import { examples } from '../src/lib/examples.ts'
import type { Library, WritableStorageLike } from '../src/lib/types.ts'

function makeStorage(initial: Record<string, string> = {}): WritableStorageLike & { map: Map<string, string> } {
  const map = new Map<string, string>(Object.entries(initial))
  return {
    map,
    getItem: (key: string) => map.get(key) ?? null,
    setItem: (key: string, value: string) => {
      map.set(key, value)
    },
  }
}

test('ScrollNavController handles hysteresis, reveals, locking, rubber-band clamping, and recency', () => {
  const nav = new ScrollNavController()

  // Non-scrollable container stays visible even if scrollTop shifts.
  let res = nav.update({ scrollTop: 10, scrollHeight: 810, clientHeight: 800, locked: false, now: 100 })
  assert.deepEqual(res, { scrolled: true, hidden: false })

  // Reset and walk through a scrollable viewport.
  nav.reset(0)
  res = nav.update({ scrollTop: 3, scrollHeight: 1600, clientHeight: 800, locked: false, now: 200 })
  assert.deepEqual(res, { scrolled: false, hidden: false })

  res = nav.update({ scrollTop: 56, scrollHeight: 1600, clientHeight: 800, locked: false, now: 225 })
  assert.deepEqual(res, { scrolled: true, hidden: false })

  // Step past hideAfterTop (56) by less than downThreshold (24) does not hide yet.
  res = nav.update({ scrollTop: 68, scrollHeight: 1600, clientHeight: 800, locked: false, now: 240 })
  assert.deepEqual(res, { scrolled: true, hidden: false })

  // Tiny jiggle (< 0.5px) is ignored.
  res = nav.update({ scrollTop: 68.3, scrollHeight: 1600, clientHeight: 800, locked: false, now: 250 })
  assert.deepEqual(res, { scrolled: true, hidden: false })

  // Crossing downThreshold hides the bar.
  res = nav.update({ scrollTop: 84, scrollHeight: 1600, clientHeight: 800, locked: false, now: 280 })
  assert.deepEqual(res, { scrolled: true, hidden: true })
  assert.equal(nav.isScrollingRecently(400), true)
  assert.equal(nav.isScrollingRecently(600), false)

  // Bottom rubber-band overscroll clamp prevents false reveal.
  res = nav.update({ scrollTop: 840, scrollHeight: 1600, clientHeight: 800, locked: false, now: 300 })
  assert.deepEqual(res, { scrolled: true, hidden: true })
  res = nav.update({ scrollTop: 805, scrollHeight: 1600, clientHeight: 800, locked: false, now: 320 })
  assert.deepEqual(res, { scrolled: true, hidden: true })

  // Small upward scroll (< 16px) does not reveal yet; >= 16px reveals.
  res = nav.update({ scrollTop: 790, scrollHeight: 1600, clientHeight: 800, locked: false, now: 340 })
  assert.deepEqual(res, { scrolled: true, hidden: true })
  res = nav.update({ scrollTop: 780, scrollHeight: 1600, clientHeight: 800, locked: false, now: 360 })
  assert.deepEqual(res, { scrolled: true, hidden: false })

  // Hide again, then verify locked and near-top reveal.
  nav.update({ scrollTop: 800, scrollHeight: 1600, clientHeight: 800, locked: false, now: 380 })
  assert.equal(
    nav.update({ scrollTop: 800, scrollHeight: 1600, clientHeight: 800, locked: true, now: 400 }).hidden,
    false,
  )
  nav.update({ scrollTop: 200, scrollHeight: 1600, clientHeight: 800, locked: false, now: 420 })
  assert.equal(
    nav.update({ scrollTop: 240, scrollHeight: 1600, clientHeight: 800, locked: false, now: 440 }).hidden,
    true,
  )
  // Negative elastic top bounce clamps to 0 and reveals.
  res = nav.update({ scrollTop: -12, scrollHeight: 1600, clientHeight: 800, locked: false, now: 460 })
  assert.deepEqual(res, { scrolled: false, hidden: false })
})

test('EdgeIntentTracker classifies push, slide, flick, dwell, and rejects accidental gestures', () => {
  const base = {
    buttons: 0,
    enabled: true,
    overTrigger: false,
    navVisible: true,
    scrolling: false,
  }

  // Horizontal deliberate slide into hard edge triggers fast push delay (45ms).
  let tracker = new EdgeIntentTracker()
  tracker.onMove({ ...base, x: 100, y: 380, t: 0 })
  tracker.onMove({ ...base, x: 50, y: 380, t: 30 })
  const push = tracker.onMove({ ...base, x: 1, y: 380, t: 80 })
  assert.deepEqual(push, { kind: 'schedule', delayMs: 45, reason: 'push' })

  // Wall push movementX pressure accumulation at hard edge triggers push (45ms).
  tracker = new EdgeIntentTracker()
  tracker.onMove({ ...base, x: 0, y: 380, t: 0, movementX: -3 })
  const pressure = tracker.onMove({ ...base, x: 0, y: 380, t: 20, movementX: -4 })
  assert.deepEqual(pressure, { kind: 'schedule', delayMs: 45, reason: 'push' })

  // Controlled leftward slide into inner edge band (7..14px) triggers slide (80ms).
  tracker = new EdgeIntentTracker()
  tracker.onMove({ ...base, x: 40, y: 380, t: 0 })
  const slide = tracker.onMove({ ...base, x: 8, y: 380, t: 80 })
  assert.deepEqual(slide, { kind: 'schedule', delayMs: 80, reason: 'slide' })

  // Very fast flick triggers confirmation delay (130ms) and document leave cancels it.
  tracker = new EdgeIntentTracker()
  tracker.onMove({ ...base, x: 300, y: 380, t: 0 })
  const flick = tracker.onMove({ ...base, x: 1, y: 380, t: 40 })
  assert.deepEqual(flick, { kind: 'schedule', delayMs: 130, reason: 'flick' })
  assert.equal(tracker.onDocumentLeave({ x: -1, y: 380, t: 50, peeking: false }), 'cancel-open')

  // Stationary dwell at hard edge (100ms), inner edge (145ms), and outer gutter (185ms).
  tracker = new EdgeIntentTracker()
  assert.deepEqual(tracker.onMove({ ...base, x: 2, y: 380, t: 0 }), {
    kind: 'schedule',
    delayMs: 100,
    reason: 'dwell',
  })
  tracker = new EdgeIntentTracker()
  assert.deepEqual(tracker.onMove({ ...base, x: 8, y: 380, t: 0 }), {
    kind: 'schedule',
    delayMs: 145,
    reason: 'dwell',
  })
  tracker = new EdgeIntentTracker()
  assert.deepEqual(tracker.onMove({ ...base, x: 18, y: 380, t: 0 }), {
    kind: 'schedule',
    delayMs: 185,
    reason: 'dwell',
  })

  // Vertical sweep along edge uses resettable dwell (360ms) so active sweeps stay closed without deadlocking.
  tracker = new EdgeIntentTracker()
  tracker.onMove({ ...base, x: 7, y: 200, t: 0 })
  assert.deepEqual(tracker.onMove({ ...base, x: 7, y: 260, t: 60 }), {
    kind: 'reset-schedule',
    delayMs: 360,
    reason: 'dwell',
  })

  // Top-left corner escape upward is rejected.
  tracker = new EdgeIntentTracker()
  tracker.onMove({ ...base, x: 2, y: 50, t: 0 })
  assert.deepEqual(tracker.onMove({ ...base, x: 2, y: 20, t: 60 }), { kind: 'cancel' })

  // Top-left outer band while navbar is visible is rejected.
  tracker = new EdgeIntentTracker()
  assert.deepEqual(tracker.onMove({ ...base, x: 8, y: 30, t: 0, navVisible: true }), { kind: 'cancel' })

  // Rightward rebound inside edge zone uses resettable dwell (230ms), or faster (150ms) after left seam leave.
  tracker = new EdgeIntentTracker()
  tracker.onMove({ ...base, x: 0, y: 380, t: 0 })
  assert.deepEqual(tracker.onMove({ ...base, x: 8, y: 380, t: 40 }), {
    kind: 'reset-schedule',
    delayMs: 230,
    reason: 'dwell',
  })

  tracker = new EdgeIntentTracker()
  tracker.onMove({ ...base, x: 0, y: 380, t: 0 })
  assert.equal(tracker.onDocumentLeave({ x: 0, y: 380, t: 20, peeking: false }), 'cancel-open')
  tracker.onMove({ ...base, x: 1, y: 380, t: 100 })
  assert.deepEqual(tracker.onMove({ ...base, x: 8, y: 380, t: 140 }), {
    kind: 'reset-schedule',
    delayMs: 150,
    reason: 'dwell',
  })
  assert.deepEqual(tracker.onMove({ ...base, x: 30, y: 380, t: 170 }), { kind: 'cancel' })

  // Outside edgeZonePx, dragging, scrolling, and overTrigger are rejected.
  tracker = new EdgeIntentTracker()
  assert.deepEqual(tracker.onMove({ ...base, x: 30, y: 380, t: 0 }), { kind: 'cancel' })
  assert.deepEqual(tracker.onMove({ ...base, x: 2, y: 380, t: 20, buttons: 1 }), { kind: 'cancel' })
  assert.deepEqual(tracker.onMove({ ...base, x: 2, y: 380, t: 40, scrolling: true }), { kind: 'cancel' })
  assert.deepEqual(tracker.onMove({ ...base, x: 2, y: 380, t: 60, overTrigger: true }), { kind: 'cancel' })

  // Suppression: suppressFor & suppressUntilMoveAway.
  tracker = new EdgeIntentTracker()
  tracker.suppressFor(280, 100)
  assert.deepEqual(tracker.onMove({ ...base, x: 2, y: 380, t: 200 }), { kind: 'cancel' })
  assert.equal(tracker.onMove({ ...base, x: 2, y: 380, t: 400 }).kind, 'schedule')

  tracker.suppressUntilMoveAway()
  assert.deepEqual(tracker.onMove({ ...base, x: 2, y: 380, t: 500 }), { kind: 'cancel' })
  assert.deepEqual(tracker.onMove({ ...base, x: 100, y: 380, t: 540 }), { kind: 'cancel' })
  assert.equal(tracker.onMove({ ...base, x: 2, y: 380, t: 620 }).kind, 'schedule')
})

test('EdgeIntentTracker computes velocity- and overshoot-aware peek close delays', () => {
  const tracker = new EdgeIntentTracker()
  const bounds = { sidebarRight: 240, sidebarTop: 56, sidebarBottom: 800, buttons: 0 }

  assert.deepEqual(tracker.onPeekMove({ ...bounds, x: 100, y: 200, t: 0, insideSidebar: true }), {
    kind: 'hold',
  })
  assert.deepEqual(tracker.onPeekMove({ ...bounds, x: 4, y: 50, t: 20, insideSidebar: false }), {
    kind: 'hold',
  })
  // Near edge grace (overshoot <= 80, slow speed).
  const graceTracker = new EdgeIntentTracker()
  graceTracker.onPeekMove({ ...bounds, x: 245, y: 200, t: 0, insideSidebar: false })
  assert.deepEqual(graceTracker.onPeekMove({ ...bounds, x: 265, y: 200, t: 100, insideSidebar: false }), {
    kind: 'schedule',
    delayMs: 210,
  })
  // Curving back leftward grants return delay (280ms).
  const returnTracker = new EdgeIntentTracker()
  returnTracker.onPeekMove({ ...bounds, x: 310, y: 200, t: 0, insideSidebar: false })
  assert.deepEqual(returnTracker.onPeekMove({ ...bounds, x: 270, y: 200, t: 40, insideSidebar: false }), {
    kind: 'schedule',
    delayMs: 280,
  })
  // Quick out-and-back reversal inside 90ms window still grants return delay via recentVx.
  const reversalTracker = new EdgeIntentTracker()
  reversalTracker.onPeekMove({ ...bounds, x: 200, y: 200, t: 0, insideSidebar: true })
  reversalTracker.onPeekMove({ ...bounds, x: 310, y: 200, t: 40, insideSidebar: false })
  assert.deepEqual(reversalTracker.onPeekMove({ ...bounds, x: 280, y: 200, t: 70, insideSidebar: false }), {
    kind: 'schedule',
    delayMs: 280,
  })
  // Decisive exit beyond 80px closes briskly (95ms).
  assert.deepEqual(tracker.onPeekMove({ ...bounds, x: 420, y: 200, t: 140, insideSidebar: false }), {
    kind: 'schedule',
    delayMs: 95,
  })
  // Document leave against physical left edge holds open; leaving right closes.
  assert.equal(tracker.onDocumentLeave({ x: 0, y: 300, t: 160, peeking: true }), 'hold')
  assert.equal(tracker.onDocumentLeave({ x: 300, y: 300, t: 180, peeking: true }), 'schedule-close')
})

test('normalizeSettings and viewDefaults preserve sidebarCollapsed and validate bounds', () => {
  const normalized = normalizeSettings({
    view: 'Timeline',
    columns: 99,
    gap: -5,
    sidebarCollapsed: true,
    counts: true,
    theme: 'matcha',
    order: 'Invalid' as never,
    shape: 'Invalid' as never,
  })
  assert.equal(normalized.view, 'Timeline')
  assert.equal(normalized.columns, 12)
  assert.equal(normalized.gap, 4)
  assert.equal(normalized.sidebarCollapsed, true)
  assert.equal(normalized.counts, true)
  assert.equal(normalized.theme, 'matcha')
  assert.equal(normalized.order, defaults.order)
  assert.equal(normalized.shape, defaults.shape)

  const afterResetView = { ...normalized, ...viewDefaults }
  assert.equal(afterResetView.view, 'Cards')
  assert.equal(afterResetView.theme, 'daylight')
  assert.equal(afterResetView.sidebarCollapsed, true)
  assert.equal(afterResetView.counts, true)
  assert.equal(afterResetView.serverSync, true)
})

test('workspace state validates scopes, filters, details, corrupt JSON, and scroll context keys', () => {
  const seed = examples()
  const library: Library = { ...seed, settings: { ...defaults } }
  const firstPin = library.pins[0]
  const colId = firstPin.collections[0]

  const resolved = resolveWorkspaceState(
    {
      scope: colId,
      filters: { source: firstPin.source, date: 'Last 7 days', tag: ' world cup ', type: 'Post' },
      query: 'campeones',
      details: firstPin.id,
      updatedAt: 1700000000000,
    },
    library,
  )
  assert.equal(resolved.scope, colId)
  assert.equal(resolved.filters.tag, 'world cup')
  assert.equal(resolved.filters.date, 'Last 7 days')
  assert.equal(resolved.query, 'campeones')
  assert.equal(resolved.details, firstPin.id)
  assert.equal(resolved.updatedAt, 1700000000000)

  // Rejects unknown scope, invalid filters, and hidden/non-existent details.
  const invalid = resolveWorkspaceState(
    {
      scope: 'deleted-collection',
      filters: { source: 'FakeSource', date: 'Last year', tag: '   ' },
      query: '',
      details: 'missing-pin',
    },
    library,
  )
  assert.equal(invalid.scope, 'All pins')
  assert.deepEqual(invalid.filters, {})
  assert.equal(invalid.details, '')

  // Roundtrip & corrupt JSON handling.
  const storage = makeStorage()
  saveWorkspaceState(storage, resolved)
  assert.deepEqual(loadWorkspaceState(storage, library), resolved)
  storage.map.set(workspaceStateKey, '{bad-json')
  assert.equal(loadWorkspaceState(storage, library), null)

  // Scroll position matches only the exact context key.
  const ctxA = workspaceContextKey('All pins', {}, '', 'Cards')
  const ctxB = workspaceContextKey('Favorites', {}, '', 'List')
  saveScrollTop(storage, ctxA, 240.6)
  assert.equal(loadScrollTop(storage, ctxA), 241)
  assert.equal(loadScrollTop(storage, ctxB), 0)
  storage.map.set(scrollStateKey, '{not-json')
  assert.equal(loadScrollTop(storage, ctxA), 0)
})

test('cardLayout keeps Original-shape masonry column assignments stable across continuous widths', () => {
  const { pins } = examples()
  const measuredRatios: Record<string, number> = {}
  const sampleRatios = [0.72, 0.719, 9 / 16, 1.33, 1.0, 0.625, 1.25, 0.572, 16 / 9, 0.353]
  pins.forEach((pin, idx) => {
    measuredRatios[pin.id] = sampleRatios[idx % sampleRatios.length]
  })
  for (const cols of [3, 4, 5, 6, 7]) {
    const byColCount = new Map<number, string>()
    for (let w = 860; w <= 1480; w += 5) {
      const res = cardLayout(
        pins,
        w,
        { ...defaults, shape: 'Original', columns: cols, gap: 10 },
        measuredRatios,
      )
      const effectiveCols = new Set(res.cards.map((c) => Math.round(c.x / (res.size + 10)))).size
      const seq = res.cards.map((c) => Math.round(c.x / (res.size + 10))).join(',')
      const prev = byColCount.get(effectiveCols)
      if (prev !== undefined) {
        assert.equal(seq, prev, `column assignment changed for cols=${cols} (effective=${effectiveCols}) at w=${w}`)
      } else {
        byColCount.set(effectiveCols, seq)
      }
    }
  }
})
