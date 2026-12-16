import { findMeaning } from '../../server/genius'
import { isSameOrigin, json } from '../../server/http'
import { cleanTitle, primaryArtist } from '../../src/lib/text'

interface Env {
  GENIUS_ACCESS_TOKEN?: string
}

/** GET /api/genius?title=&artist= returns the song's Genius page and its annotations. */
export const onRequestGet: PagesFunction<Env> = async ({ request, env }) => {
  if (!isSameOrigin(request)) return json({ error: 'Not allowed.' }, 403)
  if (!env.GENIUS_ACCESS_TOKEN) return json({ error: 'not_configured' }, 501)

  const params = new URL(request.url).searchParams
  const title = params.get('title')?.slice(0, 200)
  const artist = params.get('artist')?.slice(0, 200)
  if (!title || !artist) return json({ error: 'title and artist are required.' }, 400)

  try {
    const meaning = await findMeaning(cleanTitle(title), primaryArtist(artist), env.GENIUS_ACCESS_TOKEN)
    return json(meaning, 200, { 'Cache-Control': 'private, max-age=86400' })
  } catch {
    return json({ error: 'Genius is not responding.' }, 502)
  }
}
