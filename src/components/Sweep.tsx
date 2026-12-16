import { useRef } from 'react'
import { useFrame } from '../hooks/useCurrentLine'
import { sweepProgress, type LyricLine } from '../lib/lrc'

/** Line text that fills from left to right as it is sung. */
export function Sweep(props: { line: LyricLine; next: LyricLine | undefined; getPosition: () => number; running: boolean }) {
  const ref = useRef<HTMLSpanElement>(null)
  useFrame(
    () => ref.current?.style.setProperty('--fill', `${(sweepProgress(props.line, props.next, props.getPosition()) * 100).toFixed(1)}%`),
    props.running,
    [props.line, props.next, props.getPosition],
  )
  return <span ref={ref} className="sweep">{props.line.text}</span>
}
