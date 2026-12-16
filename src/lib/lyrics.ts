import type { Track } from '../sources/types'
import { parseLrc, tidyLines, type LyricLine, type LyricWord } from './lrc'
import { Cache } from './storage'
import { cleanTitle, primaryArtist, sameArtist, sameTitle } from './text'

const API = 'https://lrclib.net/api'

export interface LrclibRecord {
  id: number
  trackName: string
  artistName: string
  albumName: string | null
  duration: number
  instrumental: boolean
  plainLyrics: string | null
  syncedLyrics: string | null
  hasWordSync?: boolean
  /** YAML with word timings, on records that have them. */
  lyricsfile?: string | null
}

export type Lyrics =
  | { kind: 'synced'; lines: LyricLine[] }
  | { kind: 'plain'; text: string }
  | { kind: 'instrumental' }
  | { kind: 'none' }

const DAY = 86_400_000
const cache = new Cache<Lyrics>('lyrics', 120)

export const cachedLyrics = (id: string) => cache.get(id)

export function saveLyrics(id: string, lyrics: Lyrics) {
  // Missing or unsynced lyrics may improve later, so look again sooner.
  const days = { synced: 90, instrumental: 90, plain: 3, none: 0.25 }[lyrics.kind]
  cache.set(id, lyrics, days * DAY)
}

/** Finds lyrics for a track: cache, then exact match, then search. Throws on network failure. */
export async function loadLyrics(track: Track, signal?: AbortSignal): Promise<Lyrics> {
  const hit = cache.get(track.id)
  if (hit) return hit
  const record = await findRecord(track, signal)
  const lyrics = record ? await toLyrics(record, track) : ({ kind: 'none' } as const)
  saveLyrics(track.id, lyrics)
  return lyrics
}

async function findRecord(track: Track, signal?: AbortSignal): Promise<LrclibRecord | null> {
  const artist = primaryArtist(track.artist)
  const exact = await request<LrclibRecord>(
    '/get',
    {
      track_name: track.title,
      artist_name: artist,
      album_name: track.album,
      duration: String(Math.round(track.durationMs / 1000)),
    },
    signal,
  )
  if (exact && (exact.syncedLyrics || exact.instrumental)) return exact

  // Titles like "Song - Remastered 2009" often only match once cleaned up.
  let best: LrclibRecord | null = null
  for (const title of new Set([track.title, cleanTitle(track.title)])) {
    try {
      const found = await request<LrclibRecord[]>('/search', { track_name: title, artist_name: artist }, signal)
      best = pickBest(found ?? [], track)
    } catch (error) {
      if (exact) return exact // plain lyrics in hand beat an error
      throw error
    }
    if (best?.syncedLyrics) return best
  }
  return exact ?? best
}

export async function searchLyrics(query: string, signal?: AbortSignal): Promise<LrclibRecord[]> {
  const found = await request<LrclibRecord[]>('/search', { q: query }, signal)
  return (found ?? []).filter((r) => r.syncedLyrics || r.plainLyrics)
}

async function request<T>(path: string, params: Record<string, string>, signal?: AbortSignal): Promise<T | null> {
  const timeout = AbortSignal.timeout(12_000)
  const res = await fetch(`${API}${path}?${new URLSearchParams(params)}`, {
    signal: signal ? AbortSignal.any([signal, timeout]) : timeout,
  })
  if (res.status === 404 || res.status === 400) return null
  if (!res.ok) throw new Error(`LRCLIB returned ${res.status}`)
  return (await res.json()) as T
}

/** Beyond this the recording is probably a different cut, so its timings would be wrong. */
const MAX_SYNC_GAP_S = 10
/** Videos add intros and breaks. Their lyrics stay synced, and a tap lines them up. */
const MAX_VIDEO_GAP_S = 180

const maxGap = (track: { isVideo?: boolean }) => (track.isVideo ? MAX_VIDEO_GAP_S : MAX_SYNC_GAP_S)

/** The right song with the closest duration, preferring one with usable timings. */
export function pickBest(records: LrclibRecord[], track: Pick<Track, 'title' | 'artist' | 'durationMs' | 'isVideo'>) {
  const gap = (r: LrclibRecord) => Math.abs(r.duration - track.durationMs / 1000)
  const usable = (r: LrclibRecord) => Boolean(r.syncedLyrics) && gap(r) <= maxGap(track)
  const matches = records.filter(
    (r) =>
      (r.syncedLyrics || r.plainLyrics || r.instrumental) &&
      sameTitle(r.trackName, track.title) &&
      sameArtist(r.artistName, track.artist),
  )
  matches.sort(
    (a, b) =>
      Number(usable(b)) - Number(usable(a)) ||
      gap(a) - gap(b) ||
      Number(b.hasWordSync ?? false) - Number(a.hasWordSync ?? false),
  )
  return matches[0] ?? null
}

export async function toLyrics(record: LrclibRecord, track?: Pick<Track, 'durationMs' | 'isVideo'>): Promise<Lyrics> {
  const fits = !track?.durationMs || Math.abs(record.duration - track.durationMs / 1000) <= maxGap(track)
  if (record.syncedLyrics && fits) {
    const lines = tidyLines((await parseLyricsfile(record)) ?? parseLrc(record.syncedLyrics))
    if (lines.some((l) => l.text)) return { kind: 'synced', lines }
  }
  if (record.plainLyrics?.trim()) return { kind: 'plain', text: record.plainLyrics.trim() }
  if (record.instrumental) return { kind: 'instrumental' }
  return { kind: 'none' }
}

interface Lyricsfile {
  lines?: { text?: string; start_ms?: number; end_ms?: number; words?: { text?: string; start_ms?: number }[] }[]
}

/** LRCLIB's own format carries word timings that plain LRC drops. */
async function parseLyricsfile(record: LrclibRecord): Promise<LyricLine[] | null> {
  if (!record.hasWordSync || !record.lyricsfile) return null
  try {
    const { parse } = await import('yaml')
    const file = parse(record.lyricsfile) as Lyricsfile
    const lines: LyricLine[] = []
    for (const line of file.lines ?? []) {
      if (typeof line.start_ms !== 'number') return null
      const words = (line.words ?? []).filter(
        (w): w is { text: string; start_ms: number } => typeof w.start_ms === 'number' && w.text != null,
      )
      lines.push({
        timeMs: line.start_ms,
        text: String(line.text ?? '').trim(),
        ...(typeof line.end_ms === 'number' && { endMs: line.end_ms }),
        ...(words.length > 0 && {
          words: words.map((w): LyricWord => ({ timeMs: w.start_ms, text: String(w.text) })),
        }),
      })
      // This format has no blank lines, so mark where singing stops.
      if (typeof line.end_ms === 'number') lines.push({ timeMs: line.end_ms, text: '' })
    }
    return lines.length ? lines.sort((a, b) => a.timeMs - b.timeMs) : null
  } catch {
    return null
  }
}

export function webSearchUrl(track: Pick<Track, 'title' | 'artist'>): string {
  return `https://www.google.com/search?${new URLSearchParams({ q: `${track.title} ${track.artist} lyrics` })}`
}
