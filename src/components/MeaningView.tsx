import { useMemo, useRef, useState, type ReactNode } from 'react'
import { useCurrentLine } from '../hooks/useCurrentLine'
import type { MeaningState } from '../hooks/useMeaning'
import { matchFragments } from '../lib/annotations'
import type { LyricLine } from '../lib/lrc'
import { geniusSearchUrl, type Annotation, type Meaning } from '../lib/meaning'
import type { Track } from '../sources/types'
import type { Notes } from './Lyric'

const NO_ANNOTATIONS: Annotation[] = []
const NO_LINES: LyricLine[] = []

/**
 * Lyrics on one side, what they mean on the other. The panel follows the song from note to note
 * until a highlighted line is tapped, then stays on that one.
 */
export function MeaningView(props: {
  track: Track
  texts: string[]
  /** Omitted for lyrics without timings. */
  playhead?: { lines: LyricLine[]; getPosition: () => number; running: boolean }
  state: MeaningState
  onRetry: () => void
  children: (notes: Notes) => ReactNode
}) {
  const { state, texts, playhead } = props
  const meaning = state.status === 'ready' ? state.meaning : null
  const annotations = meaning?.annotations ?? NO_ANNOTATIONS
  const byLine = useMemo(() => matchFragments(texts, annotations.map((a) => a.fragment)), [texts, annotations])
  const current = useCurrentLine(playhead?.lines ?? NO_LINES, playhead?.getPosition ?? zero, playhead?.running ?? false)
  const [picked, setPicked] = useState<number[] | 'about' | null>(null)

  const followed = useMemo(() => {
    for (let i = current; i >= 0; i--) if (byLine.has(i)) return byLine.get(i)!
    return null
  }, [byLine, current])
  const open = picked === 'about' ? [] : (picked ?? followed ?? [])

  return (
    <div className="reading">
      {props.children({ byLine, open, onOpen: setPicked })}
      <NotePanel
        {...{ meaning, state, open }}
        track={props.track}
        pinned={picked !== null && playhead !== undefined}
        onFollow={() => setPicked(null)}
        onAbout={() => setPicked('about')}
        onRetry={props.onRetry}
      />
    </div>
  )
}

const zero = () => 0

function NotePanel(props: {
  track: Track
  state: MeaningState
  meaning: Meaning | null
  open: readonly number[]
  pinned: boolean
  onFollow: () => void
  onAbout: () => void
  onRetry: () => void
}) {
  const { state, meaning, open } = props
  const notes = open.map((i) => meaning!.annotations[i]!).filter(Boolean)
  const key = notes.map((n) => n.id).join() || 'about'
  const scroller = useRef<HTMLElement>(null)

  const body = () => {
    if (state.status === 'loading') return <p className="hint" role="status">Looking this up on Genius…</p>
    if (state.status === 'setup')
      return (
        <>
          <p>Meanings come from Genius, which needs a free key. Whoever runs this site adds it once, and the README says how.</p>
          <a className="text-link" href={geniusSearchUrl(props.track)} target="_blank" rel="noreferrer">Search Genius for this song</a>
        </>
      )
    if (state.status === 'error')
      return (
        <>
          <p>Genius didn’t answer.</p>
          <button type="button" className="button is-quiet" onClick={props.onRetry}>Try again</button>
        </>
      )
    if (!meaning?.song) return <p>Genius doesn’t have this song.</p>
    if (notes.length > 0)
      return notes.map((a) => (
        <article key={a.id} className="annotation">
          <blockquote>{a.fragment}</blockquote>
          {a.verified && <p className="verified">From the artist</p>}
          <p>{a.body}</p>
          <a className="text-link" href={a.url} target="_blank" rel="noreferrer">Read on Genius</a>
        </article>
      ))
    return (
      <article className="annotation">
        <p>{meaning.about || 'Nobody has written about the song as a whole.'}</p>
        <p className="hint">{meaning.annotations.length > 0 ? 'Tap a highlighted line to read about it.' : 'No lines have notes yet.'}</p>
        <a className="text-link" href={meaning.song.url} target="_blank" rel="noreferrer">Read on Genius</a>
      </article>
    )
  }

  return (
    <aside className="notes" aria-label="Meaning" ref={scroller}>
      <header className="notes-head">
        {/* Naming the page makes a wrong match obvious. */}
        <p>{meaning?.song ? `${meaning.song.title} by ${meaning.song.artist}` : 'Meaning'}</p>
        {notes.length > 0 && <button type="button" className="text-link" onClick={props.onAbout}>About the song</button>}
        {props.pinned && <button type="button" className="text-link" onClick={props.onFollow}>Follow along</button>}
      </header>
      <div key={key} className="notes-body">{body()}</div>
    </aside>
  )
}
