import { useEffect, useState } from 'react'
import { cachedLyrics, loadLyrics, type Lyrics } from '../lib/lyrics'
import type { NowPlayingSource, Track } from '../sources/types'
import { artTheme } from './useTheme'

export type LyricsState = { status: 'loading' } | { status: 'error' } | { status: 'ready'; lyrics: Lyrics }

const RETRY_MS = 8000
const PRELOAD_AFTER_MS = 4000
const LOADING = { status: 'loading' } as const

const hasLyrics = (track: Track | null): track is Track => track?.kind === 'song' || track?.kind === 'local'

/** Loads lyrics whenever the track changes, then preloads the next song's. */
export function useLyrics(track: Track | null, source: NowPlayingSource) {
  const [result, setResult] = useState<{ id: string; state: LyricsState } | null>(null)
  const [attempt, setAttempt] = useState(0)
  const id = hasLyrics(track) ? track.id : null

  useEffect(() => {
    if (!id || !hasLyrics(track)) return
    const abort = new AbortController()
    const timers: ReturnType<typeof setTimeout>[] = []

    loadLyrics(track, abort.signal).then(
      (lyrics) => {
        if (abort.signal.aborted) return
        setResult({ id, state: { status: 'ready', lyrics } })
        timers.push(setTimeout(() => void preloadNext(source), PRELOAD_AFTER_MS))
      },
      () => {
        if (abort.signal.aborted) return
        setResult({ id, state: { status: 'error' } })
        timers.push(setTimeout(() => setAttempt((n) => n + 1), RETRY_MS))
      },
    )
    return () => {
      abort.abort()
      timers.forEach(clearTimeout)
    }
    // The track object is rebuilt on every poll; only a new id means a new song.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [id, source, attempt])

  let state: LyricsState = LOADING
  if (id && result?.id === id) state = result.state
  else if (id) {
    const lyrics = cachedLyrics(id) // skips a loading flash for preloaded songs
    if (lyrics) state = { status: 'ready', lyrics }
  }
  return { state, retry: () => setAttempt((n) => n + 1) }
}

async function preloadNext(source: NowPlayingSource) {
  const next = await source.peekNext?.()
  if (!hasLyrics(next ?? null)) return
  if (next!.artUrl) void artTheme(next!.artUrl)
  await loadLyrics(next!).catch(() => undefined)
}
