// Exercise the production app with an isolated Chrome profile. All requests are
// fulfilled in memory from the build; no listener, Vite watcher or network API.
import { chromium } from 'playwright-core'
import assert from 'node:assert/strict'
import { readFile } from 'node:fs/promises'
import { storageKey } from '../src/lib/library.ts'
import { dockPlaceholders, PLACEHOLDER_INTERVAL_MS } from '../src/lib/command.ts'
import type { Library, Pin } from '../src/lib/types.ts'

// Dynamic import keeps TypeScript decoupled from generated build output before `vite build`.
const serverModulePath: string = '../build/server/server.js'
const { server } = (await import(serverModulePath)) as {
  server: {
    init(options: { env: Record<string, string> }): Promise<void>
    respond(request: Request, options: { getClientAddress: () => string }): Promise<Response>
  }
}

const root = 'https://starlight.test/'
await server.init({ env: {} })
const response = await server.respond(new Request(root, { headers: { accept: 'text/html' } }), {
  getClientAddress: () => '127.0.0.1',
})
assert.equal(response.status, 200)
const html = await response.text()
const errors: string[] = []
const browser = await chromium.launch({ channel: 'chrome', headless: true })

async function check(width: number, height: number, mobile: boolean): Promise<void> {
  const page = await browser.newPage({
    viewport: { width, height },
    isMobile: mobile,
    hasTouch: mobile,
    serviceWorkers: 'block',
    reducedMotion: mobile ? 'reduce' : 'no-preference',
  })
  page.setDefaultTimeout(5000)
  page.on('pageerror', (error) => errors.push(error.message))
  await page.route('**/*', (route) => {
    const url = route.request().url()
    if (!url.startsWith(root)) return route.abort()
    if (url === root) return route.fulfill({ contentType: 'text/html', body: html })
    if (url === root + 'api/preview') {
      const body = route.request().postData() || ''
      return route.fulfill({ json: { title: body.includes('vitejs/vite') ? 'Vite' : 'SvelteKit' } })
    }
    if (url === root + 'api/instagram/inbox') {
      return route.fulfill({
        json: {
          items: [],
          config: {
            configured: false,
            oauthConfigured: false,
            hasVerifyToken: false,
            hasAppSecret: false,
            hasAccessToken: false,
            autoReply: false,
            account: { connected: false },
          },
        },
      })
    }
    if (url === root + 'api/instagram/stream') {
      return route.fulfill({ status: 200, contentType: 'text/event-stream', body: ': keepalive\n\n' })
    }
    if (url === root + 'missing-thumb.webp') {
      return route.fulfill({ status: 404, contentType: 'text/plain', body: 'Not found' })
    }
    return route.fulfill({ path: 'build/client' + new URL(url).pathname })
  })
  const click = (name: string) => page.getByRole('button', { name, exact: true }).click()
  const pins = (): Promise<Pin[]> =>
    page.evaluate((key) => (JSON.parse(localStorage.getItem(key) || '{}') as Library).pins, storageKey)
  const escape = () => page.keyboard.press('Escape')
  await page.goto(root)
  await page.locator('.tile').first().waitFor()
  assert.ok(await page.evaluate(() => document.body.scrollWidth <= innerWidth))
  const count = (await pins()).length
  // Verify uniform 3:4 portrait aspect ratio and smart framing behavior.
  const firstTileBox = await page.locator('.tile').first().boundingBox()
  assert.ok(firstTileBox)
  assert.ok(Math.abs(firstTileBox.height / firstTileBox.width - 4 / 3) < 0.05)

  const ytTile = page.locator('.tile').filter({ has: page.getByRole('button', { name: 'Inspect 0 to LSP : Neovim RC From Scratch' }) })
  await ytTile.locator('.media.framed.wide .ambient').waitFor()
  const ytTileBox = await ytTile.boundingBox()
  const ytSubjectBox = await ytTile.locator('.media.framed.wide .subject').boundingBox()
  assert.ok(ytTileBox && ytSubjectBox)
  assert.ok(ytSubjectBox.x >= ytTileBox.x - 1 && ytSubjectBox.x + ytSubjectBox.width <= ytTileBox.x + ytTileBox.width + 1)
  assert.ok(ytSubjectBox.y >= ytTileBox.y - 1 && ytSubjectBox.y + ytSubjectBox.height <= ytTileBox.y + ytTileBox.height + 1)

  const reelTile = page.locator('.tile').filter({ has: page.getByRole('button', { name: 'Inspect It’s just a little cold' }) })
  assert.equal(await reelTile.locator('.media.framed').count(), 0)
  const postTile = page.locator('.tile').filter({ has: page.getByRole('button', { name: 'Inspect Campeones del mundo' }) })
  assert.equal(await postTile.locator('.media.framed').count(), 0)

  if (!mobile) {
    const firstRowCount = await page.locator('.tile').evaluateAll((els) => {
      const tops = els.map((el) => Math.round(el.getBoundingClientRect().top))
      const firstTop = Math.min(...tops)
      return tops.filter((t) => Math.abs(t - firstTop) <= 1).length
    })
    assert.equal(firstRowCount, 7)

    await postTile.hover()
    const starBox = await postTile.locator('.star').boundingBox()
    const tickBox = await postTile.locator('.tick').boundingBox()
    assert.ok(starBox && tickBox)
    assert.ok(starBox.x + starBox.width < tickBox.x)
  }

  assert.equal(await page.getByRole('region', { name: 'GitHub thumbnails' }).count(), 0)
  await page.locator('.tile .overview').first().waitFor()
  await click('Inspect ThePrimeagen/harpoon')
  await page.locator('.cover .overview').waitFor()
  await click('Close inspector')
  await page.locator('aside[aria-label="Pin details"]').waitFor({ state: 'detached' })
  if (mobile) await click('Show sidebar')
  await click('GitHub')
  assert.equal(await page.getByRole('region', { name: 'GitHub thumbnails' }).count(), 0)
  if (mobile) await click('Show sidebar')
  await click('All pins')

  // Verify Notion sidebar motion on desktop (collapse -> hover float peek -> keep open inside -> dismiss on leave -> pin same element to dock -> Escape & Cmd/Ctrl+\) and overlay drawer on mobile.
  if (!mobile) {
    const mainEl = page.locator('main')
    await click('Hide sidebar')
    await page.locator('.sidebar-shell').waitFor({ state: 'detached' })
    await page.waitForTimeout(300)
    assert.ok(await page.evaluate(() => document.body.scrollWidth <= innerWidth))
    const mainBoxFull = await mainEl.boundingBox()
    assert.ok(mainBoxFull)

    // After collapsing, trigger morphs smoothly into a real hamburger (bars reach x2 >= 19.5).
    const trigger = page.getByRole('button', { name: 'Show sidebar', exact: true })
    assert.equal(await trigger.locator('svg').getAttribute('data-icon-state'), 'hamburger')
    await page.waitForFunction(() => {
      const lines = document.querySelectorAll('.sidebar-trigger svg > line')
      return lines.length === 3 && Number(lines[0].getAttribute('x2')) >= 19.5
    })

    // Hovering the hamburger button itself must NOT open the floating sidebar.
    await trigger.hover()
    await page.waitForTimeout(200)
    assert.equal(await page.locator('.sidebar-shell').count(), 0)

    // Moving mouse close to the left screen edge reveals floating sidebar without moving <main>.
    const floatingShell = page.locator('.sidebar-shell.floating')
    await page.mouse.move(8, 380)
    await floatingShell.waitFor()
    await page.waitForTimeout(280)
    const mainBoxPeek = await mainEl.boundingBox()
    assert.ok(mainBoxPeek)
    assert.ok(Math.abs(mainBoxPeek.x - mainBoxFull.x) < 1)
    assert.ok(Math.abs(mainBoxPeek.width - mainBoxFull.width) < 1)

    // Moving pointer inside or all the way against the left edge keeps it open.
    await floatingShell.hover({ position: { x: 80, y: 120 } })
    await page.waitForTimeout(260)
    assert.equal(await floatingShell.count(), 1)
    await page.mouse.move(1, 420)
    await page.waitForTimeout(260)
    assert.equal(await floatingShell.count(), 1)

    // Moving pointer away dismisses floating peek cleanly without moving <main>.
    await page.mouse.move(700, 420)
    await page.locator('.sidebar-shell').waitFor({ state: 'detached' })
    await page.waitForTimeout(100)
    const mainBoxAfterLeave = await mainEl.boundingBox()
    assert.ok(mainBoxAfterLeave && Math.abs(mainBoxAfterLeave.x - mainBoxFull.x) < 1)

    // Left-edge reveal -> press Escape dismisses peek & returns focus to trigger.
    await page.mouse.move(8, 380)
    await floatingShell.waitFor()
    await escape()
    await page.locator('.sidebar-shell').waitFor({ state: 'detached' })
    assert.ok(await trigger.evaluate((el) => document.activeElement === el))

    // Move away to reset suppressPeek, left-edge reveal -> Pin sidebar transitions the SAME DOM element into docked mode & shifts <main>.
    await page.mouse.move(700, 420)
    await page.mouse.move(8, 380)
    await floatingShell.waitFor()
    const shellHandle = await floatingShell.elementHandle()
    assert.ok(shellHandle)
    await click('Pin sidebar')
    await page.waitForTimeout(340)
    assert.ok(await shellHandle.evaluate((el) => el.isConnected && !el.classList.contains('floating')))
    const mainBoxDocked = await mainEl.boundingBox()
    assert.ok(mainBoxDocked)
    assert.ok(mainBoxDocked.x > mainBoxFull.x + 150)
    assert.ok(mainBoxDocked.width < mainBoxFull.width - 150)
    assert.ok(await page.evaluate(() => document.body.scrollWidth <= innerWidth))

    // Collapse again and click hamburger directly to dock (disabling hover mode).
    await click('Hide sidebar')
    await page.locator('.sidebar-shell').waitFor({ state: 'detached' })
    await click('Show sidebar')
    await page.locator('aside[aria-label="Library navigation"]').waitFor()
    await page.waitForTimeout(300)
    assert.equal(await page.locator('.sidebar-shell.floating').count(), 0)

    // Ctrl+\ toggles sidebar closed and back open.
    await page.keyboard.press('Control+\\')
    await page.locator('.sidebar-shell').waitFor({ state: 'detached' })
    await page.waitForTimeout(280)
    await page.keyboard.press('Control+\\')
    await page.locator('aside[aria-label="Library navigation"]').waitFor()
    await page.waitForTimeout(300)
  } else {
    await page.locator('.sidebar-shell').waitFor({ state: 'detached' })
    await click('Show sidebar')
    await page.locator('.sidebar-shell').waitFor()
    assert.ok(await page.evaluate(() => document.body.scrollWidth <= innerWidth))
    await page.getByRole('button', { name: 'Close sidebar', exact: true }).click({ position: { x: 350, y: 400 } })
    await page.locator('.sidebar-shell').waitFor({ state: 'detached' })
  }

  // Verify Quick Look via Space (hides source card, frame click doesn't dismiss, ArrowRight steps, Space closes).
  const harpoonBtn = page.getByRole('button', { name: 'Inspect ThePrimeagen/harpoon' })
  await harpoonBtn.focus()
  await page.keyboard.press(' ')
  const qlHarpoon = page.locator('dialog[aria-label="Preview ThePrimeagen/harpoon"]')
  await qlHarpoon.waitFor()
  await page.waitForTimeout(420)
  assert.equal(await page.locator('.tile.previewing-source').count(), 1)
  await qlHarpoon.locator('.frame').click()
  assert.equal(await qlHarpoon.count(), 1)
  await page.keyboard.press('ArrowRight')
  await page.locator('dialog[aria-label^="Preview "]').waitFor()
  assert.equal(await qlHarpoon.count(), 0)
  await page.keyboard.press(' ')
  await page.locator('dialog[aria-label^="Preview"]').waitFor({ state: 'detached' })

  await page.locator('.tile .item').first().click()
  await click('Expand preview')
  await page.locator('.stage img').waitFor()
  await page.keyboard.press('ArrowRight')
  await page.locator('.stage img[alt="Welcome to MKBHQ! The Ultimate Video Studio Tour"]').waitFor()
  await escape()
  await page.locator('dialog[aria-label^="Preview"]').waitFor({ state: 'detached' })
  await click('Close inspector')
  await page.locator('aside[aria-label="Pin details"]').waitFor({ state: 'detached' })

  // Verify macOS segmented view switcher on desktop.
  if (!mobile) {
    const seg = page.getByRole('radiogroup', { name: 'View mode' })
    await seg.getByRole('radio', { name: 'List' }).click()
    await page.locator('.row').first().waitFor()
    await seg.getByRole('radio', { name: 'Cards' }).click()
    await page.locator('.tile').first().waitFor()
  }

  // Verify Command Center lives in the bottom dock with no floating + Add pin tube.
  assert.equal(await page.locator('header.bar').getByRole('button', { name: 'Add pin' }).count(), 0)
  assert.equal(await page.locator('aside[aria-label="Library navigation"] input').count(), 0)
  const floatEl = page.locator('.float')
  const dock = page.locator('.dock')
  await dock.waitFor()
  assert.equal(await page.locator('.add-tube').count(), 0)
  const dockTrigger = dock.getByRole('button', { name: 'Open command center' })
  assert.equal(await dockTrigger.count(), 1)

  const restDockBox = await dock.boundingBox()
  assert.ok(restDockBox && restDockBox.y > height * 0.8)

  // Verify cycling placeholder text on desktop.
  if (!mobile) {
    const triggerText = (await dockTrigger.textContent()) || ''
    const initialHint = dockPlaceholders.find((h) => triggerText.includes(h))
    assert.ok(initialHint, 'Expected dock trigger to show one of dockPlaceholders')
    await page.waitForFunction(
      ({ current, all }) => {
        const text = document.querySelector('.dock-trigger')?.textContent || ''
        return all.some((h) => h !== current && text.includes(h))
      },
      { current: initialHint, all: [...dockPlaceholders] },
      { timeout: PLACEHOLDER_INTERVAL_MS + 1500 },
    )
  }

  // Open Command Center: opens directly in upper region while dock stays anchored at the bottom (never flies bottom-to-top).
  const cmdDialog = page.locator('[role="dialog"][aria-label="Command center"]')
  const cmdInput = cmdDialog.getByRole('combobox', { name: 'Command center search' })
  if (!mobile) {
    await page.keyboard.press('Control+k')
    await cmdDialog.waitFor()
    await page.keyboard.press('Control+k')
    await cmdDialog.waitFor({ state: 'detached' })
  }
  await dockTrigger.click()
  await cmdDialog.waitFor()
  await page.waitForTimeout(360)
  const cmdBox = await cmdDialog.boundingBox()
  const dockWhileOpen = await dock.boundingBox()
  assert.ok(cmdBox && cmdBox.y < height * 0.35)
  assert.ok(dockWhileOpen && dockWhileOpen.y > height * 0.8)
  assert.ok(await floatEl.evaluate((el) => el.classList.contains('receded')))

  // Verify Ctrl+N / Ctrl+P navigation in Command Center on desktop.
  if (!mobile) {
    assert.equal(await cmdInput.getAttribute('aria-activedescendant'), 'cmd-opt-0')
    await cmdInput.press('Control+n')
    assert.equal(await cmdInput.getAttribute('aria-activedescendant'), 'cmd-opt-1')
    await cmdInput.press('Control+p')
    assert.equal(await cmdInput.getAttribute('aria-activedescendant'), 'cmd-opt-0')
  }

  // Search pin -> Enter opens Quick Look preview directly.
  await cmdInput.fill('harpoon')
  const firstOpt = cmdDialog.locator('[role="option"]').first()
  await firstOpt.waitFor()
  assert.match((await firstOpt.textContent()) || '', /ThePrimeagen\/harpoon/)
  await cmdInput.press('Enter')
  await cmdDialog.waitFor({ state: 'detached' })
  const harpoonPreview = page.locator('dialog[aria-label="Preview ThePrimeagen/harpoon"]')
  await harpoonPreview.waitFor()
  await escape()
  await harpoonPreview.waitFor({ state: 'detached' })

  // Filter current gallery via Shift+Enter -> dock shows active filter with Clear search button.
  await dockTrigger.click()
  await cmdInput.fill('messi')
  await cmdInput.press('Shift+Enter')
  await cmdDialog.waitFor({ state: 'detached' })
  await page.waitForFunction(() => document.querySelectorAll('.tile').length < 10)
  assert.match((await dockTrigger.textContent()) || '', /messi/)
  await dock.getByRole('button', { name: 'Clear search' }).click()
  await page.waitForFunction(() => document.querySelectorAll('.tile').length > 10)

  // Switch scope, view, and theme via Command Center, then restore defaults.
  await dockTrigger.click()
  await cmdInput.fill('favorites')
  await cmdInput.press('Enter')
  await cmdDialog.waitFor({ state: 'detached' })
  assert.equal((await page.locator('header.bar h1').textContent())?.trim(), 'Favorites')

  await dockTrigger.click()
  await cmdInput.fill('list')
  await cmdInput.press('Enter')
  await cmdDialog.waitFor({ state: 'detached' })
  await page.locator('.row').first().waitFor()

  await dockTrigger.click()
  await cmdInput.fill('charcoal')
  await cmdInput.press('Enter')
  await cmdDialog.waitFor({ state: 'detached' })
  assert.equal(await page.evaluate(() => document.documentElement.dataset.theme), 'charcoal')

  await dockTrigger.click()
  await cmdInput.fill('daylight')
  await cmdInput.press('Enter')
  await cmdDialog.waitFor({ state: 'detached' })
  assert.equal(await page.evaluate(() => document.documentElement.dataset.theme), 'daylight')

  await dockTrigger.click()
  await cmdInput.fill('cards')
  await cmdInput.press('Enter')
  await cmdDialog.waitFor({ state: 'detached' })
  await page.locator('.tile').first().waitFor()

  await dockTrigger.click()
  await cmdInput.fill('all pins')
  await cmdInput.press('Enter')
  await cmdDialog.waitFor({ state: 'detached' })
  assert.equal((await page.locator('header.bar h1').textContent())?.trim(), 'All pins')

  // Inline Add pin sub-mode validation & dismissal.
  await dockTrigger.click()
  await cmdDialog.getByRole('option', { name: /Add pin/i }).first().click()
  await cmdDialog.getByRole('button', { name: 'Back to search' }).waitFor()
  await cmdDialog.getByLabel('Pin link').fill('example.com')
  await cmdDialog.getByRole('button', { name: 'Save pin' }).click()
  await cmdDialog.getByRole('alert').waitFor()
  await escape()
  await cmdDialog.waitFor({ state: 'detached' })

  // Verify N shortcut opens Add pin dialog.
  if (!mobile) {
    await page.keyboard.press('n')
    await page.locator('dialog[aria-label="Add pin"]').waitFor()
    await escape()
    await page.locator('dialog[aria-label="Add pin"]').waitFor({ state: 'detached' })
  }

  // Verify delayed custom tooltip on desktop (not instant, shows concise name after ~420ms, hides on Escape/unhover).
  if (!mobile) {
    const filterBtn = page.getByRole('button', { name: 'Filter pins' })
    await filterBtn.hover()
    assert.equal(await page.locator('[role="tooltip"].visible').count(), 0)
    await page.waitForTimeout(520)
    const tip = page.locator('[role="tooltip"].visible')
    await tip.waitFor()
    assert.equal((await tip.textContent())?.trim(), 'Filter')
    await escape()
    assert.equal(await page.locator('[role="tooltip"].visible').count(), 0)
    await page.locator('header.bar h1').hover()
    await filterBtn.hover()
    await page.waitForTimeout(520)
    await tip.waitFor()
    await page.locator('header.bar h1').hover()
    await page.waitForTimeout(150)
    assert.equal(await page.locator('[role="tooltip"].visible').count(), 0)
  }

  // Verify selecting a card morphs the SAME dock element into selection mode with red Delete button.
  const dockHandle = await dock.elementHandle()
  assert.ok(dockHandle)
  await page.locator('.tick').nth(0).click()
  await dock.getByText('1 selected').waitFor()
  assert.ok(await dockHandle.evaluate((el) => el.isConnected && el.classList.contains('selecting')))
  const delBtn = dock.locator('.delete-btn')
  assert.equal(await delBtn.count(), 1)
  const delColor = await delBtn.evaluate((el) => getComputedStyle(el).color)
  assert.notEqual(delColor, 'rgb(32, 32, 34)')
  if (!mobile) {
    // Shift extends from the last click (2), even when a later card (4) is selected.
    const ticks = page.locator('.tile .tick')
    await ticks.nth(4).click()
    await ticks.nth(2).click()
    await ticks.nth(1).click({ modifiers: ['Shift'] })
    await dock.getByText('4 selected').waitFor()
    const pressed = await ticks.evaluateAll((buttons) =>
      buttons.flatMap((button, i) => button.getAttribute('aria-pressed') === 'true' ? [i] : []),
    )
    assert.deepEqual(pressed, [0, 1, 2, 4])

    // Export follows gallery order, independent of the order of clicks.
    const [download] = await Promise.all([page.waitForEvent('download'), click('Export selection')])
    const exported = JSON.parse(await readFile(await download.path(), 'utf8')) as Pick<Library, 'pins'>
    const ids = await page.locator('.tile [data-pin-thumb]').evaluateAll((els) =>
      els.map((el) => el.getAttribute('data-pin-thumb')),
    )
    assert.deepEqual(exported.pins.map((pin) => pin.id), pressed.map((i) => ids[i]))

    await page.keyboard.press('Control+a')
    assert.equal(await page.locator('.tile.selected').count(), await ticks.count())
  }
  await dock.getByRole('button', { name: 'Clear selection' }).click()
  assert.equal(await page.locator('.tile.selected').count(), 0)
  await dock.getByRole('button', { name: 'Open command center' }).waitFor()
  assert.ok(await dockHandle.evaluate((el) => el.isConnected && !el.classList.contains('selecting')))

  // Verify Filter button active count badge.
  await click('Filter pins')
  await page.getByLabel('Source', { exact: true }).selectOption('GitHub')
  assert.equal(await page.locator('.filter-badge').textContent(), '1')
  await click('Clear filters')
  assert.equal(await page.locator('.filter-badge').count(), 0)
  await escape()

  // Verify View options visual Card shape chips, custom sliders, and Sidebar counts moved to Settings.
  await click('View options')
  const shapeGroup = page.getByRole('group', { name: 'Card shape' })
  assert.equal(await shapeGroup.getByRole('button').count(), 4)
  assert.equal(await page.locator('.popover input[type="range"]').count(), 2)
  assert.equal(await page.getByRole('switch', { name: /Sidebar counts/i }).count(), 0)
  await shapeGroup.getByRole('button', { name: 'Square' }).click()
  await page.waitForFunction(() => {
    const el = document.querySelector('.tile')
    if (!el) return false
    const r = el.getBoundingClientRect()
    return Math.abs(r.height / r.width - 1) < 0.05
  })
  await shapeGroup.getByRole('button', { name: 'Portrait' }).click()
  await click('List')
  await page.locator('.row').first().waitFor()
  await click('Cards')
  await escape()
  await page.locator('section.popover').waitFor({ state: 'detached' })

  // Verify inline editing in Inspector (title, note, tags).
  await page.getByRole('button', { name: 'Inspect Campeones del mundo' }).click()
  const titleInput = page.getByLabel('Pin title')
  await titleInput.fill('Campeones del mundo!')
  await titleInput.blur()
  assert.equal((await pins()).find((p) => p.id === 'starter-CmUv48DLvxd')?.title, 'Campeones del mundo!')
  await titleInput.fill('Campeones del mundo')
  await titleInput.blur()
  const noteInput = page.getByLabel('Note')
  await noteInput.fill('World Cup celebration')
  await noteInput.blur()
  assert.equal((await pins()).find((p) => p.id === 'starter-CmUv48DLvxd')?.note, 'World Cup celebration')
  await noteInput.fill('')
  await noteInput.blur()
  await page.locator('aside[aria-label="Pin details"] .chips').first().getByRole('button', { name: 'Add' }).click()
  const tagInput = page.getByLabel('Add tag')
  await tagInput.fill('trophy')
  await tagInput.press('Enter')
  assert.ok((await pins()).find((p) => p.id === 'starter-CmUv48DLvxd')?.tags.includes('trophy'))
  await page.getByRole('button', { name: 'Remove tag trophy' }).click()
  assert.ok(!(await pins()).find((p) => p.id === 'starter-CmUv48DLvxd')?.tags.includes('trophy'))
  await click('Close inspector')
  await page.locator('aside[aria-label="Pin details"]').waitFor({ state: 'detached' })

  // Verify tabbed Settings modal (General, Instagram DM, Data & Shortcuts).
  if (mobile) await click('Show sidebar')
  await click('Settings')
  const tablist = page.getByRole('tablist', { name: 'Settings sections' })
  assert.equal(await tablist.getByRole('tab').count(), 3)
  await page.getByRole('button', { name: /Sidebar counts/i }).click()
  await page.getByRole('button', { name: /Sidebar counts/i }).click()
  await tablist.getByRole('tab', { name: 'Instagram DM' }).click()
  await page.getByText('Instagram DM capture').waitFor()
  await tablist.getByRole('tab', { name: 'Data & Shortcuts' }).click()
  await page.getByText('Keyboard shortcuts').waitFor()
  await click('Close')
  await page.locator('dialog[aria-label="Library settings"]').waitFor({ state: 'detached' })
  await page.locator('.tick').nth(0).click()
  await page.locator('.tick').nth(1).click()
  await click('Add tags')
  await page.getByPlaceholder('Separate tags with commas').fill('research, inspiration')
  await click('Save')
  assert.ok((await pins()).slice(0, 2).every((p) => p.tags.includes('research')))
  await dockTrigger.click()
  await cmdDialog.getByRole('option', { name: /Add pin/i }).first().click()
  await cmdDialog.getByLabel('Pin link').fill('example.com')
  await cmdDialog.getByRole('button', { name: 'Save pin' }).click()
  await cmdDialog.getByRole('alert').waitFor()
  await cmdDialog.getByLabel('Pin link').fill('github.com/sveltejs/kit')
  await cmdDialog.getByRole('button', { name: 'Save pin' }).click()
  await page.getByRole('button', { name: 'Inspect SvelteKit' }).waitFor()
  await cmdDialog.waitFor({ state: 'detached' })
  await page.reload()
  await click('Inspect SvelteKit')
  await page.locator('.cover .overview').waitFor()
  assert.equal((await pins()).length, count + 1)
  await click('Move to trash')
  if (mobile) await click('Show sidebar')
  await click('Trash')
  await click('Restore SvelteKit')
  assert.equal((await pins())[0].deleted, false)

  // Verify direct URL paste add via Command Center.
  if (mobile) await click('Show sidebar')
  await click('All pins')
  await dockTrigger.click()
  await cmdInput.fill('github.com/vitejs/vite')
  await cmdInput.press('Enter')
  await cmdDialog.waitFor({ state: 'detached' })
  // Wait for enrichment to finish writing storage. The fallback "Inspect vitejs/vite" also matches a substring.
  await page.getByRole('button', { name: 'Inspect Vite', exact: true }).waitFor()
  await page.evaluate((key) => {
    const lib = JSON.parse(localStorage.getItem(key) || '{}') as Library
    lib.pins = lib.pins.filter((p) => p.key !== 'https://github.com/vitejs/vite')
    localStorage.setItem(key, JSON.stringify(lib))
  }, storageKey)
  await page.reload()
  await page.locator('.tile').first().waitFor()

  // Verify expired/invalid links are hidden by default, auto-detected on 404 image, and toggleable.
  if (mobile) await click('Show sidebar')
  await click('All pins')
  const validCount = await page.locator('.tile').count()
  await page.evaluate((key) => {
    const lib = JSON.parse(localStorage.getItem(key) || '{}') as Library
    const now = Date.now()
    const pastHex = Math.floor((now - 86400000) / 1000).toString(16).toUpperCase()
    lib.pins = [
      {
        id: 'test-login-wall',
        url: 'https://www.instagram.com/p/ExpiredLogin1/',
        source: 'Instagram',
        type: 'Post',
        title: 'Login · Instagram',
        key: 'https://instagram.com/p/ExpiredLogin1',
        note: '',
        favorite: false,
        tags: [],
        collections: [],
        date: now + 3,
      },
      {
        id: 'test-expired-cdn',
        url: 'https://www.instagram.com/reel/ExpiredCdn1/',
        source: 'Instagram',
        type: 'Reel',
        title: 'Expired CDN reel',
        key: 'https://instagram.com/reel/ExpiredCdn1',
        image: `https://scontent.cdninstagram.com/v/expired.jpg?oe=${pastHex}`,
        note: '',
        favorite: false,
        tags: [],
        collections: [],
        date: now + 2,
      },
      {
        id: 'test-404-img',
        url: 'https://www.instagram.com/p/BrokenThumb1/',
        source: 'Instagram',
        type: 'Post',
        title: 'Broken thumbnail post',
        key: 'https://instagram.com/p/BrokenThumb1',
        image: '/missing-thumb.webp',
        note: '',
        favorite: false,
        tags: [],
        collections: [],
        date: now + 1,
      },
      ...lib.pins,
    ]
    localStorage.setItem(key, JSON.stringify(lib))
  }, storageKey)
  await page.reload()
  await page.locator('.tile').first().waitFor()
  // The 404 image pin triggers onerror -> marks invalid: true and hides automatically.
  await page.waitForFunction(
    (expected) => document.querySelectorAll('.tile').length === expected,
    validCount,
  )
  assert.equal(await page.getByRole('button', { name: 'Inspect Login · Instagram' }).count(), 0)
  assert.equal(await page.getByRole('button', { name: 'Inspect Expired CDN reel' }).count(), 0)
  assert.equal(await page.getByRole('button', { name: 'Inspect Broken thumbnail post' }).count(), 0)
  const storedAfter404 = await pins()
  assert.equal(storedAfter404.find((p) => p.id === 'test-404-img')?.invalid, true)

  await click('View options')
  const expiredSwitch = page.getByRole('switch', { name: /Expired links/i })
  assert.equal(await expiredSwitch.isChecked(), false)
  await expiredSwitch.check()
  await page.getByRole('button', { name: 'Inspect Login · Instagram' }).waitFor()
  await page.getByRole('button', { name: 'Inspect Expired CDN reel' }).waitFor()
  await page.getByRole('button', { name: 'Inspect Broken thumbnail post' }).waitFor()
  assert.equal(await page.locator('.tile.unavailable .status-badge').count(), 3)
  assert.equal(await page.locator('.tile').count(), validCount + 3)

  await expiredSwitch.uncheck()
  await page.waitForFunction(
    (expected) => document.querySelectorAll('.tile').length === expected,
    validCount,
  )

  // Verify Theme picker replaced Background color input, live-previews on hover, persists across reload,
  // works in List view, and resets on Reset view.
  assert.equal(await page.locator('.popover input[type="color"]').count(), 0)
  const themeGroup = page.getByRole('group', { name: 'Theme' })
  assert.equal(await themeGroup.getByRole('button').count(), 6)

  const charcoalBtn = themeGroup.getByRole('button', { name: 'Warm Charcoal' })
  if (!mobile) {
    await charcoalBtn.hover()
    assert.equal(await page.evaluate(() => document.documentElement.dataset.theme), 'charcoal')
    assert.equal(
      await page.evaluate((key) => (JSON.parse(localStorage.getItem(key) || '{}') as Library).settings.theme, storageKey),
      'daylight',
    )
    await page.getByRole('button', { name: 'Reset view' }).hover()
    assert.equal(await page.evaluate(() => document.documentElement.dataset.theme), 'daylight')
  }

  await charcoalBtn.click()
  assert.equal(await page.evaluate(() => document.documentElement.dataset.theme), 'charcoal')
  assert.equal(await page.evaluate(() => getComputedStyle(document.documentElement).colorScheme), 'dark')
  await page.reload()
  await page.locator('.tile').first().waitFor()
  assert.equal(await page.evaluate(() => document.documentElement.dataset.theme), 'charcoal')

  await click('View options')
  await click('List')
  await page.locator('.row').first().waitFor()
  assert.equal(await page.getByRole('group', { name: 'Theme' }).getByRole('button').count(), 6)
  await click('Cards')
  await click('Reset view')
  assert.equal(await page.evaluate(() => document.documentElement.dataset.theme), 'daylight')
  assert.equal(
    await page.evaluate((key) => (JSON.parse(localStorage.getItem(key) || '{}') as Library).settings.theme, storageKey),
    'daylight',
  )
  await escape()

  // A distant card must reserve its caption before focus scrolls it into view.
  await page.evaluate((key) => {
    const lib = JSON.parse(localStorage.getItem(key) || '{}') as Library
    Object.assign(lib.settings, { columns: 3, titles: true, previews: false })
    localStorage.setItem(key, JSON.stringify(lib))
  }, storageKey)
  await page.reload()
  const distant = page.locator('.tile').last()
  await distant.waitFor()
  const reserved = await distant.boundingBox()
  assert.ok(reserved && reserved.y > height)
  const item = distant.locator('.item')
  await item.focus()
  const focused = await item.boundingBox()
  assert.ok(focused && focused.y < height && focused.y + focused.height > 0)
  // The reveal animation scales the item without changing its layout height.
  assert.equal(await item.evaluate((el) => el.clientHeight), reserved.height)
  await page.keyboard.press('Space')
  await page.locator('dialog[aria-label^="Preview "]').waitFor()
  await escape()
  await page.locator('dialog[aria-label^="Preview "]').waitFor({ state: 'detached' })

  await page.close()
  console.log(`Chrome ${width}×${height} passed`)
}

try {
  await check(1440, 900, false)
  await check(390, 844, true)
  assert.deepEqual(errors, [])
} finally {
  await browser.close()
}
