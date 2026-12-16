import { useEffect, useState, type SubmitEvent } from 'react'
import { saveLyrics, searchLyrics, toLyrics, type LrclibRecord } from '../lib/lyrics'
import { formatTime } from '../lib/text'
import type { Track } from '../sources/types'
import { Icon } from './Icon'

type Results = { status: 'idle' | 'searching' | 'failed' } | { status: 'done'; records: LrclibRecord[] }

const toTrack = (r: LrclibRecord): Track => ({
  id: `lrclib:${r.id}`,
  title: r.trackName,
  artist: r.artistName,
  album: r.albumName ?? '',
  durationMs: r.duration * 1000,
  artUrl: null,
  kind: 'song',
})

export function SongPicker({ onPick }: { onPick: (track: Track) => void }) {
  const [query, setQuery] = useState('')
  const [submitted, setSubmitted] = useState<{ query: string } | null>(null)
  const [results, setResults] = useState<Results>({ status: 'idle' })

  useEffect(() => {
    if (!submitted) return
    const abort = new AbortController()
    setResults({ status: 'searching' })
    searchLyrics(submitted.query, abort.signal).then(
      (records) => abort.signal.aborted || setResults({ status: 'done', records }),
      () => abort.signal.aborted || setResults({ status: 'failed' }),
    )
    return () => abort.abort()
  }, [submitted])

  const submit = (e: SubmitEvent<HTMLFormElement>) => {
    e.preventDefault()
    ;(document.activeElement as HTMLElement | null)?.blur() // drop the phone keyboard to show results
    if (query.trim()) setSubmitted({ query: query.trim() })
  }
  const pick = async (record: LrclibRecord) => {
    const track = toTrack(record)
    saveLyrics(track.id, await toLyrics(record))
    onPick(track)
  }

  return (
    <div className="picker">
      <form role="search" className="search" onSubmit={submit}>
        <input type="search" aria-label="Song or artist" placeholder="Song or artist" enterKeyHint="search" autoComplete="off" value={query} onChange={(e) => setQuery(e.target.value)} />
        <button type="submit" className="button" aria-label="Search"><Icon name="search" /></button>
      </form>
      <div aria-live="polite">
        {results.status === 'searching' && <p className="hint">Searching…</p>}
        {results.status === 'failed' && <p className="hint">The lyrics service didn’t answer. Try the search again.</p>}
        {results.status === 'done' && results.records.length === 0 && <p className="hint">No matches. Try the title and artist together.</p>}
      </div>
      {results.status === 'done' && (
        <ul className="results">
          {results.records.map((r) => (
            <li key={r.id}>
              <button type="button" onClick={() => void pick(r)}>
                <span className="result-title">{r.trackName}</span>
                <span className="result-meta">
                  {[r.artistName, r.albumName, formatTime(r.duration * 1000), !r.syncedLyrics && 'not synced'].filter(Boolean).join(' · ')}
                </span>
              </button>
            </li>
          ))}
        </ul>
      )}
    </div>
  )
}
