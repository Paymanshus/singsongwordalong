# Features

## 1. Now

"Tested" means unit tests plus a run in desktop Chrome with Spotify's replies simulated. It has also followed a live Spotify account through several songs. Nothing has been checked on a real iPhone yet.

| Feature | Status | Why |
| --- | --- | --- |
| Screen stays on across songs | Tested with a simulated lock | The main complaint about Spotify's own lyrics. The lock is independent of tracks and retaken if dropped. |
| Next song's lyrics load by themselves | Tested | Re-checks at song end and preloads the queued song. |
| Stage view: three lines, auto-fitted | Tested, 667 px phone to 2560 px TV | The point of the app: readable at a glance. |
| Scroll view with "Back to live" | Tested | Full lyrics without losing your place. |
| Album art colours with guaranteed contrast | Tested | Readable at low brightness. Contrast wins over matching the cover. |
| Preset and custom themes | Tested | For when you want fixed colours. |
| Spotify source (PKCE, polling, 401, 429, ads, podcasts, local files) | Tested against simulated replies | Follows playback on any of your devices. |
| Manual source, with tap-a-line sync | Tested with live LRCLIB search | Works with any player today, no account needed. |
| LRCLIB lyrics, cached, with saved offset per track | Tested | Free, no key, covers many songs Spotify lacks. |
| Word-by-word fill | Tested, on by default | Uses LRCLIB word timings or LRC word tags, otherwise runs evenly across the line. |
| Meaning mode | Tested with made-up notes, needs a Genius key | Lyrics beside their Genius notes. Follows the song, or tap a highlighted line. |
| Music video detection and tap-to-sync | Tested with real video details | Videos run to different timings than the album versions the lyrics were made for. |
| Five experimental album art styles | Tested on real covers | To pick a favourite from. |
| Microphone source | Built, behind `VITE_ENABLE_MIC` | AudD accepts browser recordings (checked), but no real song has been recognised through it yet. |
| Installable, opens offline | Offline tested in Chrome | Full screen from the Home Screen. |

## 2. Later

- **Better mic sync from any source:** AudD reports whole seconds and doesn't say whether its offset marks the start or end of the clip; the app assumes the start. ACRCloud returns milliseconds. To switch, sign requests with HMAC-SHA1 in `server/`, send the clip to `/v1/identify`, and map `play_offset_ms` to `positionMs`.
- **Apple Music source:** MusicKit JS can report position, but only for music played inside this app, not the Music app.
- **Last.fm now playing:** names the song from many players but gives no position, so it would need a tap to sync.
- **Native iOS app:** Live Activity for the lock screen, StandBy for a charging phone, ShazamKit for free and precise recognition.
- **Word-level karaoke for more songs:** the display is ready; it depends on LRCLIB gaining more word timings.
- **Translation and romanisation:** a second, smaller line. Needs a translation API behind a Function.
- **Karaoke night:** a YouTube karaoke video or a separated backing track on the big screen, with phones as remotes and for scoring. Mic effects need wired or dedicated mics: phone mics over Wi-Fi lag too much to hear yourself through.
- **Multi-device:** phone as remote, tablet, TV or desktop as display. Layouts already fit; pairing needs a small server.
- **Covers for manually picked songs:** LRCLIB has no art, so these use the chosen theme. Would need an artwork lookup.
- **Sending missing lyrics to LRCLIB:** it accepts contributions, so gaps you notice could be fixed for everyone.

## 3. Not feasible (for now)

- **Reading now-playing from other iPhone apps:** iOS gives web pages no access to what other apps are playing.
- **True lock-screen sync:** web pages stop running when the phone locks. Needs a native Live Activity.
- **Line-synced Home Screen widget:** iOS refreshes widgets every few minutes at best, and lines change every few seconds.
- **Song recognition without a server:** the API key would be visible in the page, and Shazam's recogniser isn't offered to websites.
- **Full lyrics from Genius:** the API leaves lyrics out, and the terms forbid scraping them.
- **A public release using Spotify:** personal apps allow the owner plus five people, and the policy names lyrics integrations as prohibited.
- **Removing vocals from Spotify playback:** Spotify gives apps no access to the audio itself.
