import test from 'node:test'
import assert from 'node:assert/strict'
import { mkdtempSync, rmSync } from 'node:fs'
import { join } from 'node:path'
import { tmpdir } from 'node:os'
import { assertSafePublicUrl, isPrivateIp, isPublicHostname } from '../src/lib/server/ssrf.ts'
import { cacheExternalImage, MAX_BYTES } from '../src/lib/server/media-cache.ts'
import {
  appendPinsToServerLibrary,
  readServerLibrary,
  writeServerLibrary,
} from '../src/lib/server/library-store.ts'
import { GET as mediaGet } from '../src/routes/api/media/[file]/+server.ts'
import { POST as mediaCachePost } from '../src/routes/api/media/cache/+server.ts'
import { GET as libraryGet, PUT as libraryPut } from '../src/routes/api/library/+server.ts'
import { examples } from '../src/lib/examples.ts'
import { defaults } from '../src/lib/library.ts'
import type { CapturedItem, Library } from '../src/lib/types.ts'

const tempDir = mkdtempSync(join(tmpdir(), 'starlight-storage-media-test-'))
const mediaDirPath = join(tempDir, 'media')
const libraryFilePath = join(tempDir, 'library.json')

test.beforeEach(() => {
  process.env.STARLIGHT_MEDIA_DIR = mediaDirPath
  process.env.STARLIGHT_LIBRARY_FILE = libraryFilePath
  rmSync(mediaDirPath, { recursive: true, force: true })
  rmSync(libraryFilePath, { force: true })
})

test.after(() => {
  rmSync(tempDir, { recursive: true, force: true })
  delete process.env.STARLIGHT_MEDIA_DIR
  delete process.env.STARLIGHT_LIBRARY_FILE
})

test('SSRF guards classify private IPs, hostnames, and DNS resolutions accurately', async () => {
  for (const ip of [
    '127.0.0.1',
    '::1',
    '10.0.0.1',
    '172.16.0.1',
    '192.168.1.1',
    '169.254.169.254',
    'fe80::1',
    '100.64.0.1',
    'fc00::1',
    '::ffff:127.0.0.1',
    '::ffff:7f00:1',
  ]) {
    assert.equal(isPrivateIp(ip), true, `Expected ${ip} to be private`)
  }

  for (const ip of ['93.184.216.34', '2606:2800:220:1:248:1893:25c8:1946']) {
    assert.equal(isPrivateIp(ip), false, `Expected ${ip} to be public`)
  }

  for (const host of ['localhost', 'foo.local', '127.0.0.1', 'intranet']) {
    assert.equal(isPublicHostname(host), false, `Expected ${host} to be rejected`)
  }
  assert.equal(isPublicHostname('example.com'), true)

  await assert.rejects(
    assertSafePublicUrl(new URL('https://example.com/a'), async () => [{ address: '127.0.0.1', family: 4 }]),
    /private/i,
  )
  await assert.rejects(
    assertSafePublicUrl(new URL('https://example.com/b'), async () => [{ address: '169.254.169.254', family: 4 }]),
    /private/i,
  )
  await assert.doesNotReject(
    assertSafePublicUrl(new URL('https://example.com/c'), async () => [{ address: '93.184.216.34', family: 4 }]),
  )
})

test('media cache stores PNG/JPEG, deduplicates fetches, rejects SVG/HTML/oversized, and serves safely', async (t) => {
  const pngBytes = Uint8Array.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a, 0x01, 0x02])
  const fetchMock = t.mock.method(globalThis, 'fetch', async (target: string | URL | Request) => {
    const href = String(target)
    if (href.endsWith('/ok.png')) {
      return new Response(pngBytes, { headers: { 'content-type': 'image/png' } })
    }
    if (href.endsWith('/vector.svg')) {
      return new Response('<svg></svg>', { headers: { 'content-type': 'image/svg+xml' } })
    }
    if (href.endsWith('/page.html')) {
      return new Response('<html></html>', { headers: { 'content-type': 'text/html' } })
    }
    if (href.endsWith('/huge.png')) {
      const big = new Uint8Array(MAX_BYTES + 1024)
      return new Response(big, { headers: { 'content-type': 'image/png' } })
    }
    return new Response('not found', { status: 404 })
  })

  // First fetch stores PNG and returns /api/media/<hash>.png
  const cachedPath = await cacheExternalImage('https://example.com/ok.png')
  assert.ok(cachedPath)
  assert.match(cachedPath, /^\/api\/media\/[a-f0-9]{32}\.png$/)
  assert.equal(fetchMock.mock.callCount(), 1)

  // Second call hits disk cache without re-fetching
  const cachedAgain = await cacheExternalImage('https://example.com/ok.png')
  assert.equal(cachedAgain, cachedPath)
  assert.equal(fetchMock.mock.callCount(), 1)

  // Rejects SVG, HTML, and >5 MiB streams
  assert.equal(await cacheExternalImage('https://example.com/vector.svg'), null)
  assert.equal(await cacheExternalImage('https://example.com/page.html'), null)
  assert.equal(await cacheExternalImage('https://example.com/huge.png'), null)

  // GET /api/media/[file] serves cached bytes with immutable cache-control and nosniff
  const filename = cachedPath.split('/').at(-1)!
  const mediaRes = await mediaGet({ params: { file: filename } })
  assert.equal(mediaRes.status, 200)
  assert.equal(mediaRes.headers.get('content-type'), 'image/png')
  assert.equal(mediaRes.headers.get('cache-control'), 'public, max-age=31536000, immutable')
  assert.equal(mediaRes.headers.get('x-content-type-options'), 'nosniff')
  assert.deepEqual(new Uint8Array(await mediaRes.arrayBuffer()), pngBytes)

  // Path traversal and missing file return 404
  assert.equal((await mediaGet({ params: { file: '../secret' } })).status, 404)
  assert.equal(
    (await mediaGet({ params: { file: '0123456789abcdef0123456789abcdef.png' } })).status,
    404,
  )

  // POST /api/media/cache enforces same-origin
  const cacheUrl = new URL('https://starlight.test/api/media/cache')
  const crossOrigin = await mediaCachePost({
    request: new Request(cacheUrl, {
      method: 'POST',
      headers: { origin: 'https://evil.example', 'content-type': 'application/json' },
      body: JSON.stringify({ url: 'https://example.com/ok.png' }),
    }),
    url: cacheUrl,
  })
  assert.equal(crossOrigin.status, 403)
})

test('server library persistence API enforces same-origin, validates JSON, saves atomically, and appends captured pins', async () => {
  const libUrl = new URL('https://starlight.test/api/library')

  // Initially null
  const initialRes = await libraryGet()
  assert.equal(initialRes.status, 200)
  assert.deepEqual(await initialRes.json(), { library: null })

  // appendPinsToServerLibrary is a no-op when no server library file exists
  const sampleCaptured: CapturedItem = {
    id: 'cap-1',
    url: 'https://news.ycombinator.com/item?id=42005555',
    source: 'Hacker News',
    type: 'Discussion',
    title: 'Server Stored Discussion',
    key: 'hn:42005555',
    note: 'Great thread',
    tags: ['hn'],
    collectionHint: 'Development',
    capturedFrom: 'api',
    receivedAt: 1735500500000,
  }
  assert.equal(appendPinsToServerLibrary([sampleCaptured]), 0)

  const seed = examples()
  const validLibrary: Library = {
    pins: seed.pins.slice(0, 2),
    collections: seed.collections,
    settings: { ...defaults },
  }

  // Cross-origin PUT -> 403
  assert.equal(
    (
      await libraryPut({
        request: new Request(libUrl, {
          method: 'PUT',
          headers: { origin: 'https://evil.example', 'content-type': 'application/json' },
          body: JSON.stringify(validLibrary),
        }),
        url: libUrl,
      })
    ).status,
    403,
  )

  // Malformed JSON -> 400
  assert.equal(
    (
      await libraryPut({
        request: new Request(libUrl, {
          method: 'PUT',
          headers: { origin: libUrl.origin, 'content-type': 'application/json' },
          body: '{not-json',
        }),
        url: libUrl,
      })
    ).status,
    400,
  )

  // Valid PUT -> 200 with updatedAt, subsequent GET returns saved library
  const putRes = await libraryPut({
    request: new Request(libUrl, {
      method: 'PUT',
      headers: { origin: libUrl.origin, 'content-type': 'application/json' },
      body: JSON.stringify(validLibrary),
    }),
    url: libUrl,
  })
  assert.equal(putRes.status, 200)
  const putData = (await putRes.json()) as { ok: boolean; updatedAt: number }
  assert.equal(putData.ok, true)
  assert.equal(typeof putData.updatedAt, 'number')

  const loaded = (await (await libraryGet()).json()) as { library: Library | null }
  assert.ok(loaded.library)
  assert.equal(loaded.library.pins.length, 2)
  assert.equal(loaded.library.updatedAt, putData.updatedAt)

  // appendPinsToServerLibrary appends unseen pin, resolves collectionHint by name, and dedupes on repeat
  assert.equal(appendPinsToServerLibrary([sampleCaptured]), 1)
  assert.equal(appendPinsToServerLibrary([sampleCaptured]), 0)

  const afterAppend = readServerLibrary()
  assert.ok(afterAppend)
  const addedPin = afterAppend.pins.find((p) => p.key === 'hn:42005555')
  assert.ok(addedPin)
  assert.deepEqual(addedPin.collections, ['code'])
  assert.deepEqual(addedPin.tags, ['hn'])

  // writeServerLibrary round-trip sanity check
  const savedDirect = writeServerLibrary(afterAppend)
  assert.equal(savedDirect.pins.length, 3)
})
