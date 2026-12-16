export interface LyricWord {
  timeMs: number
  text: string
}

export interface LyricLine {
  timeMs: number
  /** Empty for blank or instrumental lines. */
  text: string
  /** When the singer stops, if the source says so. */
  endMs?: number
  words?: LyricWord[]
}

const LINE_TIME = /^\s*\[(\d{1,3}):(\d{1,2})(?:[.:](\d{1,3}))?\]/
const WORD_TIME = /<(\d{1,3}):(\d{1,2})(?:[.:](\d{1,3}))?>/g
const OFFSET = /^\s*\[offset:\s*([+-]?\d+)\s*\]/i

function toMs(min: string, sec: string, frac = ''): number {
  const fraction = frac ? Number(frac.padEnd(3, '0')) : 0
  return Number(min) * 60_000 + Number(sec) * 1000 + fraction
}

/**
 * Parses LRC text into lines sorted by time.
 * A positive [offset:] makes lyrics appear sooner, as the LRC convention says.
 */
export function parseLrc(source: string): LyricLine[] {
  let offsetMs = 0
  const lines: LyricLine[] = []

  for (const raw of source.replace(/^﻿/, '').split(/\r\n|\r|\n/)) {
    const offset = OFFSET.exec(raw)
    if (offset) {
      offsetMs = Number(offset[1])
      continue
    }

    const times: number[] = []
    let rest = raw
    for (let m = LINE_TIME.exec(rest); m; m = LINE_TIME.exec(rest)) {
      times.push(toMs(m[1]!, m[2]!, m[3]))
      rest = rest.slice(m[0].length)
    }
    if (times.length === 0) continue // metadata tag or untimed text

    const { text, words, endMs } = parseWords(rest)
    const first = times[0]!
    for (const timeMs of times) {
      // Word tags are absolute, so a repeated line needs them moved along with it.
      const shift = timeMs - first
      lines.push({
        timeMs,
        text,
        ...(words && { words: words.map((w) => ({ ...w, timeMs: w.timeMs + shift })) }),
        ...(endMs !== undefined && { endMs: endMs + shift }),
      })
    }
  }

  const shifted = (ms: number) => Math.max(0, ms - offsetMs)
  return lines
    .map((l) => ({
      ...l,
      timeMs: shifted(l.timeMs),
      ...(l.words && { words: l.words.map((w) => ({ ...w, timeMs: shifted(w.timeMs) })) }),
      ...(l.endMs !== undefined && { endMs: shifted(l.endMs) }),
    }))
    .sort((a, b) => a.timeMs - b.timeMs)
}

function parseWords(body: string): Pick<LyricLine, 'text' | 'words' | 'endMs'> {
  const tags = [...body.matchAll(WORD_TIME)]
  const text = body.replace(WORD_TIME, '').replace(/\s+/g, ' ').trim()
  if (tags.length === 0) return { text }

  const words: LyricWord[] = []
  let endMs: number | undefined
  tags.forEach((tag, i) => {
    const timeMs = toMs(tag[1]!, tag[2]!, tag[3])
    const chunk = body.slice(tag.index + tag[0].length, tags[i + 1]?.index ?? body.length)
    if (chunk.trim()) words.push({ timeMs, text: chunk })
    else if (i === tags.length - 1) endMs = timeMs // a trailing empty tag marks the line end
  })
  return words.length ? { text, words, endMs } : { text }
}

/** Index of the last line that has started, or -1 before the first one. */
export function findCurrentLine(lines: readonly { timeMs: number }[], positionMs: number): number {
  let lo = 0
  let hi = lines.length
  while (lo < hi) {
    const mid = (lo + hi) >>> 1
    if (lines[mid]!.timeMs <= positionMs) lo = mid + 1
    else hi = mid
  }
  return lo - 1
}

/** Gaps shorter than this keep the previous line up instead of flashing a "♪". */
export const MIN_GAP_MS = 4000

/**
 * Prepares parsed lines for display: drops blanks too short to read as a break,
 * merges runs of blanks, and adds a "♪" for a long intro.
 */
export function tidyLines(lines: readonly LyricLine[]): LyricLine[] {
  const out: LyricLine[] = []
  if (lines[0]?.text && lines[0].timeMs >= MIN_GAP_MS) out.push({ timeMs: 0, text: '' })
  lines.forEach((line, i) => {
    if (line.text) {
      out.push(line)
      return
    }
    if (out.length > 0 && out.at(-1)!.text === '') return
    const next = lines.slice(i + 1).find((l) => l.text)
    if (!next || next.timeMs - line.timeMs >= MIN_GAP_MS) out.push({ timeMs: line.timeMs, text: '' })
  })
  return out
}

const MAX_SWEEP_MS = 8000

/** How much of a line has been sung, 0 to 1. Uses word timings when the line has them. */
export function sweepProgress(line: LyricLine, next: LyricLine | undefined, positionMs: number): number {
  const end = line.endMs ?? Math.min(next?.timeMs ?? Infinity, line.timeMs + MAX_SWEEP_MS)
  if (positionMs >= end) return 1
  if (positionMs <= line.timeMs) return 0
  if (!line.words?.length) return (positionMs - line.timeMs) / (end - line.timeMs)

  const total = line.words.reduce((n, w) => n + w.text.length, 0)
  let done = 0
  for (let i = 0; i < line.words.length; i++) {
    const word = line.words[i]!
    const wordEnd = line.words[i + 1]?.timeMs ?? end
    if (positionMs < wordEnd) {
      const span = Math.max(1, wordEnd - word.timeMs)
      const part = Math.max(0, positionMs - word.timeMs) / span
      return (done + word.text.length * part) / total
    }
    done += word.text.length
  }
  return 1
}
