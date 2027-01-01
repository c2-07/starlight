import assert from 'node:assert/strict'
import { mkdtempSync, rmSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import test, { type TestContext } from 'node:test'
import { setTimeout as delay } from 'node:timers/promises'
import { syncInstagramConversations } from '../src/lib/server/instagram-dm.ts'

const options = { token: 'mock', fetchPreview: async () => ({ title: 'preview' }) }

function mockGraph(t: TestContext, respond: (id: string, signal: AbortSignal) => Promise<Response>) {
  const dir = mkdtempSync(join(tmpdir(), 'instagram-sync-'))
  const original = process.env.STARLIGHT_INBOX_FILE
  process.env.STARLIGHT_INBOX_FILE = join(dir, 'inbox.json')
  t.after(() => {
    if (original === undefined) delete process.env.STARLIGHT_INBOX_FILE
    else process.env.STARLIGHT_INBOX_FILE = original
    rmSync(dir, { recursive: true, force: true })
  })
  const calls: string[] = []
  t.mock.method(globalThis, 'fetch', async (url: string, init: { signal: AbortSignal }) => {
    const id = new URL(url).pathname.split('/').at(-1)!
    calls.push(id)
    return respond(id, init.signal)
  })
  return calls
}

function messages(count: number) {
  return Response.json({ messages: { data: Array.from({ length: count }, (_, i) => ({ id: 'm' + i })) } })
}

function detail(id: string) {
  return Response.json({ from: { id: 'a', username: 'alice' }, message: 'https://github.com/foo/' + id })
}

test('slow Graph reads stay bounded and first occurrence wins despite drops and reordering', async (t) => {
  let active = 0
  let peak = 0
  const calls = mockGraph(t, async (id) => {
    if (id === 'conversations') return Response.json({ data: [{ id: 'a' }, { id: 'b' }, { id: 'c' }] })
    if (id === 'a') return messages(8)
    if (id === 'b') throw Error('dropped conversation')
    peak = Math.max(peak, ++active)
    await delay(id === 'm0' ? 30 : 2)
    active--
    if (id === 'm3') throw Error('dropped message')
    if (id === 'm4') return new Response('missing', { status: 404 })
    return detail(id === 'm1' ? 'm0' : id)
  })
  const items = await syncInstagramConversations({ ...options, maxConversations: 2, maxMessagesPerConversation: 6 })
  assert.equal(peak, 4)
  assert.deepEqual(calls, ['conversations', 'a', 'm0', 'm1', 'm2', 'm3', 'm4', 'm5', 'b'])
  assert.deepEqual(items.map((item) => item.mid), ['m0', 'm2', 'm5'])
})

for (const reason of ['abort', '429']) {
  test(`stops scheduling Graph batches on ${reason} and keeps completed messages`, async (t) => {
    const controller = new AbortController()
    const calls = mockGraph(t, async (id, signal) => {
      assert.equal(signal, controller.signal)
      if (id === 'conversations') return Response.json({ data: [{ id: 'a' }, { id: 'b' }] })
      if (id === 'a') return messages(10)
      if (id === 'm0') return detail(id)
      await delay(5)
      if (reason === 'abort') controller.abort()
      signal.throwIfAborted()
      return new Response('slow down', { status: 429 })
    })
    const items = await syncInstagramConversations({ ...options, signal: controller.signal })
    assert.deepEqual(calls, ['conversations', 'a', 'm0', 'm1', 'm2', 'm3'])
    assert.deepEqual(items.map((item) => item.mid), ['m0'])
  })
}

test('conversation list HTTP errors still reject sync', async (t) => {
  mockGraph(t, async () => new Response('failed', { status: 503 }))
  await assert.rejects(syncInstagramConversations(options), /HTTP 503/)
})
