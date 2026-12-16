export interface Recognition {
  title: string
  artist: string
  album: string
  /** 0 when unknown. */
  durationMs: number
  artUrl: string | null
  /** Where in the song the clip was recorded. */
  positionMs: number
}

interface AuddReply {
  status: 'success' | 'error'
  error?: { error_code: number; error_message: string }
  result?: {
    title: string
    artist: string
    album?: string
    timecode?: string
    apple_music?: { durationInMillis?: number; artwork?: { url: string } }
  } | null | []
}

export class RecognitionError extends Error {}

/** "02:32" or "1:02:32" to milliseconds. */
export function timecodeToMs(timecode: string): number {
  return timecode.split(':').reduce((total, part) => total * 60 + Number(part), 0) * 1000
}

export function toRecognition(reply: AuddReply): Recognition | null {
  if (reply.status === 'error') {
    const code = reply.error?.error_code
    if (code === 900 || code === 901) throw new RecognitionError('The recognition key is invalid or out of requests.')
    if (code === 300) return null // too short or too quiet to fingerprint
    if (code === 500) throw new RecognitionError('This browser’s recording format isn’t supported.')
    throw new RecognitionError('Song recognition failed.')
  }
  const { result } = reply
  if (!result || Array.isArray(result) || !result.timecode) return null
  return {
    title: result.title,
    artist: result.artist,
    album: result.album ?? '',
    durationMs: result.apple_music?.durationInMillis ?? 0,
    artUrl: result.apple_music?.artwork?.url.replace('{w}', '300').replace('{h}', '300') ?? null,
    positionMs: timecodeToMs(result.timecode),
  }
}

export async function recognise(clip: File, token: string): Promise<Recognition | null> {
  const body = new FormData()
  body.set('api_token', token)
  body.set('return', 'apple_music')
  body.set('file', clip, 'clip')
  const res = await fetch('https://api.audd.io/', { method: 'POST', body })
  if (!res.ok) throw new RecognitionError('Song recognition is not responding.')
  return toRecognition((await res.json()) as AuddReply)
}
