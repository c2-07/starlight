import { json } from '@sveltejs/kit'
import {
  getTelegramSecretToken,
  safeSecretEqual,
  setTelegramLastUpdateId,
} from '../../../../lib/server/integrations-store.ts'
import { processTelegramUpdate, type TelegramUpdate } from '../../../../lib/server/telegram.ts'

export async function POST({ request }: { request: Request }): Promise<Response> {
  const headerSecret = request.headers.get('x-telegram-bot-api-secret-token') || ''
  const activeSecret = getTelegramSecretToken(true)

  if (!safeSecretEqual(headerSecret, activeSecret)) {
    return json({ error: 'Unauthorized' }, { status: 401 })
  }

  let update: TelegramUpdate
  try {
    update = (await request.json()) as TelegramUpdate
  } catch {
    return json({ error: 'Invalid JSON' }, { status: 400 })
  }

  const items = await processTelegramUpdate(update)
  if (typeof update?.update_id === 'number') {
    setTelegramLastUpdateId(update.update_id)
  }

  return json({ ok: true, captured: items.length })
}
