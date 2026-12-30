import { exchangeCodeForAccount } from '../../../../lib/server/instagram-auth.ts'
import { safeTokenEqual } from '../../../../lib/server/instagram-dm.ts'

const STATE_COOKIE = 'starlight_ig_state'

interface CookieJar {
  get(name: string): string | undefined
  delete(name: string, opts: { path: string }): void
}

function seeOther(location: string): Response {
  return new Response(null, {
    status: 302,
    headers: { location, 'cache-control': 'no-store' },
  })
}

export async function GET({ url, cookies }: { url: URL; cookies: CookieJar }): Promise<Response> {
  const storedState = cookies.get(STATE_COOKIE)
  cookies.delete(STATE_COOKIE, { path: '/' })

  const error = url.searchParams.get('error')
  if (error) {
    const desc = url.searchParams.get('error_description') || error
    return seeOther(`/?ig_error=${encodeURIComponent(desc)}`)
  }

  const state = url.searchParams.get('state')
  const code = url.searchParams.get('code')
  if (!storedState || !safeTokenEqual(state, storedState)) {
    return seeOther('/?ig_error=Invalid+OAuth+state.+Please+try+connecting+again.')
  }
  if (!code) {
    return seeOther('/?ig_error=Missing+Instagram+authorization+code.')
  }

  try {
    const account = await exchangeCodeForAccount(code, url.origin)
    const label = account.username || account.userId || '1'
    return seeOther(`/?ig_connected=${encodeURIComponent(label)}`)
  } catch (err) {
    const message = err instanceof Error ? err.message : 'Could not connect Instagram account.'
    return seeOther(`/?ig_error=${encodeURIComponent(message)}`)
  }
}
