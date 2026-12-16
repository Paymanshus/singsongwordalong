import { normalise } from './text'

// Scripts written without spaces need one token per character to match at all.
const UNSPACED = /[\p{Script=Han}\p{Script=Hiragana}\p{Script=Katakana}\p{Script=Thai}]/gu

const tokenise = (text: string) =>
  normalise(text.replace(/\[[^\]]*\]/g, ' ')) // section headers such as [Chorus]
    .replace(UNSPACED, ' $& ')
    .split(' ')
    .filter(Boolean)

const MIN_SCORE = 0.72

/**
 * Matches annotated fragments to lyric lines. Lyrics are treated as one stream of words,
 * so a fragment can cover part of a line or several lines, and wording may differ slightly.
 * Returns, for each line index, the indexes of the fragments that cover it.
 */
export function matchFragments(lines: readonly string[], fragments: readonly string[]): Map<number, number[]> {
  const words: string[] = []
  const lineOf: number[] = []
  const lineLength: number[] = []
  lines.forEach((line, i) => {
    const tokens = tokenise(line)
    lineLength.push(tokens.length)
    for (const t of tokens) {
      words.push(t)
      lineOf.push(i)
    }
  })

  const result = new Map<number, number[]>()
  fragments.forEach((fragment, f) => {
    const target = tokenise(fragment)
    if (target.length === 0) return
    for (const matched of findWindows(words, target)) {
      const perLine = new Map<number, number>()
      for (const w of matched) perLine.set(lineOf[w]!, (perLine.get(lineOf[w]!) ?? 0) + 1)
      for (const [line, count] of perLine) {
        // Ignore a stray word or two that spilled into a neighbouring line.
        if (perLine.size > 1 && count < Math.min(3, lineLength[line]! / 2)) continue
        const list = result.get(line) ?? []
        if (!list.includes(f)) result.set(line, [...list, f])
      }
    }
  })
  return result
}

/** Every non-overlapping stretch of `words` close enough to `target`, best first. */
function findWindows(words: string[], target: string[]): number[][] {
  const size = target.length
  // One or two words match all over a song, so accept only the exact phrase, once.
  if (size <= 2) {
    const at = words.findIndex((_, i) => target.every((t, j) => words[i + j] === t))
    return at < 0 ? [] : [target.map((_, j) => at + j)]
  }

  const wanted = new Set(target)
  const found: { score: number; matched: number[] }[] = []
  for (let start = 0; start < words.length; start++) {
    if (!wanted.has(words[start]!)) continue
    const window = words.slice(start, start + size + Math.ceil(size * 0.15))
    if (window.filter((w) => wanted.has(w)).length / size < MIN_SCORE) continue
    const matched = commonSubsequence(window, target).map((i) => start + i)
    const score = matched.length / size
    if (score >= MIN_SCORE) found.push({ score, matched })
  }

  found.sort((a, b) => b.score - a.score)
  const taken: number[][] = []
  for (const { matched } of found) {
    const [from, to] = [matched[0]!, matched.at(-1)!]
    if (taken.every((t) => to < t[0]! || from > t.at(-1)!)) taken.push(matched)
  }
  return taken
}

/** Indexes into `a` of a longest common subsequence of `a` and `b`. */
function commonSubsequence(a: string[], b: string[]): number[] {
  const dp = Array.from({ length: a.length + 1 }, () => new Uint16Array(b.length + 1))
  for (let i = a.length - 1; i >= 0; i--) {
    for (let j = b.length - 1; j >= 0; j--) {
      dp[i]![j] = a[i] === b[j] ? dp[i + 1]![j + 1]! + 1 : Math.max(dp[i + 1]![j]!, dp[i]![j + 1]!)
    }
  }
  const out: number[] = []
  for (let i = 0, j = 0; i < a.length && j < b.length; ) {
    if (a[i] === b[j]) {
      out.push(i)
      i++
      j++
    } else if (dp[i + 1]![j]! >= dp[i]![j + 1]!) i++
    else j++
  }
  return out
}
