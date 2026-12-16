export type TrackKind = 'song' | 'local' | 'episode' | 'ad'

export interface Track {
  id: string
  title: string
  artist: string
  album: string
  durationMs: number
  artUrl: string | null
  kind: TrackKind
  /** A music video, whose timing usually differs from the album version the lyrics were made for. */
  isVideo?: boolean
  /** Page for this track in the player it came from. */
  url?: string
}

/** One reading of what is playing. Everything outside /sources depends only on this. */
export interface NowPlaying {
  track: Track | null
  positionMs: number
  /** ms since epoch at which positionMs was true. */
  capturedAt: number
  isPlaying: boolean
  /** 0 to 1: how far to trust the track and position. */
  confidence: number
}

export type SourceStatus = 'connecting' | 'ready' | 'signed-out' | 'waiting' | 'error'

export interface SourceState {
  status: SourceStatus
  /** Plain-language detail for waiting and error states. */
  message?: string
  now: NowPlaying
}

export type SourceId = 'spotify' | 'manual' | 'mic'

export interface NowPlayingSource {
  readonly id: SourceId
  start(): void
  stop(): void
  getState(): SourceState
  subscribe(listener: () => void): () => void
  /** The track queued after this one, if the source can tell. Used to preload lyrics. */
  peekNext?(): Promise<Track | null>
}

export const NOTHING: NowPlaying = {
  track: null,
  positionMs: 0,
  capturedAt: 0,
  isPlaying: false,
  confidence: 0,
}

export abstract class BaseSource implements NowPlayingSource {
  abstract readonly id: SourceId
  abstract start(): void
  abstract stop(): void

  protected state: SourceState = { status: 'connecting', now: NOTHING }
  private listeners = new Set<() => void>()

  getState = () => this.state
  subscribe = (listener: () => void) => {
    this.listeners.add(listener)
    return () => void this.listeners.delete(listener)
  }
  protected emit(state: SourceState) {
    this.state = state
    this.listeners.forEach((l) => l())
  }
}
