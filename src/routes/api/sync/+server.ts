import { json } from '@sveltejs/kit'
import { addCaptured } from '../../../lib/server/capture-inbox.ts'
import { getSyncConfig } from '../../../lib/server/integrations-store.ts'
import { syncGitHubStars, syncRedditSaved, syncYouTubePlaylist } from '../../../lib/server/sync.ts'

interface SyncPostBody {
  provider?: unknown
  collection?: unknown
  limit?: unknown
}

export async function POST({ request, url }: { request: Request; url: URL }): Promise<Response> {
  const reply = (data: unknown, status = 200): Response =>
    json(data, { status, headers: { 'cache-control': 'no-store' } })

  if (request.headers.get('origin') !== url.origin) return reply({ error: 'Forbidden' }, 403)

  let body: SyncPostBody
  try {
    body = (await request.json()) as SyncPostBody
  } catch {
    return reply({ error: 'Invalid JSON' }, 400)
  }

  const provider = typeof body?.provider === 'string' ? body.provider.trim().toLowerCase() : ''
  const collection = typeof body?.collection === 'string' ? body.collection.trim() : undefined
  const limit = typeof body?.limit === 'number' && Number.isFinite(body.limit) ? body.limit : undefined
  const config = getSyncConfig()

  try {
    let items
    if (provider === 'github') {
      items = await syncGitHubStars({
        username: config.githubUsername,
        token: config.githubToken,
        limit,
        collection,
      })
    } else if (provider === 'reddit') {
      items = await syncRedditSaved({
        feedUrl: config.redditFeedUrl,
        username: config.redditUsername,
        token: config.redditToken,
        limit,
        collection,
      })
    } else if (provider === 'youtube') {
      items = await syncYouTubePlaylist({
        playlistId: config.youtubePlaylistId,
        apiKey: config.youtubeApiKey,
        limit,
        collection,
      })
    } else {
      return reply({ error: 'Unknown sync provider. Expected github, reddit, or youtube.' }, 400)
    }

    const added = addCaptured(items)
    return reply({ ok: true, count: added.length, items: added })
  } catch (err) {
    const message = err instanceof Error ? err.message : 'Sync failed.'
    return reply({ error: message }, 400)
  }
}
