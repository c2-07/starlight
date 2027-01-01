import { json } from '@sveltejs/kit'
import {
  processDiscordInteraction,
  verifyDiscordSignature,
  type DiscordInteraction,
} from '../../../../lib/server/discord.ts'
import { getDiscordConfig } from '../../../../lib/server/integrations-store.ts'

export async function POST({ request }: { request: Request }): Promise<Response> {
  const rawBody = await request.text()
  const signature = request.headers.get('x-signature-ed25519') || ''
  const timestamp = request.headers.get('x-signature-timestamp') || ''
  const { publicKey } = getDiscordConfig()

  if (!publicKey || !verifyDiscordSignature(rawBody, signature, timestamp, publicKey)) {
    return json({ error: 'Invalid request signature' }, { status: 401 })
  }

  let interaction: DiscordInteraction
  try {
    interaction = JSON.parse(rawBody) as DiscordInteraction
  } catch {
    return json({ error: 'Invalid JSON' }, { status: 400 })
  }

  const response = await processDiscordInteraction(interaction)
  return json(response)
}
