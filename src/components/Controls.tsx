import { OFFSET_STEP_MS } from '../hooks/useOffset'
import type { View } from '../hooks/useView'
import type { Track } from '../sources/types'
import { IconButton } from './Icon'

export function SyncControl({ offsetMs, onChange, tap }: {
  offsetMs: number
  onChange: (ms: number) => void
  /** Lining up by tapping the line being sung. */
  tap: { armed: boolean; onToggle: () => void }
}) {
  const seconds = (Math.abs(offsetMs) / 1000).toFixed(1)
  const label = offsetMs === 0 ? 'In sync' : `${seconds} s ${offsetMs > 0 ? 'sooner' : 'later'}`
  return (
    <div className="sync" role="group" aria-label="Lyrics timing">
      <IconButton icon="minus" label="Show lyrics later" onClick={() => onChange(offsetMs - OFFSET_STEP_MS)} />
      <button type="button" className="sync-value" title="Reset timing" onClick={() => onChange(0)} aria-live="polite">
        {label}
      </button>
      <IconButton icon="plus" label="Show lyrics sooner" onClick={() => onChange(offsetMs + OFFSET_STEP_MS)} />
      <IconButton icon="target" label="Sync by tapping the line being sung" pressed={tap.armed} onClick={tap.onToggle} />
    </div>
  )
}

export function ManualControls(props: {
  isPlaying: boolean
  onToggle: () => void
  onRestart: () => void
  onChangeSong: () => void
}) {
  return (
    <div className="manual-controls" role="group" aria-label="Song clock">
      <IconButton icon={props.isPlaying ? 'pause' : 'play'} label={props.isPlaying ? 'Pause the clock' : 'Start the clock'} onClick={props.onToggle} />
      <IconButton icon="restart" label="Start the song over" onClick={props.onRestart} />
      <IconButton icon="search" label="Pick another song" onClick={props.onChangeSong} />
    </div>
  )
}

export function TopBar(props: {
  track: Track | null
  note: string | null
  /** Null when there are no lyrics to explain. */
  meaning: { on: boolean; onToggle: () => void } | null
  view: View | null
  onToggleView: () => void
  onSettings: () => void
  children?: React.ReactNode
}) {
  const { track, note, view } = props
  const details = (
    <>
      {track?.artUrl && <img className="art" src={track.artUrl} alt="" width={48} height={48} crossOrigin="anonymous" />}
      <span className="track-text">
        <span className="track-title">{track?.title}</span>
        {note ? <span className="note" role="status">{note}</span> : <span className="track-artist">{track?.artist}</span>}
      </span>
    </>
  )
  return (
    <header className="top-bar">
      {track?.url ? (
        <a className="track" href={track.url} target="_blank" rel="noreferrer" title="Open in Spotify">{details}</a>
      ) : (
        <div className="track">{details}</div>
      )}
      {props.children && <div className="bar-controls">{props.children}</div>}
      <nav className="top-actions">
        {props.meaning && (
          <button type="button" className="toggle" aria-pressed={props.meaning.on} onClick={props.meaning.onToggle}>Meaning</button>
        )}
        {view && (
          <IconButton
            icon={view === 'stage' ? 'scroll' : 'stage'}
            label={view === 'stage' ? 'Show all lyrics' : 'Show three large lines'}
            onClick={props.onToggleView}
          />
        )}
        <IconButton icon="settings" label="Settings" onClick={props.onSettings} />
      </nav>
    </header>
  )
}
