import type { ReactNode } from 'react'

/** Which Genius notes belong to which lyric lines, and what is open. */
export interface Notes {
  byLine: Map<number, number[]>
  /** Indexes of the notes showing in the panel. */
  open: readonly number[]
  onOpen: (notes: number[]) => void
}

/** One lyric line. Lines with a note are highlighted and can be tapped. */
export function Lyric(props: {
  index: number
  notes: Notes | null
  state?: string
  blank?: boolean
  lineRef?: React.Ref<HTMLDivElement>
  onPick?: (() => void) | null
  children: ReactNode
}) {
  const about = props.notes?.byLine.get(props.index)
  const isOpen = about?.some((a) => props.notes!.open.includes(a)) ?? false
  const onClick = props.onPick ?? (about && (() => props.notes!.onOpen(about)))
  const text = about ? <span className="mark">{props.children}</span> : props.children
  return (
    <div
      ref={props.lineRef}
      className={`line ${props.state ?? ''} ${props.blank ? 'is-blank' : ''} ${about ? 'has-note' : ''} ${isOpen ? 'is-open' : ''}`}
      aria-current={props.state === 'is-current' || undefined}
    >
      {onClick ? <button type="button" aria-pressed={about ? isOpen : undefined} onClick={onClick}>{text}</button> : text}
    </div>
  )
}
