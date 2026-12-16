export type Rgb = readonly [number, number, number]

export const WHITE: Rgb = [255, 255, 255]
export const BLACK: Rgb = [0, 0, 0]

export function fromHex(hex: string): Rgb {
  const n = Number.parseInt(hex.slice(1), 16)
  return [(n >> 16) & 255, (n >> 8) & 255, n & 255]
}

export function toHex(rgb: Rgb): string {
  return `#${rgb.map((c) => Math.round(Math.min(255, Math.max(0, c))).toString(16).padStart(2, '0')).join('')}`
}

export function luminance([r, g, b]: Rgb): number {
  const lin = (c: number) => {
    const v = c / 255
    return v <= 0.04045 ? v / 12.92 : ((v + 0.055) / 1.055) ** 2.4
  }
  return 0.2126 * lin(r) + 0.7152 * lin(g) + 0.0722 * lin(b)
}

/** WCAG contrast ratio, 1 to 21. */
export function contrast(a: Rgb, b: Rgb): number {
  const [x, y] = [luminance(a), luminance(b)]
  return (Math.max(x, y) + 0.05) / (Math.min(x, y) + 0.05)
}

export function mix(a: Rgb, b: Rgb, t: number): Rgb {
  return [a[0] + (b[0] - a[0]) * t, a[1] + (b[1] - a[1]) * t, a[2] + (b[2] - a[2]) * t]
}

export const worstContrast = (color: Rgb, backgrounds: readonly Rgb[]) =>
  Math.min(...backgrounds.map((bg) => contrast(color, bg)))

/** Smallest t in [0, 1] for which ok(t) holds, assuming it stays true after that. */
function firstPassing(ok: (t: number) => boolean): number {
  if (ok(0)) return 0
  let lo = 0
  let hi = 1
  for (let i = 0; i < 12; i++) {
    const mid = (lo + hi) / 2
    if (ok(mid)) hi = mid
    else lo = mid
  }
  return hi
}

/** Moves `color` toward `target` just far enough to reach `ratio` on every background. */
export function ensureContrast(color: Rgb, target: Rgb, backgrounds: readonly Rgb[], ratio: number): Rgb {
  return mix(color, target, firstPassing((t) => worstContrast(mix(color, target, t), backgrounds) >= ratio))
}

/** Moves a background away from `text` just far enough to reach `ratio`, keeping its hue. */
export function ensureBackdrop(background: Rgb, text: Rgb, ratio: number): Rgb {
  const away = luminance(text) > 0.18 ? BLACK : WHITE
  return mix(background, away, firstPassing((t) => contrast(mix(background, away, t), text) >= ratio))
}

/** 0 for grey, 1 for a pure hue. */
export function vividness([r, g, b]: Rgb): number {
  return (Math.max(r, g, b) - Math.min(r, g, b)) / 255
}

/** Lightness 0 to 1, chroma 0 to about 0.32, hue in radians. Equal steps look equal, unlike RGB. */
export type Lch = readonly [l: number, c: number, h: number]
export type Lab = readonly [number, number, number]

export function toLab([r, g, b]: Rgb): Lab {
  const lin = (c: number) => (c / 255 <= 0.04045 ? c / 255 / 12.92 : ((c / 255 + 0.055) / 1.055) ** 2.4)
  const [x, y, z] = [lin(r), lin(g), lin(b)]
  const l = Math.cbrt(0.4122214708 * x + 0.5363325363 * y + 0.0514459929 * z)
  const m = Math.cbrt(0.2119034982 * x + 0.6806995451 * y + 0.1073969566 * z)
  const s = Math.cbrt(0.0883024619 * x + 0.2817188376 * y + 0.6299787005 * z)
  return [
    0.2104542553 * l + 0.793617785 * m - 0.0040720468 * s,
    1.9779984951 * l - 2.428592205 * m + 0.4505937099 * s,
    0.0259040371 * l + 0.7827717662 * m - 0.808675766 * s,
  ]
}

export function toLch(rgb: Rgb): Lch {
  const [l, a, b] = toLab(rgb)
  return [l, Math.hypot(a, b), Math.atan2(b, a)]
}

function linearFromLch([L, c, h]: Lch): Rgb {
  const [a, b] = [c * Math.cos(h), c * Math.sin(h)]
  const l = (L + 0.3963377774 * a + 0.2158037573 * b) ** 3
  const m = (L - 0.1055613458 * a - 0.0638541728 * b) ** 3
  const s = (L - 0.0894841775 * a - 1.291485548 * b) ** 3
  return [
    4.0767416621 * l - 3.3077115913 * m + 0.2309699292 * s,
    -1.2684380046 * l + 2.6097574011 * m - 0.3413193965 * s,
    -0.0041960863 * l - 0.7034186147 * m + 1.707614701 * s,
  ]
}

/** Converts to RGB, giving up chroma, never hue or lightness, when the screen can't show it. */
export function fromLch([l, c, h]: Lch): Rgb {
  const fits = (chroma: number) => linearFromLch([l, chroma, h]).every((v) => v >= -0.0005 && v <= 1.0005)
  let chroma = c
  if (!fits(c)) {
    let [lo, hi] = [0, c]
    for (let i = 0; i < 14; i++) {
      const mid = (lo + hi) / 2
      if (fits(mid)) lo = mid
      else hi = mid
    }
    chroma = lo
  }
  const out = linearFromLch([l, chroma, h]).map((v) => {
    const x = Math.min(1, Math.max(0, v))
    return 255 * (x <= 0.0031308 ? 12.92 * x : 1.055 * x ** (1 / 2.4) - 0.055)
  })
  return [out[0]!, out[1]!, out[2]!]
}

/** The same hue at an exact luminance, as colourful as `chroma` allows. */
export function atLuminance([, , h]: Lch, chroma: number, target: number): Rgb {
  let [lo, hi] = [0, 1]
  for (let i = 0; i < 16; i++) {
    const mid = (lo + hi) / 2
    if (luminance(fromLch([mid, chroma, h])) < target) lo = mid
    else hi = mid
  }
  return fromLch([(lo + hi) / 2, chroma, h])
}

export const labDistance = (a: Rgb, b: Rgb) => {
  const [x, y] = [toLab(a), toLab(b)]
  return Math.hypot(x[0] - y[0], x[1] - y[1], x[2] - y[2])
}
