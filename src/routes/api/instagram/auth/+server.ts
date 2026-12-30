import { randomBytes } from 'node:crypto'
import { buildInstagramAuthUrl, getInstagramOAuthConfig } from '../../../../lib/server/instagram-auth.ts'

const STATE_COOKIE = 'starlight_ig_state'

function seeOther(location: string): Response {
  return new Response(null, {
    status: 302,
    headers: { location, 'cache-control': 'no-store' },
  })
}

export function GET({
  url,
  cookies,
}: {
  url: URL
  cookies: { set(name: string, value: string, opts: Record<string, unknown>): void }
}): Response {
  const { configured } = getInstagramOAuthConfig(url.origin)
  if (!configured) {
    return seeOther('/?ig_error=Instagram+Business+Login+is+not+configured+on+the+server')
  }

  const state = randomBytes(24).toString('base64url')
  cookies.set(STATE_COOKIE, state, {
    path: '/',
    httpOnly: true,
    sameSite: 'lax',
    secure: url.protocol === 'https:',
    maxAge: 600,
  })

  return seeOther(buildInstagramAuthUrl(url.origin, state))
}
