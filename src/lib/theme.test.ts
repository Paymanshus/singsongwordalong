import { describe, expect, it } from 'vitest'
import { contrast, fromHex, luminance, worstContrast } from './color'
import { ART_STYLES, themeFromCover, type ArtStyle } from './artStyles'
import { themeFromPixels } from './palette'
import { MIN_ACCENT, MIN_DIM, MIN_SOFT, MIN_SUNG, MIN_TEXT, PRESETS, resolveTheme, sampleGradient, type Theme } from './theme'

function expectReadable(theme: Theme) {
  const r = resolveTheme(theme)
  const backdrop = sampleGradient(r.stops)
  expect(worstContrast(r.text, backdrop)).toBeGreaterThanOrEqual(MIN_TEXT - 0.01)
  expect(worstContrast(r.soft, backdrop)).toBeGreaterThanOrEqual(MIN_SOFT - 0.01)
  expect(worstContrast(r.dim, backdrop)).toBeGreaterThanOrEqual(MIN_DIM - 0.01)
  expect(worstContrast(r.accent, backdrop)).toBeGreaterThanOrEqual(MIN_ACCENT - 0.01)
  expect(worstContrast(r.sung, backdrop)).toBeGreaterThanOrEqual(MIN_SUNG - 0.01)
  expect(worstContrast(r.unsung, backdrop)).toBeGreaterThanOrEqual(MIN_DIM - 0.01)
  for (const ink of [r.text, r.sung]) expect(worstContrast(ink, theme.pixels ?? [r.stops[0]])).toBeGreaterThanOrEqual(MIN_SUNG - 0.01)
  expect(contrast(r.onAccent, r.accent)).toBeGreaterThanOrEqual(4.5)
  expect(contrast(r.dim, r.surface)).toBeGreaterThanOrEqual(4)
  return r
}

const pixels = (...areas: [string, number][]) =>
  areas.flatMap(([hex, count]) => Array.from({ length: count }, () => [...fromHex(hex), 255]).flat())

describe('themes stay readable', () => {
  it.each(PRESETS.map((p) => [p.name, p] as const))('preset %s', (_, preset) => void expectReadable(preset))

  it('any custom combination, however bad', () => {
    let seed = 7
    const rand = () => (seed = (seed * 48271) % 2147483647) / 2147483647
    const hex = () => `#${Math.floor(rand() * 0xffffff).toString(16).padStart(6, '0')}`
    for (let i = 0; i < 400; i++) {
      const stops = Array.from({ length: 2 + (i % 3) }, hex)
      expectReadable({ id: 'x', name: 'x', stops, accent: hex(), text: hex() })
    }
  })
})

describe('themeFromPixels', () => {
  it('keeps white text and the cover hue on a colourful cover', () => {
    const theme = themeFromPixels(pixels(['#c01818', 700], ['#101010', 300]))!
    const r = expectReadable(theme)
    expect(r.light).toBe(false)
    expect(r.stops[0][0]).toBeGreaterThan(r.stops[0][1] * 2)
  })
  it('switches to black text on a mostly pale cover', () => {
    const r = expectReadable(themeFromPixels(pixels(['#f2e9c9', 900], ['#3a5a90', 100]))!)
    expect(r.light).toBe(true)
    expect(luminance(r.text)).toBe(0)
  })
  it('handles flat black and flat mid-grey covers', () => {
    expectReadable(themeFromPixels(pixels(['#000000', 10]))!)
    expectReadable(themeFromPixels(pixels(['#808080', 10]))!)
  })
  it('returns null when there is nothing to read', () => {
    expect(themeFromPixels([0, 0, 0, 0])).toBeNull()
  })
})

describe('album art styles', () => {
  const size = 16
  const cover = (...areas: [string, number][]) => ({ data: pixels(...areas), size })
  const covers = {
    colourful: cover(['#c01818', 100], ['#1450c8', 80], ['#f2c12e', 40], ['#101010', 36]),
    pale: cover(['#f2e9c9', 220], ['#3a5a90', 36]),
    black: cover(['#000000', 256]),
    white: cover(['#ffffff', 256]),
    grey: cover(['#808080', 200], ['#303030', 56]),
  }
  const styles = Object.keys(ART_STYLES) as ArtStyle[]
  it.each(styles.flatMap((s) => Object.entries(covers).map(([name, c]) => [s, name, c] as const)))('%s stays readable on a %s cover', (style, _, c) => {
    expectReadable(themeFromCover(c, style)!)
  })
  it('gives each style its own look on a colourful cover', () => {
    const looks = styles.map((s) => {
      const r = resolveTheme(themeFromCover(covers.colourful, s)!)
      return [r.stops[0], r.text, r.sung].map((c) => c.map(Math.round).join()).join(' ')
    })
    expect(new Set(looks).size).toBe(styles.length)
  })
})
