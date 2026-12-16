import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { positionAt } from '../../lib/clock'
import { read, write } from '../../lib/storage'
import { SpotifySource, toNowPlaying, toTrack } from './SpotifySource'

const song = (id: string, over = {}) => ({
  id,
  uri: `spotify:track:${id}`,
  name: `Song ${id}`,
  type: 'track' as const,
  duration_ms: 200_000,
  artists: [{ name: 'A' }, { name: 'B' }],
  album: { name: 'Album', images: [{ url: 'big', width: 640 }, { url: 'mid', width: 300 }] },
  ...over,
})
const playing = (id: string, progress_ms: number, over = {}) => ({
  timestamp: 1, // long ago, as Spotify sends it
  progress_ms,
  is_playing: true,
  currently_playing_type: 'track',
  item: song(id),
  ...over,
})
const json = (body: unknown, status = 200, headers = {}) => new Response(JSON.stringify(body), { status, headers })

describe('toNowPlaying', () => {
  it('maps a song', () => {
    expect(toNowPlaying(playing('x', 5000), 99)).toMatchObject({
      track: { id: 'x', artist: 'A, B', artUrl: 'mid', kind: 'song' }, positionMs: 5000, capturedAt: 99, isPlaying: true,
    })
  })
  it('handles nothing, ads, podcasts and local files', () => {
    expect(toNowPlaying(null, 0).track).toBeNull()
    expect(toNowPlaying(playing('x', 0, { item: null, currently_playing_type: 'unknown' }), 0).track).toBeNull()
    expect(toNowPlaying(playing('x', 0, { item: null, currently_playing_type: 'ad' }), 0).track?.kind).toBe('ad')
    const episode = { id: 'e', uri: 'u', name: 'Ep', type: 'episode', duration_ms: 1, show: { name: 'Show' }, images: [] }
    expect(toNowPlaying(playing('x', 0, { item: episode, currently_playing_type: 'episode' }), 0).track).toMatchObject({ kind: 'episode', artist: 'Show', artUrl: null })
    const local = song('', { id: null, is_local: true, uri: 'spotify:local:a', album: { name: '', images: [] } })
    expect(toNowPlaying(playing('x', 0, { item: local }), 0).track).toMatchObject({ id: 'spotify:local:a', kind: 'local', artUrl: null })
  })
})

describe('SpotifySource', () => {
  const fetchMock = vi.fn<typeof fetch>()
  let source: SpotifySource
  const tick = (ms: number) => vi.advanceTimersByTimeAsync(ms)
  const setHidden = (hidden: boolean) => {
    Object.defineProperty(document, 'hidden', { value: hidden, configurable: true })
    document.dispatchEvent(new Event('visibilitychange'))
  }

  beforeEach(() => {
    vi.useFakeTimers()
    vi.stubGlobal('fetch', fetchMock)
    fetchMock.mockReset()
    write('spotify', { access: 'old', refresh: 'r1', expiresAt: Date.now() + 3_600_000 })
    source = new SpotifySource()
  })
  afterEach(() => {
    setHidden(false)
    source.stop()
    vi.useRealTimers()
    vi.unstubAllGlobals()
    localStorage.clear()
  })

  it('polls every 3 seconds and keeps time in between', async () => {
    fetchMock.mockImplementation(async () => json(playing('x', 10_000)))
    source.start()
    await tick(0)
    expect(positionAt(source.getState().now, Date.now() + 1500)).toBe(11_500)
    await tick(2900)
    expect(fetchMock).toHaveBeenCalledTimes(1)
    await tick(200)
    expect(fetchMock).toHaveBeenCalledTimes(2)
  })

  it('stops while hidden and polls at once when visible again', async () => {
    fetchMock.mockImplementation(async () => json(playing('x', 10_000)))
    source.start()
    await tick(0)
    setHidden(true)
    await tick(60_000)
    expect(fetchMock).toHaveBeenCalledTimes(1)
    setHidden(false)
    await tick(0)
    expect(fetchMock).toHaveBeenCalledTimes(2)
  })

  it('checks again just after a song should end', async () => {
    fetchMock.mockImplementationOnce(async () => json(playing('x', 199_000)))
    fetchMock.mockImplementation(async () => json(playing('y', 300)))
    source.start()
    await tick(0)
    await tick(1450)
    expect(source.getState().now.track?.id).toBe('y')
  })

  it('re-checks quickly, but not endlessly, while Spotify still reports the finished song', async () => {
    fetchMock.mockImplementation(async () => json(playing('x', 200_000)))
    source.start()
    await tick(0)
    await tick(1500)
    expect(fetchMock).toHaveBeenCalledTimes(3)
    await tick(30_000)
    expect(fetchMock.mock.calls.length).toBeLessThan(18)
    fetchMock.mockImplementation(async () => json(playing('y', 300)))
    await tick(3000)
    expect(source.getState().now.track?.id).toBe('y')
  })

  it('holds the song through a short gap, then clears', async () => {
    fetchMock.mockImplementationOnce(async () => json(playing('x', 1000)))
    fetchMock.mockImplementation(async () => new Response(null, { status: 204 }))
    source.start()
    await tick(3100)
    expect(source.getState().now.track?.id).toBe('x')
    await tick(9000)
    expect(source.getState()).toMatchObject({ status: 'ready', now: { track: null } })
  })

  it('refreshes on a 401, retries, and stores the rotated token', async () => {
    fetchMock
      .mockResolvedValueOnce(json({}, 401))
      .mockResolvedValueOnce(json({ access_token: 'new', expires_in: 3600, refresh_token: 'r2' }))
      .mockResolvedValueOnce(json(playing('x', 1)))
    source.start()
    await tick(0)
    expect(source.getState().now.track?.id).toBe('x')
    expect(fetchMock.mock.calls[2]![1]!.headers).toEqual({ Authorization: 'Bearer new' })
    expect(read('spotify')).toMatchObject({ access: 'new', refresh: 'r2' })
  })

  it('asks for sign-in when the refresh token is dead', async () => {
    fetchMock.mockResolvedValueOnce(json({}, 401)).mockResolvedValueOnce(json({ error: 'invalid_grant' }, 400))
    source.start()
    await tick(10_000)
    expect(source.getState().status).toBe('signed-out')
    expect(fetchMock).toHaveBeenCalledTimes(2)
  })

  it('waits out Retry-After, even across a hide and show, and keeps the song on screen', async () => {
    fetchMock.mockResolvedValueOnce(json(playing('x', 1000)))
    fetchMock.mockResolvedValueOnce(json({}, 429, { 'Retry-After': '20' }))
    fetchMock.mockImplementation(async () => json(playing('x', 24_000)))
    source.start()
    await tick(3100)
    expect(source.getState()).toMatchObject({ status: 'waiting', now: { track: { id: 'x' } } })
    setHidden(true)
    setHidden(false)
    await tick(15_000)
    expect(fetchMock).toHaveBeenCalledTimes(2)
    await tick(6000)
    expect(source.getState().status).toBe('ready')
  })

  it('keeps the song and retries after a network failure', async () => {
    fetchMock.mockResolvedValueOnce(json(playing('x', 1000)))
    fetchMock.mockRejectedValueOnce(new TypeError('offline'))
    fetchMock.mockImplementation(async () => json(playing('x', 7000)))
    source.start()
    await tick(3100)
    expect(source.getState()).toMatchObject({ status: 'error', now: { track: { id: 'x' } } })
    await tick(3100)
    expect(source.getState().status).toBe('ready')
  })
})

describe('music videos', () => {
  const item = (url: string, width: number, height: number) => ({
    id: 'a', uri: 'spotify:track:a', name: 'Song', type: 'track' as const, duration_ms: 1000, album: { name: 'Album', images: [{ url, width, height }] },
  })
  it('are told apart from audio by their artwork', () => {
    expect(toTrack(item('https://i.scdn.co/image/ab6742d3000053b7aa', 640, 640)).isVideo).toBe(true)
    expect(toTrack(item('https://i.scdn.co/image/other', 1280, 720)).isVideo).toBe(true)
    expect(toTrack(item('https://i.scdn.co/image/ab67616d0000b273aa', 640, 594)).isVideo).toBeUndefined()
  })
})
