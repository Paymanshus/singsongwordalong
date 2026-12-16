import { sameArtist, sameTitle } from '../src/lib/text'

const API = 'https://api.genius.com'
const PER_PAGE = 50
const MAX_PAGES = 3

export interface Annotation {
  id: number
  fragment: string
  body: string
  url: string
  /** Written or confirmed by the artist. */
  verified: boolean
}

export interface Meaning {
  song: { id: number; url: string; title: string; artist: string } | null
  /** What the song as a whole is about, when Genius has it. */
  about: string
  annotations: Annotation[]
}

interface Hit {
  type: string
  result: { id: number; title: string; url: string; primary_artist: { name: string }; artist_names?: string }
}

interface Referent {
  fragment: string
  is_description?: boolean
  annotations: { id: number; url?: string; share_url?: string; verified?: boolean; body: { plain?: string } }[]
}

async function call<T>(path: string, params: Record<string, string>, token: string): Promise<T> {
  const res = await fetch(`${API}${path}?${new URLSearchParams(params)}`, {
    headers: { Authorization: `Bearer ${token}`, Accept: 'application/json' },
  })
  if (!res.ok) throw new Error(`Genius returned ${res.status}`)
  return ((await res.json()) as { response: T }).response
}

/**
 * The hit that is really this song, or failing that Genius's top song. The panel names the song
 * it found, so a wrong guess is easy to spot.
 */
export function pickHit(hits: Hit[], title: string, artist: string): Hit['result'] | null {
  const songs = hits.filter((h) => h.type === 'song')
  const match = songs.find(
    (h) =>
      sameTitle(h.result.title, title) &&
      (sameArtist(h.result.primary_artist.name, artist) || sameArtist(h.result.artist_names ?? '', artist)),
  )
  return (match ?? songs[0])?.result ?? null
}

export function toAnnotations(referents: Referent[]): Annotation[] {
  return referents
    .filter((r) => !r.is_description)
    .flatMap((r) =>
      r.annotations.map((a) => ({
        id: a.id,
        fragment: r.fragment,
        body: a.body.plain?.trim() ?? '',
        url: a.share_url ?? a.url ?? '',
        verified: a.verified ?? false,
      })),
    )
    .filter((a) => a.body !== '' && a.url.startsWith('https://'))
}

export async function findMeaning(title: string, artist: string, token: string): Promise<Meaning> {
  const { hits } = await call<{ hits: Hit[] }>('/search', { q: `${title} ${artist}` }, token)
  const hit = pickHit(hits, title, artist)
  if (!hit) return { song: null, about: '', annotations: [] }

  const about = call<{ song: { description?: { plain?: string } } }>(`/songs/${hit.id}`, { text_format: 'plain' }, token)
    .then(({ song }) => song.description?.plain?.trim() ?? '')
    .catch(() => '')

  const referents: Referent[] = []
  try {
    for (let page = 1; page <= MAX_PAGES; page++) {
      const batch = await call<{ referents: Referent[] }>(
        '/referents',
        { song_id: String(hit.id), text_format: 'plain', per_page: String(PER_PAGE), page: String(page) },
        token,
      )
      referents.push(...batch.referents)
      if (batch.referents.length < PER_PAGE) break
    }
  } catch {
    // The link and description are still useful.
  }
  const text = await about
  return {
    song: { id: hit.id, url: hit.url, title: hit.title, artist: hit.primary_artist.name },
    about: text === '?' ? '' : text, // Genius's placeholder for "nobody has written this"
    annotations: toAnnotations(referents),
  }
}
