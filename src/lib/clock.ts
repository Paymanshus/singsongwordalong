import type { NowPlaying } from '../sources/types'

/** Playback position at `at` (ms since epoch), worked out from the last snapshot. */
export function positionAt(now: NowPlaying, at: number): number {
  const elapsed = now.isPlaying ? Math.max(0, at - now.capturedAt) : 0
  const position = now.positionMs + elapsed
  const duration = now.track?.durationMs
  return duration ? Math.min(position, duration) : position
}

/** Drift below this is network jitter; above it, someone seeked. */
const SNAP_MS = 1200
const EASE = 0.3

/**
 * Merges a fresh reading into the running clock. Small disagreements are eased in,
 * so the highlighted line never flickers back and forth between polls.
 */
export function reconcile(prev: NowPlaying, next: NowPlaying): NowPlaying {
  if (!prev.isPlaying || !next.isPlaying || prev.track?.id !== next.track?.id) return next
  const predicted = positionAt(prev, next.capturedAt)
  const drift = next.positionMs - predicted
  if (Math.abs(drift) > SNAP_MS) return next
  return { ...next, positionMs: predicted + drift * EASE }
}
