import { useCallback, useEffect, useState } from 'react'
import { loadMeaning, type MeaningResult } from '../lib/meaning'
import type { Track } from '../sources/types'

export type MeaningState = MeaningResult | { status: 'loading' }

const LOADING = { status: 'loading' } as const

/** Looks the song up on Genius, but only while Meaning is switched on. */
export function useMeaning(track: Track | null, enabled: boolean) {
  const [found, setFound] = useState<{ id: string; result: MeaningResult } | null>(null)
  const [attempt, setAttempt] = useState(0)
  const id = enabled && (track?.kind === 'song' || track?.kind === 'local') ? track.id : null

  useEffect(() => {
    if (!id || !track) return
    const abort = new AbortController()
    void loadMeaning(track, abort.signal).then((result) => abort.signal.aborted || setFound({ id, result }))
    return () => abort.abort()
    // The track object is rebuilt on every poll; only a new id means a new song.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [id, attempt])

  const state: MeaningState = id && found?.id === id ? found.result : LOADING
  const retry = useCallback(() => {
    setFound(null)
    setAttempt((n) => n + 1)
  }, [])
  return { state, retry }
}
