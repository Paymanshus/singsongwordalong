import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import type { Track } from '../sources/types'
import { loadLyrics, pickBest, toLyrics, type LrclibRecord } from './lyrics'

const rec = (over: Partial<LrclibRecord>): LrclibRecord => ({
  id: 1,
  trackName: 'Song',
  artistName: 'Band',
  albumName: 'Album',
  duration: 200,
  instrumental: false,
  plainLyrics: 'hello',
  syncedLyrics: '[00:01.00]hello',
  ...over,
})
let n = 0
const track = (over: Partial<Track> = {}): Track => ({
  id: `t${n++}`,
  title: 'Song',
  artist: 'Band, Guest',
  album: 'Album',
  durationMs: 200_000,
  artUrl: null,
  kind: 'song',
  ...over,
})
const json = (body: unknown, status = 200) => new Response(JSON.stringify(body), { status })

describe('pickBest', () => {
  it('takes the closest duration', () => {
    const picked = pickBest([rec({ id: 1, duration: 205 }), rec({ id: 2, duration: 201 })], track())
    expect(picked?.id).toBe(2)
  })
  it('prefers synced lyrics over a closer plain match', () => {
    const picked = pickBest([rec({ id: 1, syncedLyrics: null }), rec({ id: 2, duration: 203 })], track())
    expect(picked?.id).toBe(2)
  })
  it('rejects other songs and other artists', () => {
    expect(pickBest([rec({ trackName: 'Song Two' }), rec({ artistName: 'Nobody' })], track())).toBeNull()
  })
  it('matches a remastered title', () => {
    expect(pickBest([rec({})], track({ title: 'Song - Remastered 2009' }))?.id).toBe(1)
  })
})

describe('toLyrics', () => {
  it('shows a badly mismatched recording as plain text', async () => {
    expect((await toLyrics(rec({ duration: 300 }), { durationMs: 200_000 })).kind).toBe('plain')
    expect((await toLyrics(rec({ duration: 300 }), { durationMs: 320_000, isVideo: true })).kind).toBe('synced')
  })
  it('reads word timings from a lyricsfile', async () => {
    const lyricsfile = `version: '1.0'\nlines:\n- text: It's on\n  start_ms: 1000\n  end_ms: 2000\n  words:\n  - text: 'It''s '\n    start_ms: 1000\n  - text: on\n    start_ms: 1500\n`
    const lyrics = await toLyrics(rec({ hasWordSync: true, lyricsfile }))
    expect(lyrics).toMatchObject({ kind: 'synced', lines: [{ text: "It's on", words: [{ text: "It's " }, { text: 'on' }] }, { text: '' }] })
  })
  it('falls back to LRC when the lyricsfile is broken', async () => {
    const lyrics = await toLyrics(rec({ hasWordSync: true, lyricsfile: ': : [' }))
    expect(lyrics).toMatchObject({ kind: 'synced', lines: [{ text: 'hello' }] })
  })
  it('recognises instrumentals', async () => {
    expect(await toLyrics(rec({ instrumental: true, plainLyrics: null, syncedLyrics: null }))).toEqual({ kind: 'instrumental' })
  })
})

describe('loadLyrics', () => {
  const fetchMock = vi.fn<typeof fetch>()
  beforeEach(() => {
    fetchMock.mockReset()
    vi.stubGlobal('fetch', fetchMock)
  })
  afterEach(() => vi.unstubAllGlobals())

  it('asks for the exact track first, with seconds and the main artist, then caches', async () => {
    fetchMock.mockResolvedValueOnce(json(rec({})))
    const t = track()
    expect((await loadLyrics(t)).kind).toBe('synced')
    const url = new URL(String(fetchMock.mock.calls[0]![0]))
    expect(url.pathname).toBe('/api/get')
    expect(Object.fromEntries(url.searchParams)).toEqual({ track_name: 'Song', artist_name: 'Band', album_name: 'Album', duration: '200' })
    await loadLyrics(t)
    expect(fetchMock).toHaveBeenCalledTimes(1)
  })
  it('falls back to search on a miss', async () => {
    fetchMock.mockResolvedValueOnce(json({}, 404)).mockResolvedValueOnce(json([rec({ duration: 202 })]))
    expect((await loadLyrics(track())).kind).toBe('synced')
  })
  it('keeps plain lyrics when search finds nothing synced', async () => {
    fetchMock.mockResolvedValueOnce(json(rec({ syncedLyrics: null }))).mockResolvedValueOnce(json([]))
    expect(await loadLyrics(track())).toEqual({ kind: 'plain', text: 'hello' })
  })
  it('keeps plain lyrics when search fails', async () => {
    fetchMock.mockResolvedValueOnce(json(rec({ syncedLyrics: null }))).mockResolvedValueOnce(json({}, 500))
    expect(await loadLyrics(track())).toEqual({ kind: 'plain', text: 'hello' })
  })
  it('throws on server errors and does not cache them', async () => {
    const t = track()
    fetchMock.mockResolvedValueOnce(json({}, 500))
    await expect(loadLyrics(t)).rejects.toThrow('500')
    fetchMock.mockResolvedValueOnce(json(rec({})))
    expect((await loadLyrics(t)).kind).toBe('synced')
  })
})
