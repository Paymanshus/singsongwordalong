import { describe, expect, it } from 'vitest'
import { findCurrentLine, parseLrc, sweepProgress, tidyLines } from './lrc'

describe('parseLrc', () => {
  it('reads timestamps with 0, 2 and 3 fraction digits', () => {
    expect(parseLrc('[00:01]a\n[00:02.50]b\n[01:03.125]c\n[00:04:20]d').map((l) => l.timeMs)).toEqual([
      1000, 2500, 4200, 63125,
    ])
  })

  it('expands several timestamps on one line and sorts them', () => {
    expect(parseLrc('[00:30.00][00:10.00]Chorus\n[00:20.00]Verse')).toEqual([
      { timeMs: 10000, text: 'Chorus' },
      { timeMs: 20000, text: 'Verse' },
      { timeMs: 30000, text: 'Chorus' },
    ])
  })

  it('applies [offset:] wherever it appears, positive meaning sooner', () => {
    expect(parseLrc('[00:10.00]a\n[offset:+500]')[0]!.timeMs).toBe(9500)
    expect(parseLrc('[offset:-250]\n[00:10.00]a')[0]!.timeMs).toBe(10250)
    expect(parseLrc('[offset:5000]\n[00:01.00]a')[0]!.timeMs).toBe(0)
  })

  it('keeps blank lines and ignores metadata, untimed text and CRLF', () => {
    expect(parseLrc('﻿[ar:Someone]\r\n[00:01.00] \r\nstray\r\n[00:02.00] hi \r\n')).toEqual([
      { timeMs: 1000, text: '' },
      { timeMs: 2000, text: 'hi' },
    ])
  })

  it('does not mistake bracketed lyrics for a tag', () => {
    expect(parseLrc('[00:01.00][Chorus] hey')[0]!.text).toBe('[Chorus] hey')
  })

  it('reads enhanced word tags, including a trailing end tag', () => {
    const [line] = parseLrc('[00:01.00]<00:01.00>Hello <00:01.50>world<00:02.00>')
    expect(line).toEqual({
      timeMs: 1000,
      text: 'Hello world',
      endMs: 2000,
      words: [
        { timeMs: 1000, text: 'Hello ' },
        { timeMs: 1500, text: 'world' },
      ],
    })
  })

  it('moves word tags along with a repeated line', () => {
    const lines = parseLrc('[00:01.00][00:11.00]<00:01.00>a <00:01.50>b')
    expect(lines[1]!.words!.map((w) => w.timeMs)).toEqual([11000, 11500])
  })

  it('returns nothing for empty or unsynced text', () => {
    expect(parseLrc('')).toEqual([])
    expect(parseLrc('just\nwords')).toEqual([])
  })
})

describe('findCurrentLine', () => {
  const lines = [1000, 2000, 2000, 5000].map((timeMs) => ({ timeMs }))
  it.each([
    [0, -1],
    [999, -1],
    [1000, 0],
    [1999, 0],
    [2000, 2],
    [4999, 2],
    [5000, 3],
    [999999, 3],
  ])('at %i ms returns %i', (pos, index) => {
    expect(findCurrentLine(lines, pos)).toBe(index)
  })
  it('handles no lines', () => expect(findCurrentLine([], 100)).toBe(-1))
})

describe('tidyLines', () => {
  it('drops short blanks, keeps long ones and adds an intro', () => {
    const out = tidyLines(parseLrc('[00:10.00]a\n[00:12.00]\n[00:13.00]b\n[00:15.00]\n[00:16.00]\n[00:30.00]c\n[00:33.00]'))
    expect(out.map((l) => [l.timeMs, l.text])).toEqual([
      [0, ''],
      [10000, 'a'],
      [13000, 'b'],
      [15000, ''],
      [30000, 'c'],
      [33000, ''],
    ])
  })
  it('adds no intro when singing starts straight away', () => {
    expect(tidyLines(parseLrc('[00:01.00]a'))).toHaveLength(1)
  })
})

describe('sweepProgress', () => {
  it('is linear between lines without word timings', () => {
    expect(sweepProgress({ timeMs: 1000, text: 'x' }, { timeMs: 3000, text: 'y' }, 2000)).toBe(0.5)
  })
  it('follows word timings', () => {
    const line = { timeMs: 0, text: 'ab cd', endMs: 2000, words: [{ timeMs: 0, text: 'ab' }, { timeMs: 1800, text: 'cd' }] }
    expect(sweepProgress(line, undefined, 900)).toBe(0.25)
    expect(sweepProgress(line, undefined, 1900)).toBe(0.75)
    expect(sweepProgress(line, undefined, 2000)).toBe(1)
  })
})
