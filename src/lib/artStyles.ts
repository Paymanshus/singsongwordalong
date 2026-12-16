import { BLACK, WHITE, atLuminance, fromLch, labDistance, luminance, toHex, toLab, toLch, type Lch, type Rgb } from './color'
import type { Theme } from './theme'

/** A square cover, read as RGBA bytes. */
export interface Cover {
  data: ArrayLike<number>
  size: number
}

interface Cluster {
  color: Rgb
  lch: Lch
  share: number
}

/**
 * Groups pixels into `k` colours by how alike they look (k-means in OKLab). Starting points are
 * the pixels furthest from each other, so small bright details get a group and results repeat.
 */
export function clusters(pixels: readonly Rgb[], k = 8): Cluster[] {
  if (pixels.length === 0) return []
  const labs = pixels.map(toLab)
  const d2 = (a: readonly number[], b: readonly number[]) => (a[0]! - b[0]!) ** 2 + (a[1]! - b[1]!) ** 2 + (a[2]! - b[2]!) ** 2
  const centres: number[][] = [[0, 1, 2].map((i) => labs.reduce((sum, l) => sum + l[i]!, 0) / labs.length)]
  const nearest = labs.map((l) => d2(l, centres[0]!))
  while (centres.length < k) {
    const far = nearest.indexOf(Math.max(...nearest))
    if (nearest[far]! < 0.0004) break
    centres.push([...labs[far]!])
    labs.forEach((l, i) => (nearest[i] = Math.min(nearest[i]!, d2(l, labs[far]!))))
  }

  const owner = new Uint8Array(labs.length)
  for (let round = 0; round < 8; round++) {
    const sums = centres.map(() => [0, 0, 0, 0])
    labs.forEach((l, i) => {
      let best = 0
      for (let c = 1; c < centres.length; c++) if (d2(l, centres[c]!) < d2(l, centres[best]!)) best = c
      owner[i] = best
      const sum = sums[best]!
      for (let j = 0; j < 3; j++) sum[j]! += l[j]!
      sum[3]! += 1
    })
    sums.forEach((s, c) => s[3] && (centres[c] = [s[0]! / s[3]!, s[1]! / s[3]!, s[2]! / s[3]!]))
  }
  return centres
    .map((centre, c) => {
      const lch: Lch = [centre[0]!, Math.hypot(centre[1]!, centre[2]!), Math.atan2(centre[2]!, centre[1]!)]
      return { color: fromLch(lch), lch, share: owner.reduce((n, o) => n + Number(o === c), 0) / labs.length }
    })
    .filter((c) => c.share > 0)
    .sort((a, b) => b.share - a.share)
}

const TAU = Math.PI * 2
const hueGap = (a: number, b: number) => Math.abs(((a - b + Math.PI * 3) % TAU) - Math.PI)
const GREY = 0.035
/** Sung words: bright enough to pass on every dark backdrop here, with room left for colour. */
const BRIGHT = 0.43

const most = <T,>(list: readonly T[], score: (item: T) => number): T | undefined =>
  list.reduce<T | undefined>((best, item) => (best === undefined || score(item) > score(best) ? item : best), undefined)

/** The colour people would name if asked what stands out. Warm gold when the cover is all greys. */
function standout(all: readonly Cluster[], avoid?: Rgb): Rgb {
  const pick = most(
    all.filter((c) => c.lch[1] > GREY && c.share > 0.004 && (!avoid || labDistance(c.color, avoid) > 0.12)),
    (c) => c.lch[1] * c.share ** 0.2,
  )
  return pick ? atLuminance(pick.lch, Math.max(pick.lch[1], 0.15), BRIGHT) : atLuminance([0, 0, 1.5], 0.12, BRIGHT)
}

const base = { id: 'art', text: '#ffffff' }

/** The cover itself, blurred until only its light is left, then darkened pixel by pixel. */
function blurred({ data, size }: Cover, all: Cluster[]): Theme {
  let grid = Float32Array.from({ length: size * size * 3 }, (_, i) => data[Math.floor(i / 3) * 4 + (i % 3)]!)
  const radius = Math.round(size / 7)
  for (let pass = 0; pass < 3; pass++) {
    for (const step of [1, size]) {
      const next = new Float32Array(grid.length)
      for (let i = 0; i < size * size; i++) {
        const at = step === 1 ? i % size : Math.floor(i / size)
        for (let c = 0; c < 3; c++) {
          let sum = 0
          for (let o = -radius; o <= radius; o++) sum += grid[(i + (Math.min(size - 1, Math.max(0, at + o)) - at) * step) * 3 + c]!
          next[i * 3 + c] = sum / (radius * 2 + 1)
        }
      }
      grid = next
    }
  }
  const MAX_L = 0.36
  const pixels = Array.from({ length: size * size }, (_, i) => {
    const [l, c, h] = toLch([grid[i * 3]!, grid[i * 3 + 1]!, grid[i * 3 + 2]!])
    // Blurring greys colours out, so some is put back. Lightness is squeezed, not cut, to keep shapes.
    return fromLch([0.1 + (MAX_L - 0.1) * Math.min(1, l * 1.45), Math.min(0.17, c * 1.7), h])
  })
  const row = (y: number) => pixels[Math.round(y * (size - 1)) * size + (size >> 1)]!
  return { ...base, name: 'Blurred cover', stops: [0, 0.35, 0.65, 1].map((y) => toHex(row(y))), accent: toHex(standout(all)), sung: toHex(standout(all)), pixels }
}

/** The colour the cover fades out with at its borders, with words in the colours that stand apart from it. */
function edge({ data, size }: Cover, all: Cluster[]): Theme {
  const band = Math.max(2, Math.round(size * 0.05))
  const border: Rgb[] = []
  for (let i = 0; i < size * size; i++) {
    const [x, y] = [i % size, Math.floor(i / size)]
    if (Math.min(x, y, size - 1 - x, size - 1 - y) < band) border.push([data[i * 4]!, data[i * 4 + 1]!, data[i * 4 + 2]!])
  }
  const bg = clusters(border, 5)[0]!
  const light = luminance(bg.color) > 0.3
  const apart = all.filter((c) => labDistance(c.color, bg.color) > 0.25)
  const text = most(apart, (c) => c.share * (0.4 + c.lch[1] * 4))
  const ink = text ? atLuminance(text.lch, text.lch[1], light ? 0.015 : 0.62) : light ? BLACK : WHITE
  const back = light ? atLuminance(bg.lch, bg.lch[1], Math.max(0.62, luminance(bg.color))) : atLuminance(bg.lch, bg.lch[1], Math.min(0.022, luminance(bg.color)))
  const pop = text && most(apart.filter((c) => c.lch[1] > GREY && hueGap(c.lch[2], text.lch[2]) > 0.6), (c) => c.lch[1] * c.share ** 0.3)
  const sung = pop ? atLuminance(pop.lch, Math.max(pop.lch[1], 0.14), light ? 0.055 : BRIGHT) : light ? BLACK : standout(all, ink)
  return { ...base, name: 'Cover edge', stops: [toHex(back), toHex(back)], text: toHex(ink), accent: toHex(sung), sung: toHex(sung) }
}

/** One loud colour from the cover, kept loud, with black or white words: whichever changes it least. */
function poster(_: Cover, all: Cluster[]): Theme {
  const pick = most(all.filter((c) => c.lch[1] > GREY && c.share > 0.01), (c) => c.lch[1] * 3 + Math.min(c.share, 0.3) - Math.abs(c.lch[0] - 0.65) * 0.5) ?? all[0]!
  const chroma = pick.lch[1] > GREY ? Math.max(pick.lch[1], 0.13) : pick.lch[1]
  const lum = luminance(pick.color)
  const [forBlack, forWhite] = [atLuminance(pick.lch, chroma, Math.max(0.42, lum)), atLuminance(pick.lch, chroma, Math.min(0.06, lum))]
  const onBlack = labDistance(forBlack, pick.color) <= labDistance(forWhite, pick.color) * 1.15
  const back = onBlack ? forBlack : forWhite
  return { ...base, name: 'Poster', stops: [toHex(back), toHex(back)], text: onBlack ? '#000000' : '#ffffff', accent: onBlack ? '#000000' : '#ffffff' }
}

/** One hue throughout, from near-black to pastel, the way Android tints itself to a wallpaper. */
function oneHue(_: Cover, all: Cluster[]): Theme {
  // Material's score: how much of the cover it fills, plus how colourful it is.
  const tinted = all.filter((c) => c.share > 0.02 && c.lch[1] > 0.06)
  const seed = most(tinted.length > 0 ? tinted : all, (c) => c.share * 0.7 + (c.lch[1] - 0.12) * (c.lch[1] > 0.12 ? 3 : 1.5))!
  const chroma = seed.lch[1] > GREY ? Math.max(seed.lch[1], 0.14) : seed.lch[1]
  const tone = (lum: number, c: number) => toHex(atLuminance(seed.lch, c, lum))
  return { ...base, name: 'One hue', stops: [tone(0.026, chroma * 0.75), tone(0.016, chroma * 0.6), tone(0.006, chroma * 0.45)], text: tone(0.82, chroma * 0.2), accent: tone(BRIGHT, chroma), sung: tone(BRIGHT, Math.max(chroma, 0.2)) }
}

/** The two colours on the cover that disagree the most: one behind the words, one in them. */
function clash(_: Cover, all: Cluster[]): Theme {
  const coloured = all.filter((c) => c.lch[1] > GREY && c.share > 0.008)
  const pairs = coloured.flatMap((a, i) => coloured.slice(i + 1).map((b) => [a, b] as const))
  const pair = most(pairs, ([a, b]) => hueGap(a.lch[2], b.lch[2]) * Math.sqrt(a.lch[1] * b.lch[1]) * (a.share * b.share) ** 0.15)
  if (!pair) {
    // Only one real colour here, so its opposite stands in for the second.
    const ink = standout(all)
    const opposite: Lch = [0, 0, toLch(ink)[2] + Math.PI]
    const behind = [0.022, 0.014].map((lum) => toHex(atLuminance(opposite, 0.07, lum)))
    return { ...base, name: 'Two colours', stops: behind, text: toHex(atLuminance(toLch(ink), 0.15, 0.6)), accent: toHex(ink), sung: '#ffffff' }
  }
  // Blues and reds stay rich when dark; yellows and greens turn to mud, so they go in the words.
  const depth = (c: Cluster) => Math.cos(c.lch[2] - 5) // strongest around blue and violet
  const [back, ink] = depth(pair[0]) >= depth(pair[1]) ? pair : [pair[1], pair[0]]
  const behind = (lum: number) => toHex(atLuminance(back.lch, Math.max(back.lch[1], 0.14), lum))
  return { ...base, name: 'Two colours', stops: [behind(0.022), behind(0.016)], text: toHex(atLuminance(ink.lch, Math.max(ink.lch[1], 0.15), 0.6)), accent: toHex(atLuminance(ink.lch, Math.max(ink.lch[1], 0.15), 0.6)), sung: '#ffffff' }
}

export const ART_STYLES = {
  blurred: { name: 'Blurred cover', make: blurred },
  edge: { name: 'Cover edge', make: edge },
  poster: { name: 'Poster', make: poster },
  hue: { name: 'One hue', make: oneHue },
  clash: { name: 'Two colours', make: clash },
} as const

export type ArtStyle = keyof typeof ART_STYLES

export function themeFromCover(cover: Cover, style: ArtStyle): Theme | null {
  const pixels: Rgb[] = []
  for (let i = 0; i + 3 < cover.data.length; i += 4) {
    if (cover.data[i + 3]! >= 128) pixels.push([cover.data[i]!, cover.data[i + 1]!, cover.data[i + 2]!])
  }
  return pixels.length < cover.size * cover.size ? null : ART_STYLES[style].make(cover, clusters(pixels))
}

