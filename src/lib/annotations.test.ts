import { describe, expect, it } from 'vitest'
import { matchFragments } from './annotations'

// Invented lines, so no real lyrics live in the repo.
const lines = [
  'The kettle sings at half past nine',
  'And I don’t know the tune',
  '',
  'Paper boats across the kitchen floor',
  'Paper boats, they never reach the door',
  'The kettle sings at half past nine',
]
const match = (...fragments: string[]) =>
  Object.fromEntries([...matchFragments(lines, fragments)].sort(([a], [b]) => a - b))

describe('matchFragments', () => {
  it('ignores case and punctuation, and marks every repeat', () => {
    expect(match('THE KETTLE SINGS, at half-past nine!')).toEqual({ 0: [0], 5: [0] })
  })
  it('matches part of a line', () => {
    expect(match('across the kitchen floor')).toEqual({ 3: [0] })
  })
  it('matches several lines under a section header', () => {
    expect(match('[Chorus]\nPaper boats across the kitchen floor\nPaper boats they never reach the door')).toEqual({ 3: [0], 4: [0] })
  })
  it('tolerates small wording differences', () => {
    expect(match("And I dont know that tune\nPaper boats across a kitchen floor")).toEqual({ 1: [0], 3: [0] })
  })
  it('keeps overlapping annotations apart', () => {
    expect(match('never reach the door', 'Paper boats they never reach the door')).toEqual({ 4: [0, 1] })
  })
  it('rejects unrelated text and bare headers', () => {
    expect(match('something else entirely here', '[Verse 1]', '')).toEqual({})
  })
  it('marks a very short fragment only once', () => {
    expect(match('paper boats')).toEqual({ 3: [0] })
  })
  it('works for scripts without spaces', () => {
    expect([...matchFragments(['紙の船が流れる', '朝が来る'], ['紙の船が流れる']).keys()]).toEqual([0])
  })
})
