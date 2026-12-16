import type { Annotation, Meaning } from '../../server/genius'
import type { Track } from '../sources/types'
import { Cache } from './storage'
import { cleanTitle, primaryArtist } from './text'

export type { Annotation, Meaning }

/** 'setup' means this site has no Genius key yet. */
export type MeaningResult = { status: 'ready'; meaning: Meaning } | { status: 'setup' } | { status: 'error' }

const WEEK = 7 * 86_400_000
const cache = new Cache<Meaning>('meaning', 40)

export function geniusSearchUrl(track: Pick<Track, 'title' | 'artist'>): string {
  return `https://genius.com/search?${new URLSearchParams({ q: `${cleanTitle(track.title)} ${primaryArtist(track.artist)}` })}`
}

/** The song's Genius page, description and annotations. */
export async function loadMeaning(track: Track, signal: AbortSignal): Promise<MeaningResult> {
  const hit = cache.get(track.id)
  if (hit) return { status: 'ready', meaning: hit }
  try {
    const res = await fetch(`/api/genius?${new URLSearchParams({ title: track.title, artist: track.artist })}`, { signal })
    // A host without Functions answers with the app's own HTML page.
    if (res.status === 501 || !res.headers.get('Content-Type')?.includes('json')) return { status: 'setup' }
    if (!res.ok) return { status: 'error' }
    const meaning = (await res.json()) as Meaning
    cache.set(track.id, meaning, meaning.song ? WEEK : WEEK / 7)
    return { status: 'ready', meaning }
  } catch {
    return { status: 'error' }
  }
}
