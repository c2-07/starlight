import { listCaptured, subscribeCaptured } from '../../../../lib/server/instagram-inbox.ts'

export function GET({ request }: { request: Request }): Response {
  const encoder = new TextEncoder()
  let unsubscribe: (() => void) | null = null
  let heartbeat: ReturnType<typeof setInterval> | null = null

  const cleanup = (): void => {
    if (heartbeat) clearInterval(heartbeat)
    heartbeat = null
    unsubscribe?.()
    unsubscribe = null
  }

  const stream = new ReadableStream<Uint8Array>({
    start(controller) {
      const send = (event: string, data: unknown): void => {
        try {
          controller.enqueue(encoder.encode(`event: ${event}\ndata: ${JSON.stringify(data)}\n\n`))
        } catch {
          cleanup()
        }
      }

      const pending = listCaptured()
      if (pending.length) send('sync', pending)

      unsubscribe = subscribeCaptured((items) => send('captured', items))
      heartbeat = setInterval(() => {
        try {
          controller.enqueue(encoder.encode(': keepalive\n\n'))
        } catch {
          cleanup()
        }
      }, 25000)

      request.signal.addEventListener('abort', cleanup, { once: true })
    },
    cancel() {
      cleanup()
    },
  })

  return new Response(stream, {
    headers: {
      'content-type': 'text/event-stream; charset=utf-8',
      'cache-control': 'no-cache, no-transform',
      connection: 'keep-alive',
    },
  })
}
