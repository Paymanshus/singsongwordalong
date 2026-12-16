import { recognise, RecognitionError } from '../../server/audd'
import { isSameOrigin, json } from '../../server/http'

interface Env {
  AUDD_API_TOKEN?: string
}

const MAX_BYTES = 2_000_000 // an 8 second clip is well under 1 MB

/** POST /api/recognize with a short audio clip returns the song and the position it was heard at. */
export const onRequestPost: PagesFunction<Env> = async ({ request, env }) => {
  if (!isSameOrigin(request)) return json({ error: 'Not allowed.' }, 403)
  if (!env.AUDD_API_TOKEN) return json({ error: 'Song recognition isn’t set up on this site.' }, 501)
  if (Number(request.headers.get('Content-Length') ?? 0) > MAX_BYTES) return json({ error: 'Clip is too long.' }, 413)

  try {
    const file = (await request.formData()).get('file')
    if (!file || typeof file === 'string') return json({ error: 'No audio received.' }, 400)
    if ((file as File).size > MAX_BYTES) return json({ error: 'Clip is too long.' }, 413)
    return json({ match: await recognise(file as File, env.AUDD_API_TOKEN) })
  } catch (error) {
    return json({ error: error instanceof RecognitionError ? error.message : 'Song recognition failed.' }, 502)
  }
}
