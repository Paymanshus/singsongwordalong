// @vitest-environment node
import { afterEach, describe, expect, it, vi } from 'vitest'
import { timecodeToMs, toRecognition } from './audd'
import { findMeaning, pickHit, toAnnotations } from './genius'
import { isSameOrigin } from './http'

const hit = (title: string, artist: string, id = 1) => ({
  type: 'song', result: { id, title, url: `https://genius.com/${id}`, primary_artist: { name: artist } },
})
const referent = (id: number, over = {}) => ({
  fragment: `line ${id}`, annotations: [{ id, share_url: `https://genius.com/${id}`, body: { plain: `note ${id}` } }], ...over,
})

describe('genius', () => {
  afterEach(() => vi.unstubAllGlobals())

  it('picks the right song, else the top one', () => {
    const hits = [hit('Song (Romanized)', 'Genius Romanizations'), hit('Song', 'Band', 2)]
    expect(pickHit(hits, 'Song', 'Band')?.id).toBe(2)
    expect(pickHit(hits, 'Other', 'Band')?.id).toBe(1)
    expect(pickHit([], 'Other', 'Band')).toBeNull()
  })
  it('drops song descriptions and empty notes', () => {
    const refs = [referent(1), referent(2, { is_description: true }), referent(3, { annotations: [{ id: 3, share_url: 'https://x', body: { plain: ' ' } }] })]
    expect(toAnnotations(refs).map((a) => a.id)).toEqual([1])
  })
  it('follows pages and sends the token as a header', async () => {
    const fetchMock = vi.fn<typeof fetch>(async (input) => {
      const url = new URL(String(input))
      const response = url.pathname === '/search'
        ? { hits: [hit('Song', 'Band', 9)] }
        : url.pathname.startsWith('/songs/') ? { song: { description: { plain: 'About it' } } }
        : { referents: Array.from({ length: url.searchParams.get('page') === '1' ? 50 : 2 }, (_, i) => referent(i)) }
      return Response.json({ response })
    })
    vi.stubGlobal('fetch', fetchMock)
    const meaning = await findMeaning('Song', 'Band', 'secret')
    expect(meaning.song?.url).toBe('https://genius.com/9')
    expect(meaning.about).toBe('About it')
    expect(meaning.annotations).toHaveLength(52)
    expect(fetchMock).toHaveBeenCalledTimes(4)
    for (const [url, init] of fetchMock.mock.calls) {
      expect(String(url)).not.toContain('secret')
      expect(new Headers(init!.headers).get('Authorization')).toBe('Bearer secret')
    }
  })
  it('keeps the link when annotations fail', async () => {
    vi.stubGlobal('fetch', async (u: string) => u.includes('/search') ? Response.json({ response: { hits: [hit('Song', 'Band')] } }) : new Response('', { status: 500 }))
    expect(await findMeaning('Song', 'Band', 't')).toEqual({ song: { id: 1, url: 'https://genius.com/1', title: 'Song', artist: 'Band' }, about: '', annotations: [] })
  })
})

describe('audd', () => {
  it('reads timecodes', () => {
    expect(timecodeToMs('00:57')).toBe(57_000)
    expect(timecodeToMs('1:02:03')).toBe(3_723_000)
  })
  it('maps matches, misses and errors', () => {
    expect(toRecognition({ status: 'success', result: { title: 'T', artist: 'A', timecode: '00:57', apple_music: { durationInMillis: 5, artwork: { url: 'https://i/{w}x{h}.jpg' } } } }))
      .toMatchObject({ positionMs: 57_000, durationMs: 5, artUrl: 'https://i/300x300.jpg' })
    expect(toRecognition({ status: 'success', result: null })).toBeNull()
    expect(() => toRecognition({ status: 'error', error: { error_code: 900, error_message: '' } })).toThrow('key')
  })
})

it('accepts only same-origin callers', () => {
  const req = (headers: Record<string, string>) => new Request('https://app.example/api/genius', { headers })
  expect(isSameOrigin(req({ 'Sec-Fetch-Site': 'same-origin' }))).toBe(true)
  expect(isSameOrigin(req({ 'Sec-Fetch-Site': 'cross-site' }))).toBe(false)
  expect(isSameOrigin(req({ Origin: 'https://app.example' }))).toBe(true)
  expect(isSameOrigin(req({}))).toBe(false)
})
