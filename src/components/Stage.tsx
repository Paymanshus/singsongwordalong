import { useEffect, useLayoutEffect, useRef, useState } from 'react'
import { useCurrentLine } from '../hooks/useCurrentLine'
import type { LyricLine } from '../lib/lrc'
import { Sweep } from './Sweep'

interface Props {
  lines: LyricLine[]
  getPosition: () => number
  running: boolean
  sweep: boolean
}

interface Box {
  w: number
  h: number
}

/** Three lines: what was sung, what is being sung, what comes next. */
export function Stage({ lines, getPosition, running, sweep }: Props) {
  const index = useCurrentLine(lines, getPosition, running)
  const ref = useRef<HTMLDivElement>(null)
  const [box, setBox] = useState<Box | null>(null)
  const [, fontsReady] = useState(false)

  useLayoutEffect(() => {
    const el = ref.current!
    const measure = () => setBox({ w: el.clientWidth, h: el.clientHeight })
    measure()
    const observer = new ResizeObserver(measure)
    observer.observe(el)
    return () => observer.disconnect()
  }, [])
  // Sizes measured in the fallback font are wrong once Inter arrives.
  useEffect(() => void document.fonts.ready.then(() => (setBox((b) => b && { ...b }), fontsReady(true))), [])

  // Two lines either side stay mounted so they can slide in and out.
  const shown = [-2, -1, 0, 1, 2].filter((r) => lines[index + r])
  return (
    <div className="stage" ref={ref}>
      {box &&
        shown.map((role) => {
          const i = index + role
          const line = lines[i]!
          return (
            <StageLine key={i} role={role} box={box} text={line.text}>
              {sweep && role === 0 && line.text ? (
                <Sweep line={line} next={lines[i + 1]} getPosition={getPosition} running={running} />
              ) : (
                line.text || '♪'
              )}
            </StageLine>
          )
        })}
      <p className="visually-hidden" aria-live="polite">{lines[index]?.text}</p>
    </div>
  )
}

const ROLE_NAME: Record<number, string> = { [-1]: 'is-previous', 0: 'is-current', 1: 'is-next' }

function StageLine({ role, box, text, children }: { role: number; box: Box; text: string; children: React.ReactNode }) {
  const ref = useRef<HTMLParagraphElement>(null)
  const fit = useRef({ font: 0, height: 0 })
  const placed = useRef(false)

  useLayoutEffect(() => {
    fit.current = fitText(ref.current!, box, text === '')
    placed.current = false
  }, [box, text])

  useLayoutEffect(() => {
    const el = ref.current!
    const { scale, y } = place(role, fit.current, box)
    if (!placed.current) el.style.transition = 'none' // appear in place, don't fly in from the corner
    el.style.transform = `translate3d(0, ${y}px, 0) scale(${scale})`
    if (!placed.current) {
      void el.offsetHeight
      el.style.transition = ''
      placed.current = true
    }
  }, [role, box, text])

  return (
    <p ref={ref} aria-hidden="true" className={`stage-line ${ROLE_NAME[role] ?? 'is-off'} ${text ? '' : 'is-blank'}`}>
      {children}
    </p>
  )
}

/** Finds the largest size at which the line, wrapped, fills the middle of the screen. */
function fitText(el: HTMLElement, { w, h }: Box, blank: boolean) {
  const maxHeight = h * 0.56
  let lo = 14
  let hi = Math.max(lo, Math.min(h * (blank ? 0.26 : 0.34), w * 0.22))
  const fits = (size: number) => {
    el.style.fontSize = `${size}px`
    return el.scrollWidth <= w && el.offsetHeight <= maxHeight
  }
  if (!fits(hi)) {
    for (let i = 0; i < 9; i++) {
      const mid = (lo + hi) / 2
      if (fits(mid)) lo = mid
      else hi = mid
    }
    hi = lo
  }
  el.style.fontSize = `${hi}px`
  return { font: hi, height: el.offsetHeight }
}

/** Lines change size by scaling, so moving between roles never re-wraps the text. */
function place(role: number, { font, height }: { font: number; height: number }, { h }: Box) {
  if (role === 0) return { scale: 1, y: h * 0.48 - height / 2 }
  const past = role < 0
  const band = h * (past ? 0.16 : 0.21)
  const target = Math.max(past ? 17 : 20, h * (past ? 0.075 : 0.11))
  const scale = Math.min(past ? 0.45 : 0.6, target / font, band / height)
  if (role === -1) return { scale, y: 0 }
  if (role === 1) return { scale, y: h - height * scale }
  return { scale, y: past ? -height * scale - h * 0.1 : h * 1.1 }
}
