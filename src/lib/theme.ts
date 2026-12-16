import {
  BLACK, WHITE, contrast, ensureBackdrop, ensureContrast, fromHex, labDistance, luminance, mix, toHex, worstContrast, type Rgb,
} from './color'

export interface Theme {
  id: string
  name: string
  /** 2 to 4 hex colours, top to bottom. */
  stops: string[]
  accent: string
  text: string
  /** Colour of words already sung. Without it, words start dimmed and fill with `text`. */
  sung?: string
  /** A square image to stretch behind the lyrics, already dark enough to read on. */
  pixels?: Rgb[]
}

export const PRESETS: Theme[] = [
  { id: 'evergreen', name: 'Evergreen', stops: ['#06170e', '#0b2a1a', '#040705'], accent: '#3be08a', text: '#ffffff' },
  { id: 'rosewater', name: 'Rosewater', stops: ['#3d0a26', '#5a0f38', '#14040d'], accent: '#ff7aa8', text: '#ffffff' },
  { id: 'ember', name: 'Ember', stops: ['#1a0404', '#4a0a08', '#080202'], accent: '#ff6a55', text: '#ffffff' },
  { id: 'tidewater', name: 'Tidewater', stops: ['#03161f', '#064049', '#0a1030'], accent: '#5fe0e6', text: '#ffffff' },
  { id: 'last-light', name: 'Last light', stops: ['#1a0f3a', '#4b1742', '#3a1a08'], accent: '#ffb35c', text: '#ffffff' },
  { id: 'lights-out', name: 'Lights out', stops: ['#000000', '#000000'], accent: '#ffd84d', text: '#ffffff' },
  { id: 'daylight', name: 'Daylight', stops: ['#f3f7ef', '#d3e8da'], accent: '#0b6b3a', text: '#07120c' },
]

export interface ResolvedTheme {
  stops: [Rgb, Rgb, Rgb, Rgb]
  text: Rgb
  soft: Rgb
  dim: Rgb
  accent: Rgb
  onAccent: Rgb
  sung: Rgb
  unsung: Rgb
  surface: Rgb
  light: boolean
}

/** Minimum contrast against every part of the gradient. High, because phones get dimmed. */
export const MIN_TEXT = 9
export const MIN_SOFT = 7
export const MIN_DIM = 5
export const MIN_ACCENT = 5
export const MIN_SUNG = 6

/** Four stops and the midpoints between them: the gradient's extremes lie among these. */
export function sampleGradient(stops: readonly Rgb[]): Rgb[] {
  return stops.flatMap((s, i) => (i === 0 ? [s] : [mix(stops[i - 1]!, s, 0.25), mix(stops[i - 1]!, s, 0.5), mix(stops[i - 1]!, s, 0.75), s]))
}

function padStops(stops: Rgb[]): [Rgb, Rgb, Rgb, Rgb] {
  const [a = BLACK, b = a, c, d] = stops
  if (!c) return [a, mix(a, b, 0.4), mix(a, b, 0.75), b]
  if (!d) return [a, b, b, c]
  return [a, b, c, d]
}

/** Turns a theme into final colours, adjusting whatever would be hard to read. */
export function resolveTheme(theme: Theme): ResolvedTheme {
  const raw = padStops(theme.stops.slice(0, 4).map(fromHex))
  let text = fromHex(theme.text)

  // Mid-tone text can't reach the target on anything, so push it to the nearer extreme first.
  const isLightText = luminance(text) > 0.18
  const extreme = isLightText ? WHITE : BLACK
  text = ensureContrast(text, extreme, [isLightText ? BLACK : WHITE], theme.sung ? 12 : 14)

  let stops = raw.map((s) => ensureBackdrop(s, text, MIN_TEXT)) as [Rgb, Rgb, Rgb, Rgb]
  // Blending two hues can land darker than both, which matters under dark text.
  for (let i = 0; i < 6 && worstContrast(text, sampleGradient(stops)) < MIN_TEXT; i++) {
    stops = stops.map((s) => mix(s, isLightText ? BLACK : WHITE, 0.15)) as [Rgb, Rgb, Rgb, Rgb]
  }

  const backdrop = [...sampleGradient(stops), ...(theme.pixels ?? [])]
  const mean = mix(mix(stops[0], stops[3], 0.5), mix(stops[1], stops[2], 0.5), 0.5)
  const faded = mix(text, mean, 0.75)
  const accent = ensureContrast(fromHex(theme.accent), text, backdrop, MIN_ACCENT)
  const dim = ensureContrast(faded, text, backdrop, MIN_DIM)
  // Filling in a second colour only works if the two are easy to tell apart.
  const ink = theme.sung ? ensureContrast(fromHex(theme.sung), text, backdrop, MIN_SUNG) : text
  const twoInks = labDistance(ink, text) > 0.1
  const darkest = [...stops].sort((a, b) => luminance(a) - luminance(b))[isLightText ? 0 : 3]!

  return {
    stops,
    text,
    soft: ensureContrast(faded, text, backdrop, MIN_SOFT),
    dim,
    accent,
    onAccent: contrast(BLACK, accent) >= contrast(WHITE, accent) ? BLACK : WHITE,
    sung: twoInks ? ink : text,
    unsung: twoInks ? text : dim,
    surface: mix(darkest, text, 0.07),
    light: !isLightText,
  }
}

export function applyTheme(theme: ResolvedTheme, image: string | null = null, root: HTMLElement = document.documentElement) {
  if (image) root.style.setProperty('--backdrop', `url(${image}) center / 100% 100%`)
  else root.style.removeProperty('--backdrop')
  theme.stops.forEach((s, i) => root.style.setProperty(`--stop-${i + 1}`, toHex(s)))
  for (const key of ['text', 'soft', 'dim', 'accent', 'sung', 'unsung', 'surface'] as const) {
    root.style.setProperty(`--${key}`, toHex(theme[key]))
  }
  root.style.setProperty('--on-accent', toHex(theme.onAccent))
  root.style.colorScheme = theme.light ? 'light' : 'dark'
  document.querySelector('meta[name="theme-color"]')?.setAttribute('content', toHex(theme.stops[0]))
}
