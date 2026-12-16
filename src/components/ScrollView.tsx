import { useCallback, useEffect, useLayoutEffect, useRef, useState } from 'react'
import { useCurrentLine } from '../hooks/useCurrentLine'
import type { LyricLine } from '../lib/lrc'
import { Lyric, type Notes } from './Lyric'
import { Sweep } from './Sweep'

interface Props {
  lines: LyricLine[]
  getPosition: () => number
  running: boolean
  sweep: boolean
  notes: Notes | null
  /** Set while waiting for a tap on the line being sung. */
  onPickLine: ((line: LyricLine) => void) | null
}

const SETTLE_MS = 900

export function ScrollView({ lines, getPosition, running, sweep, notes, onPickLine }: Props) {
  const index = useCurrentLine(lines, getPosition, running)
  const scroller = useRef<HTMLDivElement>(null)
  const current = useRef<HTMLDivElement>(null)
  const [live, setLive] = useState(true)
  const autoUntil = useRef(0)

  const centre = useCallback((behavior: ScrollBehavior) => {
    const [box, line] = [scroller.current, current.current]
    if (!box || !line) return
    const still = window.matchMedia('(prefers-reduced-motion: reduce)').matches
    autoUntil.current = Date.now() + SETTLE_MS
    box.scrollTo({ top: line.offsetTop - (box.clientHeight - line.offsetHeight) / 2, behavior: still ? 'instant' : behavior })
  }, [])

  const first = useRef(true)
  useLayoutEffect(() => {
    if (live) centre(first.current ? 'instant' : 'smooth')
    first.current = false
  }, [index, live, centre])

  useEffect(() => {
    if (!live) return
    const observer = new ResizeObserver(() => centre('instant'))
    observer.observe(scroller.current!)
    return () => observer.disconnect()
  }, [live, centre])

  const release = () => setLive(false)
  return (
    <div className="scroll-wrap">
      <div
        ref={scroller}
        className={`scroller ${onPickLine ? 'is-picking' : ''}`}
        onWheel={release}
        onTouchMove={release}
        // Catches scrollbars and keys. Our own scrolling is excluded by time.
        onScroll={() => Date.now() > autoUntil.current && release()}
        tabIndex={0}
        role="region"
        aria-label="Lyrics"
      >
        {lines.map((line, i) => (
          <Lyric
            key={i}
            index={i}
            notes={notes}
            state={i === index ? 'is-current' : i < index ? 'is-past' : ''}
            blank={!line.text}
            lineRef={i === index || (index < 0 && i === 0) ? current : undefined}
            onPick={onPickLine && (() => onPickLine(line))}
          >
            {sweep && i === index && line.text ? (
              <Sweep line={line} next={lines[i + 1]} getPosition={getPosition} running={running} />
            ) : (
              line.text || '♪'
            )}
          </Lyric>
        ))}
      </div>
      {!live && (
        <button type="button" className="pill" onClick={() => setLive(true)}>Back to live</button>
      )}
    </div>
  )
}

export function PlainView({ lines, notes }: { lines: string[]; notes: Notes | null }) {
  return (
    <div className="scroller is-plain" tabIndex={0} role="region" aria-label="Lyrics">
      <p className="not-synced">Not synced: these lyrics have no timings, so scroll along yourself.</p>
      {lines.map((line, i) => <Lyric key={i} index={i} notes={notes}>{line || ' '}</Lyric>)}
    </div>
  )
}
