import { useCallback, useEffect, useMemo, useState, useSyncExternalStore } from 'react'
import { ManualControls, SyncControl, TopBar } from './components/Controls'
import { MeaningView } from './components/MeaningView'
import { Panel } from './components/Panel'
import { PlainView, ScrollView } from './components/ScrollView'
import { SettingsSheet } from './components/SettingsSheet'
import { SongPicker } from './components/SongPicker'
import { Stage } from './components/Stage'
import { useChrome } from './hooks/useChrome'
import { useLyrics } from './hooks/useLyrics'
import { useMeaning } from './hooks/useMeaning'
import { useOffset } from './hooks/useOffset'
import { useTheme } from './hooks/useTheme'
import { useView } from './hooks/useView'
import { useWakeLock } from './hooks/useWakeLock'
import { positionAt } from './lib/clock'
import { webSearchUrl } from './lib/lyrics'
import type { Theme } from './lib/theme'
import { keepAwake, meaningSetting, sourceSetting, sweepSetting } from './settings'
import { manual, mic, sources, spotify } from './sources'
import { micEnabled } from './sources/MicRecognitionSource'
import { isConfigured, signIn } from './sources/spotify/auth'

export function App({ signInError }: { signInError: string | null }) {
  const saved = sourceSetting.use()
  const sourceId = saved === 'mic' && !micEnabled ? 'spotify' : saved
  const source = sources[sourceId]
  useEffect(() => {
    source.start()
    return () => source.stop()
  }, [source])
  const state = useSyncExternalStore(source.subscribe, source.getState)
  const { now } = state
  const { track } = now

  const [chosenView, toggleView] = useView()
  const sweep = sweepSetting.use()
  const wake = useWakeLock(keepAwake.use())
  const [draft, setDraft] = useState<Theme | null>(null)
  const [sheet, setSheet] = useState<'settings' | null>(null)
  const [tapSyncFor, setTapSyncFor] = useState<string | null>(null)
  const tapSync = track !== null && tapSyncFor === track.id
  useTheme(track?.artUrl ?? null, draft)

  const { state: lyricsState, retry } = useLyrics(track, source)
  const [offsetMs, setOffset] = useOffset(track?.id)
  const getPosition = useCallback(() => positionAt(now, Date.now()) + offsetMs, [now, offsetMs])

  const lyrics = lyricsState.status === 'ready' ? lyricsState.lyrics : null
  const synced = lyrics?.kind === 'synced' ? lyrics.lines : null
  const plain = lyrics?.kind === 'plain' ? lyrics.text : null
  const texts = useMemo(() => synced?.map((l) => l.text) ?? plain?.split('\n') ?? [], [synced, plain])
  const hasWords = synced !== null || plain !== null
  const meaningOn = meaningSetting.use() && hasWords
  const meaning = useMeaning(track, meaningOn)
  const waitingForTap = sourceId === 'manual' && synced !== null && !now.isPlaying && now.positionMs === 0
  // Reading notes and tapping lines both need the full lyrics.
  const view = meaningOn || tapSync ? 'scroll' : chosenView
  const onStage = view === 'stage' && synced !== null && !waitingForTap

  const problem = state.status === 'error' || state.status === 'waiting' ? (state.message ?? null) : null
  const note = track ? (problem ?? (now.isPlaying || waitingForTap || !synced ? null : 'Paused')) : null
  const videoNote = track?.isVideo && synced && offsetMs === 0 ? 'Music video: tap the target to sync' : null
  const chrome = useChrome(note !== null || sheet !== null, track?.id)
  const chromeVisible = !onStage || chrome.visible

  const syncControls = synced && !waitingForTap && (
    <>
      <SyncControl offsetMs={offsetMs} onChange={setOffset} tap={{ armed: tapSync, onToggle: () => setTapSyncFor(tapSync ? null : track!.id) }} />
      {sourceId === 'manual' && (
        <ManualControls
          isPlaying={now.isPlaying}
          onToggle={now.isPlaying ? manual.pause : manual.play}
          onRestart={() => manual.seek(0)}
          onChangeSong={() => manual.clear()}
        />
      )}
    </>
  )

  const content = () => {
    if (sourceId === 'spotify' && state.status === 'signed-out') return welcome(signInError ?? state.message)
    if (!track) return idle()
    if (track.kind === 'ad') return <Panel title="Ad break" detail="Lyrics come back with the next song." />
    if (track.kind === 'episode') return <Panel title={track.title} detail="Podcasts don’t have lyrics. They come back with the next song." />
    if (lyricsState.status === 'loading') return <Panel title={track.title} detail="Finding lyrics…" />
    if (lyricsState.status === 'error')
      return (
        <Panel title={track.title} detail="The lyrics service didn’t answer. Trying again in a few seconds.">
          <button type="button" className="button" onClick={retry}>Try now</button>
        </Panel>
      )
    if (waitingForTap)
      return (
        <Panel title={track.title} detail="Play the song, and tap the moment it starts.">
          <button type="button" className="button is-large" onClick={manual.play}>Start</button>
          <button type="button" className="button is-quiet" onClick={() => manual.clear()}>Pick another song</button>
        </Panel>
      )
    if (synced) {
      const shared = { key: track.id, lines: synced, getPosition, running: now.isPlaying, sweep }
      const { key, ...props } = shared
      if (onStage) return <Stage key={key} {...props} />
      const pickLine = (line: { timeMs: number }) => {
        if (sourceId === 'manual') manual.seek(line.timeMs - offsetMs)
        else setOffset(Math.round(line.timeMs - positionAt(now, Date.now())))
        setTapSyncFor(null)
      }
      const onPickLine = tapSync ? pickLine : null
      if (!meaningOn) return <ScrollView key={key} {...props} notes={null} onPickLine={onPickLine} />
      return (
        <MeaningView key={key} track={track} texts={texts} playhead={shared} state={meaning.state} onRetry={meaning.retry}>
          {/* The fill would fight with the highlights. */}
          {(notes) => <ScrollView {...props} sweep={false} notes={notes} onPickLine={onPickLine} />}
        </MeaningView>
      )
    }
    const changeSong = sourceId === 'manual' && (
      <button type="button" className="button is-quiet" onClick={() => manual.clear()}>Pick another song</button>
    )
    if (plain !== null && !meaningOn) return <PlainView key={track.id} lines={texts} notes={null} />
    if (plain !== null)
      return (
        <MeaningView key={track.id} track={track} texts={texts} state={meaning.state} onRetry={meaning.retry}>
          {(notes) => <PlainView lines={texts} notes={notes} />}
        </MeaningView>
      )
    if (lyrics?.kind === 'instrumental') return <Panel title="♪" detail={`${track.title} is an instrumental.`}>{changeSong}</Panel>
    return (
      <Panel title={track.title} detail="No lyrics for this one yet.">
        <a className="button" href={webSearchUrl(track)} target="_blank" rel="noreferrer">Search the web for lyrics</a>
        {changeSong}
      </Panel>
    )
  }

  const welcome = (message?: string | null) => (
    <Panel
      title="Lyrics you can read from across the room."
      detail={message ?? (isConfigured ? 'Connect Spotify and play something. The words follow along.' : 'Spotify isn’t set up on this site yet: add VITE_SPOTIFY_CLIENT_ID and rebuild. Picking a song works now.')}
    >
      {isConfigured && <button type="button" className="button is-large" onClick={() => void signIn()}>Connect Spotify</button>}
      <button type="button" className={`button ${isConfigured ? 'is-quiet' : 'is-large'}`} onClick={() => sourceSetting.set('manual')}>Pick a song yourself</button>
      {micEnabled && <button type="button" className="button is-quiet" onClick={() => sourceSetting.set('mic')}>Listen with the microphone</button>}
    </Panel>
  )

  const idle = () => {
    if (sourceId === 'manual')
      return (
        <section className="panel is-picker">
          <h1>What’s playing?</h1>
          <SongPicker onPick={(t) => manual.load(t)} />
        </section>
      )
    if (sourceId === 'mic')
      return (
        <Panel title={state.message ?? 'Ready to listen.'} detail="Clips of about eight seconds go to AudD, which names the song. Nothing is kept here.">
          <button type="button" className="button is-large" onClick={() => void mic.listen()}>Listen</button>
        </Panel>
      )
    if (problem) return <Panel title="Waiting for Spotify" detail={problem} />
    if (state.status === 'connecting') return <Panel title="Connecting…" />
    return <Panel title="Nothing playing." detail="Press play in Spotify and lyrics appear here." />
  }

  return (
    <div
      className={`app ${onStage ? 'is-stage' : 'is-scroll'} ${chromeVisible ? '' : 'is-bare'}`}
      onClick={onStage ? chrome.onTap : undefined}
    >
      <div className="chrome" inert={!chromeVisible}>
        <TopBar
          track={track}
          note={note ?? videoNote}
          meaning={hasWords && !waitingForTap ? { on: meaningOn, onToggle: () => meaningSetting.set(!meaningOn) } : null}
          view={synced && !waitingForTap && !meaningOn && !tapSync ? view : null}
          onToggleView={toggleView}
          onSettings={() => setSheet('settings')}
        >
          {onStage && syncControls}
        </TopBar>
      </div>
      <main>{content()}</main>
      {!onStage && syncControls && (
        <footer className="bottom-bar">
          {tapSync ? <p className="hint" role="status">Tap the line being sung.</p> : null}
          {syncControls}
        </footer>
      )}
      {!onStage && lyrics?.kind === 'plain' && sourceId === 'manual' && (
        <footer className="bottom-bar">
          <button type="button" className="button is-quiet" onClick={() => manual.clear()}>Pick another song</button>
        </footer>
      )}
      {sheet === 'settings' && (
        <SettingsSheet
          wake={wake}
          draft={draft}
          onDraft={setDraft}
          onSignOut={sourceId === 'spotify' && state.status !== 'signed-out' ? () => spotify.signOut() : null}
          onClose={() => setSheet(null)}
        />
      )}
    </div>
  )
}
