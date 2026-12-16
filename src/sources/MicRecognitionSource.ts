import type { Recognition } from '../../server/audd'
import { positionAt } from '../lib/clock'
import { BaseSource, NOTHING, type NowPlaying } from './types'

export const micEnabled = import.meta.env.VITE_ENABLE_MIC === 'true'

const CLIP_MS = 8000
const RETRY_MS = 12_000
const MAX_MISSES = 5
/** Listen again at least this often, to catch skipped songs. */
const RECHECK_MS = 90_000

/**
 * Identifies whatever the microphone hears. Each attempt sends one short clip to
 * /api/recognize, which forwards it to AudD. The clock runs locally between clips.
 */
export class MicRecognitionSource extends BaseSource {
  readonly id = 'mic' as const
  private stream: MediaStream | null = null
  private timer: ReturnType<typeof setTimeout> | undefined
  private run = 0
  private misses = 0

  start() {
    this.emit({ status: 'waiting', message: 'Ready to listen.', now: NOTHING })
  }

  stop() {
    this.run++
    clearTimeout(this.timer)
    this.stream?.getTracks().forEach((t) => t.stop())
    this.stream = null
  }

  /** Call from a tap: browsers only offer the microphone after one. */
  listen = async () => {
    clearTimeout(this.timer)
    const run = ++this.run
    this.misses = 0
    try {
      this.stream ??= await navigator.mediaDevices.getUserMedia({
        // Voice processing would strip out the music.
        audio: { echoCancellation: false, noiseSuppression: false, autoGainControl: false },
      })
    } catch {
      this.emit({ status: 'error', message: 'Microphone access is off. Allow it in your browser settings.', now: NOTHING })
      return
    }
    if (run !== this.run) return this.stop()
    await this.identify(run)
  }

  private async identify(run: number) {
    const { now } = this.state
    // Re-checks run quietly while a song is already on screen.
    if (!now.track) this.emit({ status: 'waiting', message: 'Listening…', now })
    let next: NowPlaying | null = null
    let problem = 'No match yet. Move closer to the speaker.'
    try {
      const { clip, startedAt } = await this.record()
      if (run !== this.run) return
      const body = new FormData()
      body.set('file', clip, 'clip')
      const res = await fetch('/api/recognize', { method: 'POST', body, signal: AbortSignal.timeout(20_000) })
      if (!res.headers.get('Content-Type')?.includes('json')) throw new Error('no function')
      const reply = (await res.json()) as { match?: Recognition | null; error?: string }
      if (!res.ok) problem = reply.error ?? problem
      else if (reply.match) next = fromRecognition(reply.match, startedAt)
    } catch {
      problem = 'Song recognition isn’t available right now.'
    }
    if (run !== this.run) return

    if (next) {
      this.misses = 0
      this.emit({ status: 'ready', now: next })
      const left = next.track!.durationMs ? next.track!.durationMs - positionAt(next, Date.now()) : RECHECK_MS
      this.schedule(run, Math.min(RECHECK_MS, Math.max(RETRY_MS, left + 2000)))
    } else if (++this.misses < MAX_MISSES) {
      if (!now.track) this.emit({ status: 'waiting', message: problem, now })
      this.schedule(run, RETRY_MS)
    } else {
      this.emit({ status: 'error', message: `${problem} Tap listen to try again.`, now })
    }
  }

  private schedule(run: number, ms: number) {
    this.timer = setTimeout(() => void (run === this.run && this.identify(run)), ms)
  }

  private record(): Promise<{ clip: Blob; startedAt: number }> {
    return new Promise((resolve, reject) => {
      const recorder = new MediaRecorder(this.stream!)
      const chunks: Blob[] = []
      let startedAt = Date.now()
      recorder.onstart = () => (startedAt = Date.now())
      recorder.ondataavailable = (e) => chunks.push(e.data)
      recorder.onerror = reject
      recorder.onstop = () => resolve({ clip: new Blob(chunks, { type: recorder.mimeType }), startedAt })
      recorder.start()
      setTimeout(() => recorder.state !== 'inactive' && recorder.stop(), CLIP_MS)
    })
  }
}

export function fromRecognition(match: Recognition, clipStartedAt: number): NowPlaying {
  const { positionMs, ...song } = match
  return {
    track: { ...song, id: `mic:${song.artist}:${song.title}`.toLowerCase(), kind: 'song' },
    positionMs,
    capturedAt: clipStartedAt,
    isPlaying: true,
    confidence: 0.8, // whole-second offsets
  }
}
