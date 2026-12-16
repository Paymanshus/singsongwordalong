import type { WakeStatus } from '../hooks/useWakeLock'
import { ART_STYLES, type ArtStyle } from '../lib/artStyles'
import { toHex } from '../lib/color'
import { PRESETS, resolveTheme, type Theme } from '../lib/theme'
import { artStyle, customThemes, keepAwake, matchArt, sourceSetting, sweepSetting, themeSetting } from '../settings'
import { micEnabled } from '../sources/MicRecognitionSource'
import type { SourceId } from '../sources/types'
import { Sheet } from './Sheet'

const WAKE_NOTE: Record<WakeStatus, string> = {
  on: 'On now, and stays on between songs.',
  off: 'The screen follows your phone’s own lock timer.',
  'needs-tap': 'Close this and tap anywhere to switch it on.',
  unsupported: 'This browser can’t keep the screen on.',
}

const SOURCES: { id: SourceId; name: string; note: string }[] = [
  { id: 'spotify', name: 'Spotify', note: 'Follows your account on any device.' },
  { id: 'manual', name: 'Pick a song', note: 'Works with any player. You start the clock.' },
  ...(micEnabled ? [{ id: 'mic' as const, name: 'Microphone', note: 'Listens, then sends short clips to AudD to name the song.' }] : []),
]

export function SettingsSheet(props: {
  wake: WakeStatus
  draft: Theme | null
  onDraft: (t: Theme | null) => void
  onSignOut: (() => void) | null
  onClose: () => void
}) {
  const source = sourceSetting.use()
  const awake = keepAwake.use()
  const sweep = sweepSetting.use()

  const close = () => {
    props.onDraft(null)
    props.onClose()
  }
  return (
    <Sheet title="Settings" onClose={close}>
      <fieldset>
        <legend>Playing from</legend>
        {SOURCES.map((s) => (
          <label key={s.id} className="option">
            <input type="radio" name="source" checked={source === s.id} onChange={() => sourceSetting.set(s.id)} />
            <span>{s.name}<small>{s.note}</small></span>
          </label>
        ))}
        {source === 'spotify' && props.onSignOut && (
          <button type="button" className="button is-quiet" onClick={props.onSignOut}>Sign out of Spotify</button>
        )}
      </fieldset>

      <fieldset>
        <legend>Display</legend>
        <Switch label="Keep the screen on" note={WAKE_NOTE[props.wake]} checked={awake} onChange={keepAwake.set} />
        <Switch label="Fill the line as it’s sung" note="Follows each word when the lyrics have word timings." checked={sweep} onChange={sweepSetting.set} />
      </fieldset>

      <ThemePicker draft={props.draft} onDraft={props.onDraft} />
    </Sheet>
  )
}

function Switch(props: { label: string; note: string; checked: boolean; onChange: (on: boolean) => void }) {
  return (
    <label className="option">
      <input type="checkbox" role="switch" checked={props.checked} onChange={(e) => props.onChange(e.target.checked)} />
      <span>{props.label}<small>{props.note}</small></span>
    </label>
  )
}

/** Chips that hint at how each style uses a cover. */
const ART_CHIPS: Record<ArtStyle, string> = {
  blurred: 'radial-gradient(circle at 20% 25%, #7a1f4b, transparent 60%), radial-gradient(circle at 85% 70%, #14506b, transparent 65%), #2a1640',
  edge: 'linear-gradient(#e8dcc0, #e8dcc0) center / 62% 56% no-repeat, #14344a',
  poster: '#f2a51a',
  hue: 'linear-gradient(160deg, #0d4a3c, #07261f)',
  clash: 'linear-gradient(115deg, #2b2a8c 50%, #ff9a4d 50.5%)',
}

function ThemePicker({ draft, onDraft }: { draft: Theme | null; onDraft: (t: Theme | null) => void }) {
  const art = matchArt.use()
  const style = artStyle.use()
  const id = themeSetting.use()
  const custom = customThemes.use()
  const themes = [...PRESETS, ...custom]

  const choose = (themeId: string) => {
    themeSetting.set(themeId)
    matchArt.set(false)
  }
  const chooseArt = (next: ArtStyle | 'classic') => {
    artStyle.set(next)
    matchArt.set(true)
  }
  const create = () => {
    const base = themes.find((t) => t.id === id) ?? PRESETS[0]!
    onDraft({ ...base, id: `custom-${Date.now()}`, name: `My theme ${custom.length + 1}` })
  }
  const save = (theme: Theme) => {
    customThemes.set([...custom.filter((t) => t.id !== theme.id), theme])
    choose(theme.id)
    onDraft(null)
  }
  const remove = (theme: Theme) => {
    customThemes.set(custom.filter((t) => t.id !== theme.id))
    if (id === theme.id) themeSetting.set(PRESETS[0]!.id)
    onDraft(null)
  }

  if (draft) {
    const saved = custom.some((t) => t.id === draft.id)
    return <ThemeEditor theme={draft} onChange={onDraft} onSave={save} onCancel={() => onDraft(null)} onDelete={saved ? remove : null} />
  }
  const selected = !art && custom.find((t) => t.id === id)
  return (
    <fieldset>
      <legend>Colours</legend>
      <div className="swatches">
        <Swatch name="Album art" background="conic-gradient(from 200deg, #7c3aed, #e0567a, #f2a65a, #2fa58e, #3b6fd4, #7c3aed)" checked={art && style === 'classic'} onChoose={() => chooseArt('classic')} />
        {themes.map((t) => (
          <Swatch key={t.id} name={t.name} background={gradient(t)} accent={t.accent} checked={!art && t.id === id} onChoose={() => choose(t.id)} />
        ))}
      </div>
      <p className="hint">Trying out: five other ways to use the cover’s colours.</p>
      <div className="swatches">
        {(Object.keys(ART_STYLES) as ArtStyle[]).map((s) => (
          <Swatch key={s} name={ART_STYLES[s].name} background={ART_CHIPS[s]} checked={art && style === s} onChoose={() => chooseArt(s)} />
        ))}
      </div>
      {art && <p className="hint">Colours follow each cover. Songs without one use {themes.find((t) => t.id === id)?.name ?? PRESETS[0]!.name}.</p>}
      <div className="row">
        <button type="button" className="button is-quiet" onClick={create}>Make a theme</button>
        {selected && <button type="button" className="button is-quiet" onClick={() => onDraft(selected)}>Edit {selected.name}</button>}
      </div>
    </fieldset>
  )
}

const gradient = (t: Theme) => `linear-gradient(160deg, ${resolveTheme(t).stops.map(toHex).join(', ')})`

function Swatch(props: { name: string; background: string; accent?: string; checked: boolean; onChoose: () => void }) {
  return (
    <label className="swatch">
      <input type="radio" name="theme" checked={props.checked} onChange={props.onChoose} />
      <span className="swatch-chip" style={{ background: props.background }}>
        {props.accent && <i style={{ background: props.accent }} />}
      </span>
      {props.name}
    </label>
  )
}

function ThemeEditor(props: {
  theme: Theme
  onChange: (t: Theme) => void
  onSave: (t: Theme) => void
  onCancel: () => void
  onDelete: ((t: Theme) => void) | null
}) {
  const { theme, onChange } = props
  const resolved = resolveTheme(theme)
  const adjusted = toHex(resolved.text) !== theme.text || toHex(resolved.accent) !== theme.accent || theme.stops.some((s) => !resolved.stops.map(toHex).includes(s))
  const setStop = (i: number, hex: string) => onChange({ ...theme, stops: theme.stops.map((s, j) => (j === i ? hex : s)) })

  return (
    <fieldset>
      <legend>Your theme</legend>
      <label className="field">
        Name
        <input type="text" maxLength={24} value={theme.name} onChange={(e) => onChange({ ...theme, name: e.target.value })} />
      </label>
      <div className="colour-row">
        {theme.stops.map((s, i) => <Colour key={i} label={`Stop ${i + 1}`} value={s} onChange={(hex) => setStop(i, hex)} />)}
      </div>
      <div className="row">
        {theme.stops.length < 4 && <button type="button" className="button is-quiet" onClick={() => onChange({ ...theme, stops: [...theme.stops, theme.stops.at(-1)!] })}>Add a stop</button>}
        {theme.stops.length > 2 && <button type="button" className="button is-quiet" onClick={() => onChange({ ...theme, stops: theme.stops.slice(0, -1) })}>Remove last stop</button>}
      </div>
      <div className="colour-row">
        <Colour label="Accent" value={theme.accent} onChange={(accent) => onChange({ ...theme, accent })} />
        <Colour label="Text" value={theme.text} onChange={(text) => onChange({ ...theme, text })} />
      </div>
      <p className="hint" role="status">{adjusted ? 'Some colours are shifted slightly so lyrics stay easy to read on a dim screen.' : 'Lyrics are easy to read with these colours.'}</p>
      <div className="row">
        <button type="button" className="button" onClick={() => props.onSave({ ...theme, name: theme.name.trim() || 'My theme' })}>Save theme</button>
        <button type="button" className="button is-quiet" onClick={props.onCancel}>Cancel</button>
        {props.onDelete && <button type="button" className="button is-quiet" onClick={() => props.onDelete!(theme)}>Delete theme</button>}
      </div>
    </fieldset>
  )
}

function Colour(props: { label: string; value: string; onChange: (hex: string) => void }) {
  return (
    <label className="colour">
      <input type="color" value={props.value} onChange={(e) => props.onChange(e.target.value)} />
      {props.label}
    </label>
  )
}
