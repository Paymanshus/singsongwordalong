import { useEffect, useState } from 'react'
import { findCurrentLine, type LyricLine } from '../lib/lrc'

/** Follows playback every frame, but re-renders only when the line changes. */
export function useCurrentLine(lines: readonly LyricLine[], getPosition: () => number, running: boolean): number {
  const [index, setIndex] = useState(() => findCurrentLine(lines, getPosition()))
  useFrame(() => setIndex(findCurrentLine(lines, getPosition())), running, [lines, getPosition])
  return index
}

/** Runs `tick` once, then on every animation frame while `running`. */
export function useFrame(tick: () => void, running: boolean, deps: unknown[]) {
  useEffect(() => {
    tick()
    if (!running) return
    let frame = requestAnimationFrame(function loop() {
      tick()
      frame = requestAnimationFrame(loop)
    })
    return () => cancelAnimationFrame(frame)
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [running, ...deps])
}
