/** Lowercase, strip accents and punctuation, collapse spaces. Keeps every script's letters. */
export function normalise(text: string): string {
  return text
    .normalize('NFKD')
    .replace(/\p{M}+/gu, '')
    .toLowerCase()
    .replace(/['’‘`´]/g, '')
    .replace(/&/g, ' and ')
    .replace(/[^\p{L}\p{N}]+/gu, ' ')
    .trim()
}

/** Removes the parts of a title that differ between releases: "- Remastered 2009", "(feat. X)". */
export function cleanTitle(title: string): string {
  const cleaned = title
    .replace(/\s*[([](?:feat|ft|with|from|remaster|deluxe|bonus|explicit|\d{4})\b[^)\]]*[)\]]/gi, '')
    .replace(/\s+-\s+(?:.*\b(?:remaster(?:ed)?|version|edit|mix|mono|stereo|single|bonus|from)\b.*|feat\..*)$/i, '')
    .replace(/\s+(?:feat|ft)\.\s.*$/i, '')
    .trim()
  return cleaned || title
}

export function primaryArtist(artist: string): string {
  return artist.split(/,\s/)[0]!.trim()
}

/** Whether two credits name an artist in common, allowing "A, B" against "A feat. B". */
export function sameArtist(a: string, b: string): boolean {
  const [x, y] = [normalise(a), normalise(b)]
  if (!x || !y) return false
  if (x.includes(y) || y.includes(x)) return true
  const split = (s: string) => s.split(/,|&| x | feat\.? | ft\.? | and | with /i).map(normalise).filter(Boolean)
  const others = new Set(split(b))
  return split(a).some((name) => others.has(name))
}

export function sameTitle(a: string, b: string): boolean {
  const [x, y] = [normalise(cleanTitle(a)), normalise(cleanTitle(b))]
  return x !== '' && (x === y || x.replace(/ /g, '') === y.replace(/ /g, ''))
}

export function formatTime(ms: number): string {
  const s = Math.max(0, Math.round(ms / 1000))
  return `${Math.floor(s / 60)}:${String(s % 60).padStart(2, '0')}`
}
