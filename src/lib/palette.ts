import { BLACK, luminance, mix, toHex, vividness, type Rgb } from './color'
import { themeFromCover, type ArtStyle, type Cover } from './artStyles'
import type { Theme } from './theme'

interface Swatch {
  color: Rgb
  share: number
}

/** Groups pixels into coarse colour buckets, most common first. */
export function swatches(data: ArrayLike<number>): Swatch[] {
  const buckets = new Map<number, [number, number, number, number]>()
  let total = 0
  for (let i = 0; i + 3 < data.length; i += 4) {
    if (data[i + 3]! < 128) continue
    const [r, g, b] = [data[i]!, data[i + 1]!, data[i + 2]!]
    const key = ((r >> 5) << 6) | ((g >> 5) << 3) | (b >> 5)
    const bucket = buckets.get(key) ?? [0, 0, 0, 0]
    bucket[0] += r
    bucket[1] += g
    bucket[2] += b
    bucket[3] += 1
    buckets.set(key, bucket)
    total++
  }
  return [...buckets.values()]
    .map(([r, g, b, n]): Swatch => ({ color: [r / n, g / n, b / n], share: n / total }))
    .sort((a, b) => b.share - a.share)
}

const distance = (a: Rgb, b: Rgb) => Math.hypot(a[0] - b[0], a[1] - b[1], a[2] - b[2])

/**
 * Builds a theme from cover pixels. The stops are raw cover colours: resolveTheme()
 * shifts them afterwards, so contrast always wins over matching the cover.
 */
export function themeFromPixels(data: ArrayLike<number>): Theme | null {
  const all = swatches(data)
  if (all.length === 0) return null

  // Favour colourful areas, but only if they cover enough of the art to be noticed.
  const weight = (s: Swatch) => s.share * (0.25 + vividness(s.color))
  const ranked = [...all].sort((a, b) => weight(b) - weight(a))
  const main = ranked[0]!
  const second = ranked.find((s) => s.share > 0.02 && distance(s.color, main.color) > 70) ?? main
  const accent = all
    .filter((s) => s.share > 0.005)
    .reduce((best, s) => (vividness(s.color) > vividness(best.color) ? s : best), main)

  const brightArea = all.reduce((sum, s) => sum + (luminance(s.color) > 0.45 ? s.share : 0), 0)
  const light = brightArea > 0.6 && luminance(main.color) > 0.35

  // One hue leads. Blending two strong ones turns muddy, so the second only tints the
  // lower half and otherwise shows up as the accent.
  const tinted = mix(main.color, second.color, light ? 0.2 : 0.3)
  const stops = light ? [main.color, tinted] : [main.color, mix(main.color, BLACK, 0.35), mix(tinted, BLACK, 0.7)]

  return {
    id: 'art',
    name: 'Album art',
    stops: stops.map(toHex),
    accent: toHex(accent.color),
    text: light ? '#000000' : '#ffffff',
  }
}

const SIZE = 64
const covers = new Map<string, Promise<Cover | null>>()

/** Reads a cover on a canvas, once. Resolves to null if it can't load or CORS blocks reading it. */
function readCover(url: string): Promise<Cover | null> {
  let cover = covers.get(url)
  if (!cover) {
    cover = new Promise((resolve) => {
      const img = new Image()
      img.crossOrigin = 'anonymous'
      img.onerror = () => resolve(null)
      img.onload = () => {
        try {
          const ctx = newCanvas().getContext('2d', { willReadFrequently: true })!
          ctx.drawImage(img, 0, 0, SIZE, SIZE)
          resolve({ data: ctx.getImageData(0, 0, SIZE, SIZE).data, size: SIZE })
        } catch {
          resolve(null)
        }
      }
      img.src = url
    })
    covers.set(url, cover)
  }
  return cover
}

function newCanvas() {
  const canvas = document.createElement('canvas')
  canvas.width = canvas.height = SIZE
  return canvas
}

/** 'classic' is the original look; the others are in artStyles.ts. */
export async function themeFromArt(url: string, style: ArtStyle | 'classic'): Promise<Theme | null> {
  const cover = await readCover(url)
  if (!cover) return null
  return style === 'classic' ? themeFromPixels(cover.data) : themeFromCover(cover, style)
}

/** Turns a theme's pixels into an image URL. The browser smooths it when stretching. */
export function backdropUrl(pixels: readonly Rgb[]): string {
  const canvas = newCanvas()
  const ctx = canvas.getContext('2d')!
  const image = ctx.createImageData(SIZE, SIZE)
  pixels.forEach((p, i) => image.data.set([p[0], p[1], p[2], 255], i * 4))
  ctx.putImageData(image, 0, 0)
  return canvas.toDataURL()
}
