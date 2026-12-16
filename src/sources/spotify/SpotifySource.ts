import { positionAt, reconcile } from '../../lib/clock'
import { BaseSource, NOTHING, type NowPlaying, type Track } from '../types'
import { accessToken, hasTokens, SignedOutError, signOut } from './auth'

const API = 'https://api.spotify.com/v1/me/player'
const POLL_MS = 3000
/** Keep showing the last song through the brief gap Spotify reports between tracks. */
const GAP_GRACE_MS = 8000
/** Spotify can report the old song for a moment after it ends, so ask again quickly, a few times. */
const END_POLL_MS = 700
const MAX_END_POLLS = 6

interface SpotifyImage {
  url: string
  width: number | null
  height?: number | null
}

interface SpotifyItem {
  id: string | null
  uri: string
  name: string
  type: 'track' | 'episode'
  duration_ms: number
  is_local?: boolean
  artists?: { name: string }[]
  album?: { name: string; images: SpotifyImage[] }
  show?: { name: string }
  images?: SpotifyImage[]
  external_urls?: { spotify?: string }
}

interface PlaybackResponse {
  progress_ms: number | null
  is_playing: boolean
  currently_playing_type: string
  item: SpotifyItem | null
}

/**
 * Spotify calls music videos plain tracks, with nothing documented to tell them apart. What does
 * differ is the artwork: a widescreen frame, stored under its own image prefix.
 */
const isVideoArt = ({ url, width, height }: SpotifyImage) =>
  url.includes('/ab6742d3') || (width != null && height != null && width / height > 1.5)

export function toTrack(item: SpotifyItem): Track {
  const images = item.album?.images ?? item.images ?? []
  const episode = item.type === 'episode'
  return {
    id: item.id ?? item.uri, // local files have no id
    title: item.name,
    artist: episode ? (item.show?.name ?? '') : (item.artists ?? []).map((a) => a.name).filter(Boolean).join(', '),
    album: episode ? '' : (item.album?.name ?? ''),
    durationMs: item.duration_ms,
    artUrl: (images.find((i) => (i.width ?? 0) <= 320) ?? images[0])?.url ?? null,
    kind: episode ? 'episode' : item.is_local ? 'local' : 'song',
    url: item.external_urls?.spotify,
    ...(!episode && images.some(isVideoArt) && { isVideo: true }),
  }
}

const AD: Track = { id: 'ad', title: 'Ad break', artist: '', album: '', durationMs: 0, artUrl: null, kind: 'ad' }

/**
 * capturedAt comes from our own clock, not the response's `timestamp`: Spotify documents that
 * field as when playback last changed state, not when progress_ms was read.
 */
export function toNowPlaying(body: PlaybackResponse | null, capturedAt: number): NowPlaying {
  if (!body) return { ...NOTHING, capturedAt }
  const track = body.currently_playing_type === 'ad' ? AD : body.item ? toTrack(body.item) : null
  if (!track) return { ...NOTHING, capturedAt }
  return { track, positionMs: body.progress_ms ?? 0, capturedAt, isPlaying: body.is_playing, confidence: 1 }
}

class RateLimited extends Error {
  constructor(readonly seconds: number) {
    super('rate limited')
  }
}

export class SpotifySource extends BaseSource {
  readonly id = 'spotify' as const
  private timer: ReturnType<typeof setTimeout> | undefined
  private run = 0 // bumping this makes any request in flight irrelevant
  private active = false
  private failures = 0
  private resumeAt = 0
  private lastTrackAt = 0
  private endPolls = 0

  start() {
    this.active = true
    document.addEventListener('visibilitychange', this.onVisibility)
    this.emit({ status: hasTokens() ? 'connecting' : 'signed-out', now: NOTHING })
    this.restart()
  }

  stop() {
    this.active = false
    document.removeEventListener('visibilitychange', this.onVisibility)
    this.halt()
  }

  signOut() {
    this.halt()
    signOut()
    this.emit({ status: 'signed-out', now: NOTHING })
  }

  async peekNext(): Promise<Track | null> {
    try {
      const res = await this.request('/queue')
      const next = res && ((await res.json()) as { queue?: SpotifyItem[] }).queue?.[0]
      return next && next.type === 'track' ? toTrack(next) : null
    } catch {
      return null // preloading is optional
    }
  }

  private halt() {
    this.run++
    clearTimeout(this.timer)
  }

  private onVisibility = () => this.restart()

  private restart() {
    this.halt()
    if (this.active && !document.hidden && hasTokens()) {
      const wait = Math.max(0, this.resumeAt - Date.now())
      this.timer = setTimeout(() => void this.poll(this.run), wait)
    }
  }

  private async poll(run: number) {
    let delay = POLL_MS
    try {
      const sentAt = Date.now()
      const res = await this.request('/currently-playing?additional_types=track,episode')
      const capturedAt = (sentAt + Date.now()) / 2
      const body = res ? ((await res.json()) as PlaybackResponse) : null
      if (run !== this.run) return
      this.failures = 0
      this.accept(toNowPlaying(body, capturedAt))
      delay = this.nextDelay()
    } catch (error) {
      if (run !== this.run) return
      if (error instanceof SignedOutError) {
        this.emit({ status: 'signed-out', message: 'Your Spotify sign-in has expired.', now: NOTHING })
        return
      }
      delay = this.fail(error)
    }
    this.timer = setTimeout(() => void this.poll(run), delay)
  }

  private accept(next: NowPlaying) {
    const { now } = this.state
    if (next.track) this.lastTrackAt = Date.now()
    else if (now.track && Date.now() - this.lastTrackAt < GAP_GRACE_MS) {
      this.emit({ status: 'ready', now })
      return
    }
    this.emit({ status: 'ready', now: reconcile(now, next) })
  }

  /** Polls right after the song should end, so the next lyrics load without a full wait. */
  private nextDelay(): number {
    const { now } = this.state
    if (!now.isPlaying || !now.track?.durationMs) return POLL_MS
    const left = now.track.durationMs - positionAt(now, Date.now())
    if (left > END_POLL_MS) {
      this.endPolls = 0
      return Math.min(POLL_MS, left + 300)
    }
    return ++this.endPolls <= MAX_END_POLLS ? END_POLL_MS : POLL_MS
  }

  private fail(error: unknown): number {
    this.failures++
    if (error instanceof RateLimited) {
      const wait = error.seconds * 1000
      this.resumeAt = Date.now() + wait
      const until = new Date(this.resumeAt).toLocaleTimeString([], { hour: 'numeric', minute: '2-digit' })
      const message =
        error.seconds > 30 ? `Spotify asked for a pause. Checking again at ${until}.` : 'Spotify asked for a short pause.'
      this.emit({ status: 'waiting', message, now: this.state.now })
      return wait
    }
    const message =
      error instanceof Forbidden
        ? 'Spotify won’t share playback for this account. In the Spotify dashboard, add it under User Management and check the app owner has Premium.'
        : navigator.onLine
          ? 'Can’t reach Spotify. Trying again.'
          : 'You’re offline. Lyrics will catch up when you reconnect.'
    this.emit({ status: 'error', message, now: this.state.now })
    return Math.min(30_000, POLL_MS * 2 ** (this.failures - 1))
  }

  /** Returns null for "nothing playing". Refreshes the token and retries once on a 401. */
  private async request(path: string): Promise<Response | null> {
    const send = (token: string) =>
      fetch(API + path, { headers: { Authorization: `Bearer ${token}` }, signal: AbortSignal.timeout(10_000) })
    const token = await accessToken()
    let res = await send(token)
    if (res.status === 401) res = await send(await accessToken(token))
    if (res.status === 204) return null
    if (res.status === 429) throw new RateLimited(Math.max(1, Number(res.headers.get('Retry-After')) || 5))
    if (res.status === 403) throw new Forbidden()
    if (!res.ok) throw new Error(`Spotify returned ${res.status}`)
    return res
  }
}

class Forbidden extends Error {}
