// Exercise the production app with an isolated Chrome profile. All requests are
// fulfilled in memory from the build; no listener, Vite watcher or network API.
import { chromium } from 'playwright-core'
import assert from 'node:assert/strict'
import { server } from '../build/server/server.js'
import { storageKey } from '../src/lib/library.js'

const root = 'https://starlight.test/'
await server.init({ env: {} })
const response = await server.respond(new Request(root, { headers: { accept: 'text/html' } }), {
  getClientAddress: () => '127.0.0.1',
})
assert.equal(response.status, 200)
const html = await response.text()
const errors = []
const browser = await chromium.launch({ channel: 'chrome', headless: true })

async function check(width, height, mobile) {
  const page = await browser.newPage({
    viewport: { width, height }, isMobile: mobile, hasTouch: mobile, serviceWorkers: 'block',
    reducedMotion: mobile ? 'reduce' : 'no-preference',
  })
  page.setDefaultTimeout(5000)
  page.on('pageerror', error => errors.push(error.message))
  await page.route('**/*', route => {
    const url = route.request().url()
    if (!url.startsWith(root)) return route.abort()
    if (url === root) return route.fulfill({ contentType: 'text/html', body: html })
    if (url === root + 'api/preview') return route.fulfill({ json: { title: 'SvelteKit' } })
    return route.fulfill({ path: 'build/client' + new URL(url).pathname })
  })
  const click = name => page.getByRole('button', { name, exact: true }).click()
  const pins = () => page.evaluate(key => JSON.parse(localStorage.getItem(key)).pins, storageKey)
  const escape = () => page.keyboard.press('Escape')
  await page.goto(root)
  await page.locator('.tile').first().waitFor()
  assert.ok(await page.evaluate(() => document.body.scrollWidth <= innerWidth))
  const count = (await pins()).length
  const picker = page.getByRole('region', { name: 'GitHub thumbnails' })
  await picker.waitFor()
  await click('Social')
  assert.ok((await pins()).filter(p => p.source === 'GitHub').every(p => p.githubStyle === 'Social'))
  await click('Close thumbnail picker')
  await click('Inspect ThePrimeagen/harpoon')
  if (mobile) {
    const dock = await picker.boundingBox()
    const footer = await page.locator('aside footer').boundingBox()
    assert.ok(dock.x >= 0 && dock.x + dock.width <= width && dock.y + dock.height <= footer.y)
  }
  await click('Avatar')
  await page.locator('.cover img[src="/pins/avatar-ThePrimeagen.webp"]').waitFor()
  assert.equal((await pins()).filter(p => p.githubStyle === 'Avatar').length, 1)
  await click('Poster')
  await page.locator('.cover .poster').waitFor()
  await click('Apply to all')
  await click('Close thumbnail picker')
  await click('Change thumbnail')
  await click('Overview')
  await page.locator('.cover .overview').waitFor()
  await click('Close inspector')
  await page.reload()
  await page.locator('.tile .overview').first().waitFor()
  assert.equal(await picker.count(), 0)
  assert.equal((await pins()).find(p => p.title === 'ThePrimeagen/harpoon').githubStyle, 'Overview')
  assert.equal((await pins()).find(p => p.title === 'sveltejs/svelte').githubStyle, 'Poster')
  if (mobile) await click('Show sidebar')
  await click('GitHub')
  await picker.waitFor()
  await escape()
  await click('View options')
  await click('GitHub thumbnails')
  await picker.waitFor()
  await click('Close thumbnail picker')
  if (mobile) await click('Show sidebar')
  await click('All pins')
  await page.locator('.tile .item').first().click()
  await click('Expand preview')
  await page.locator('.stage img').waitFor()
  await page.keyboard.press('ArrowRight')
  await page.locator('.stage img[alt="Welcome to MKBHQ! The Ultimate Video Studio Tour"]').waitFor()
  await escape()
  await click('Close inspector')
  await click('View options')
  await click('List')
  await page.locator('.row').first().waitFor()
  await click('Cards')
  await escape()
  await page.locator('.tick').nth(0).click()
  await page.locator('.tick').nth(1).click()
  await click('Add tags')
  await page.getByPlaceholder('Separate tags with commas').fill('research, inspiration')
  await click('Save')
  assert.ok((await pins()).slice(0, 2).every(p => p.tags.includes('research')))
  await click('Add pin')
  await page.getByPlaceholder('Paste a link').fill('example.com')
  await click('Save pin')
  await page.getByRole('alert').waitFor()
  await page.getByPlaceholder('Paste a link').fill('github.com/sveltejs/kit')
  await click('Save pin')
  await page.getByRole('button', { name: 'Inspect SvelteKit' }).waitFor()
  await picker.waitFor()
  assert.equal((await pins())[0].githubStyle, 'Poster')
  await click('Overview')
  await page.reload()
  await click('Inspect SvelteKit')
  assert.equal((await pins())[0].githubStyle, 'Overview')
  assert.equal((await pins()).length, count + 1)
  await click('Move to trash')
  if (mobile) await click('Show sidebar')
  await click('Trash')
  await click('Restore SvelteKit')
  assert.equal((await pins())[0].deleted, false)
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
