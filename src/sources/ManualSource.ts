import { positionAt } from '../lib/clock'
import { read, remove, write } from '../lib/storage'
import { BaseSource, NOTHING, type NowPlaying, type Track } from './types'

const KEY = 'manual'
const CONFIDENCE = 0.6 // the clock is only as good as the tap that started it

/** A song picked by hand, with a clock the user starts. Works alongside any player. */
export class ManualSource extends BaseSource {
  readonly id = 'manual' as const
  private endTimer: ReturnType<typeof setTimeout> | undefined

  start() {
    // The clock is stored as a wall-clock time, so a reload picks up where the song is now.
    this.set(read<NowPlaying>(KEY) ?? NOTHING)
  }

  stop() {
    clearTimeout(this.endTimer)
  }

  load(track: Track) {
    this.set({ track, positionMs: 0, capturedAt: Date.now(), isPlaying: false, confidence: CONFIDENCE })
  }

  play = () => this.moveTo(this.position() >= (this.state.now.track?.durationMs || Infinity) ? 0 : this.position(), true)
  pause = () => this.moveTo(this.position(), false)
  seek = (positionMs: number) => this.moveTo(positionMs, true)

  clear() {
    clearTimeout(this.endTimer)
    remove(KEY)
    this.emit({ status: 'ready', now: NOTHING })
  }

  private position = () => positionAt(this.state.now, Date.now())

  private moveTo(positionMs: number, isPlaying: boolean) {
    const { now } = this.state
    if (now.track) this.set({ ...now, positionMs: Math.max(0, positionMs), capturedAt: Date.now(), isPlaying })
  }

  private set(now: NowPlaying) {
    clearTimeout(this.endTimer)
    write(KEY, now)
    this.emit({ status: 'ready', now })
    if (now.isPlaying && now.track?.durationMs) {
      const left = now.track.durationMs - positionAt(now, Date.now())
      this.endTimer = setTimeout(this.pause, Math.max(0, left))
    }
  }
}
