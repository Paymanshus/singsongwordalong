import { read, remove, write } from '../../lib/storage'

const CLIENT_ID: string = import.meta.env.VITE_SPOTIFY_CLIENT_ID ?? ''
const SCOPES = 'user-read-currently-playing user-read-playback-state'
const TOKEN_URL = 'https://accounts.spotify.com/api/token'

export const isConfigured = CLIENT_ID !== ''
export const redirectUri = (): string => import.meta.env.VITE_REDIRECT_URI || `${location.origin}/callback`

interface Tokens {
  access: string
  refresh: string
  expiresAt: number
}

/** Signing in again is the only fix. */
export class SignedOutError extends Error {}

const base64Url = (bytes: Uint8Array) =>
  btoa(String.fromCharCode(...bytes)).replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, '')
const random = (length: number) => base64Url(crypto.getRandomValues(new Uint8Array(length)))

export const hasTokens = () => read<Tokens>('spotify') !== null
export const signOut = () => remove('spotify')

export async function signIn() {
  const verifier = random(48)
  const state = random(16)
  // localStorage, not sessionStorage: iOS can return to the Home Screen app in a new session.
  write('pkce', { verifier, state })
  const digest = await crypto.subtle.digest('SHA-256', new TextEncoder().encode(verifier))
  location.assign(
    `https://accounts.spotify.com/authorize?${new URLSearchParams({
      client_id: CLIENT_ID,
      response_type: 'code',
      redirect_uri: redirectUri(),
      scope: SCOPES,
      state,
      code_challenge_method: 'S256',
      code_challenge: base64Url(new Uint8Array(digest)),
    })}`,
  )
}

/** Completes sign-in when the URL carries Spotify's reply. Returns an error message, if any. */
export async function finishSignIn(): Promise<string | null> {
  const params = new URLSearchParams(location.search)
  const code = params.get('code')
  const error = params.get('error')
  if (!params.has('state') || (!code && !error)) return null

  const pending = read<{ verifier: string; state: string }>('pkce')
  remove('pkce')
  history.replaceState(null, '', '/')
  if (error) return error === 'access_denied' ? 'Sign-in was cancelled.' : `Spotify refused the sign-in (${error}).`
  if (!pending || pending.state !== params.get('state')) return 'That sign-in link has expired. Try again.'

  try {
    await requestTokens({
      grant_type: 'authorization_code',
      code: code!,
      redirect_uri: redirectUri(),
      code_verifier: pending.verifier,
    })
    return null
  } catch {
    return 'Sign-in didn’t complete. Check the redirect URI in your Spotify app settings, then try again.'
  }
}

async function requestTokens(params: Record<string, string>, oldRefresh = ''): Promise<string> {
  const res = await fetch(TOKEN_URL, {
    method: 'POST',
    headers: { 'Content-Type': 'application/x-www-form-urlencoded' },
    body: new URLSearchParams({ client_id: CLIENT_ID, ...params }),
  })
  if (res.status === 400 || res.status === 401) {
    signOut() // expired after 180 days, revoked, or already replaced
    throw new SignedOutError('Spotify sign-in has expired')
  }
  if (!res.ok) throw new Error(`Spotify sign-in service returned ${res.status}`)
  const body = (await res.json()) as { access_token: string; expires_in: number; refresh_token?: string }
  write('spotify', {
    access: body.access_token,
    refresh: body.refresh_token ?? oldRefresh,
    expiresAt: Date.now() + body.expires_in * 1000,
  } satisfies Tokens)
  return body.access_token
}

const EARLY_MS = 60_000

/**
 * Returns a working access token, refreshing when it is about to expire or when the caller
 * reports that `rejected` got a 401.
 */
export async function accessToken(rejected?: string): Promise<string> {
  const usable = () => {
    const t = read<Tokens>('spotify')
    if (!t) throw new SignedOutError('Not signed in')
    return t.access !== rejected && t.expiresAt - Date.now() > EARLY_MS ? t.access : null
  }
  const refresh = async () => {
    // Re-check inside the lock: another tab may have refreshed, and refresh tokens are single use.
    const ready = usable()
    if (ready) return ready
    const { refresh: token } = read<Tokens>('spotify')!
    return requestTokens({ grant_type: 'refresh_token', refresh_token: token }, token)
  }
  return usable() ?? (navigator.locks ? navigator.locks.request('sl:spotify-refresh', refresh) : refresh())
}
