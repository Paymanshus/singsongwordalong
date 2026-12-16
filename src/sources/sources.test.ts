import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { positionAt, reconcile } from '../lib/clock'
import { ManualSource } from './ManualSource'
import { fromRecognition } from './MicRecognitionSource'
import type { NowPlaying, Track } from './types'

const track: Track = { id: 'lrclib:1', title: 'T', artist: 'A', album: '', durationMs: 60_000, artUrl: null, kind: 'song' }
const at = (positionMs: number, capturedAt: number, over: Partial<NowPlaying> = {}): NowPlaying => ({
  track, positionMs, capturedAt, isPlaying: true, confidence: 1, ...over,
})

describe('clock', () => {
  it('runs while playing, stands still when paused, stops at the end', () => {
    expect(positionAt(at(1000, 0), 500)).toBe(1500)
    expect(positionAt(at(1000, 0, { isPlaying: false }), 500)).toBe(1000)
    expect(positionAt(at(59_000, 0), 5000)).toBe(60_000)
  })
  it('eases small drift and snaps to seeks, pauses and new songs', () => {
    expect(reconcile(at(0, 0), at(3500, 3000)).positionMs).toBe(3150)
    expect(reconcile(at(0, 0), at(30_000, 3000)).positionMs).toBe(30_000)
    expect(reconcile(at(0, 0), at(2900, 3000, { isPlaying: false })).positionMs).toBe(2900)
    expect(reconcile(at(0, 0), at(2900, 3000, { track: { ...track, id: 'z' } })).positionMs).toBe(2900)
  })
})

describe('ManualSource', () => {
  let source: ManualSource
  const position = () => positionAt(source.getState().now, Date.now())
  beforeEach(() => {
    vi.useFakeTimers()
    localStorage.clear()
    source = new ManualSource()
    source.start()
  })
  afterEach(() => {
    source.stop()
    vi.useRealTimers()
  })

  it('waits for the tap, then runs, pauses, seeks and stops at the end', () => {
    source.load(track)
    vi.advanceTimersByTime(5000)
    expect(position()).toBe(0)
    source.play()
    vi.advanceTimersByTime(4000)
    expect(position()).toBe(4000)
    source.pause()
    vi.advanceTimersByTime(4000)
    expect(position()).toBe(4000)
    source.seek(50_000)
    vi.advanceTimersByTime(11_000)
    expect(source.getState().now.isPlaying).toBe(false)
    source.play()
    expect(position()).toBe(0)
  })

  it('carries on after a reload', () => {
    source.load(track)
    source.play()
    vi.advanceTimersByTime(3000)
    const reloaded = new ManualSource()
    reloaded.start()
    vi.advanceTimersByTime(2000)
    expect(positionAt(reloaded.getState().now, Date.now())).toBe(5000)
    reloaded.stop()
  })
})

it('counts a recognised position from the start of the clip', () => {
  const now = fromRecognition({ title: 'T', artist: 'A', album: '', durationMs: 0, artUrl: null, positionMs: 57_000 }, 1000)
  expect(positionAt(now, 11_000)).toBe(67_000)
})
