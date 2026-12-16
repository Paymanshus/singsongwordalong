# Guide

Large synced lyrics for whatever you're playing on Spotify, made for a phone sitting beside you. Turn it sideways for three huge lines, or hold it upright for the full lyrics.

The screen stays on and the next song's lyrics load by themselves.

## Before you deploy: Spotify's policy on lyrics

Spotify's [Developer Policy](https://developer.spotify.com/policy) (section III.5, in the version effective 7 January 2027) says not to build products that integrate its content with content from another service, and names song lyrics as an example. I found no exception for personal projects. Spotify could disable the client ID. Keep this to yourself and the few people you allowlist, and don't publish it as a product. The "Pick a song" source doesn't use Spotify at all.

Genius allows non-commercial API use only, and its terms forbid scraping. This app uses the API and doesn't scrape.

## Set up Spotify

You need Spotify Premium: Spotify requires it of the app's owner.

1. Open the [Spotify developer dashboard](https://developer.spotify.com/dashboard) and create an app with the Web API enabled.
2. Add these redirect URIs, exactly as written:
   - `http://127.0.0.1:5173/callback` for local development
   - `http://127.0.0.1:8788/callback` for the local production preview
   - `https://YOUR-PROJECT.pages.dev/callback` for Cloudflare Pages, plus your own domain if you use one
3. Copy the **Client ID**. The client secret isn't used.
4. To let someone else sign in, add them under **User Management**. The limit is five people besides you.

Spotify rejects `localhost`, so use `127.0.0.1` everywhere, including in the address bar.

## Run it locally

Needs Node 22 or later.

```bash
npm install
cp .env.example .env.local   # then paste in your client ID
npm run dev                  # http://127.0.0.1:5173
```

| Command | What it does |
| --- | --- |
| `npm test` | Runs the unit tests |
| `npm run build` | Type-checks, then builds to `dist/` |
| `npm run preview` | Builds and serves the site with its Functions on port 8788 |

`npm run dev` serves only the static app. To use Genius annotations while developing, copy `.dev.vars.example` to `.dev.vars`, fill it in, and run `npm run preview` in a second terminal. The dev server forwards `/api` to it.

## Environment variables

Build-time, public, in `.env.local` or the Pages build settings:

| Name | Needed | Purpose |
| --- | --- | --- |
| `VITE_SPOTIFY_CLIENT_ID` | For Spotify | Client ID from the dashboard |
| `VITE_REDIRECT_URI` | No | Overrides the default, which is the current address plus `/callback` |
| `VITE_ENABLE_MIC` | No | `true` shows the microphone source |

Server-side secrets, in `.dev.vars` or as encrypted variables in Pages:

| Name | Needed | Purpose |
| --- | --- | --- |
| `GENIUS_ACCESS_TOKEN` | For Meaning | Create a client at [genius.com/api-clients](https://genius.com/api-clients) (any name and website address will do) and generate a client access token. Without it, Meaning offers a link to search Genius. |
| `AUDD_API_TOKEN` | Only for the mic | Song recognition, from [audd.io](https://audd.io). 300 free requests, then about $5 per 1,000. |

## Deploy to Cloudflare Pages

**From Git.** Push this folder to a repository, then in Cloudflare create a Pages project from it:

- Build command: `npm run build`
- Output directory: `dist`
- Add `VITE_SPOTIFY_CLIENT_ID`, plus any secrets, under the project's variables

**From your machine.** Values come from your `.env.local`, so leave `VITE_REDIRECT_URI` empty:

```bash
npm run build
npx wrangler pages deploy dist
npx wrangler pages secret put GENIUS_ACCESS_TOKEN   # optional, then deploy again
```

Run it from the project root so the `functions/` folder is included. Then add the final `https://…/callback` address to your Spotify app.

If you turn the microphone on, `/api/recognize` spends your AudD credit. It refuses calls from other websites, but a script can fake that, so put Cloudflare Access or a rate-limiting rule in front of it.

## Add it to your iPhone

1. Open the site in Safari, tap **Share**, then **Add to Home Screen**.
2. Open it from the new icon and connect Spotify there. Home Screen apps keep their own storage, so a sign-in from Safari doesn't carry over.
3. Turn off the rotation lock so the phone can switch views.

Keeping the screen on from a Home Screen app needs **iOS 18.4 or later**; before that it works only in Safari. iOS also wants **one tap on the page** before it agrees. Settings shows whether it's active.

Spotify ends every sign-in after 180 days, so expect to reconnect about twice a year.

## How it works

```
src/sources/     Where "now playing" comes from. Each source implements NowPlayingSource.
src/lib/         LRC parsing, lyrics lookup, clock, colours, annotation matching. No React.
src/hooks/       Lyrics loading, wake lock, theme, view and playhead.
src/components/  Stage, Scroll, settings and the song picker.
server/          Genius and AudD clients used by the Functions.
functions/api/   Cloudflare Pages Functions: /api/genius and /api/recognize.
```

To add a player, implement `NowPlayingSource` in `src/sources/types.ts` and register it in `src/sources/index.ts`.

## Decisions I made

- **Position uses the time of the response, not Spotify's `timestamp`.** Adding `timestamp` to `progress_ms` looks like the obvious approach, but Spotify documents `timestamp` as when playback last changed (play, pause, skip), so it would put lyrics minutes off. Small differences between polls are eased in and larger ones snap.
- **The wake lock ignores songs completely.** It is held for as long as the toggle is on, including while paused, and is retaken whenever the browser drops it.
- **Next song:** the app checks again just after a song should end, and preloads the queued song's lyrics and colours.
- **Album art colours are the default**, with Evergreen (green on black) as the fallback. Five experimental ways to read a cover live in `src/lib/artStyles.ts`; to drop one, delete its entry from `ART_STYLES`.
- **Contrast beats colour matching.** Any theme, custom ones included, is adjusted until the current line reaches 9:1 against every part of the gradient, and dimmed lines 5:1. Mostly pale covers switch to black text.
- **A manual view switch lasts until you next rotate.**
- **Blank lines shorter than 4 seconds are skipped** so "♪" doesn't flash between verses.
- **A lyrics match more than 10 seconds off in length is shown unsynced**, since it's probably a different recording.
- **Word-by-word fill is on by default.** It uses real word timings when LRCLIB has them, and otherwise runs evenly across the line.
- **Music videos are recognised by their artwork.** Spotify reports them as ordinary tracks, but their cover is a widescreen frame stored under its own image prefix (`ab6742d3`). That isn't documented, so it could change. Their lyrics stay synced even when lengths differ, and one tap on the line being sung lines them up. The correction is remembered for that video.
- **Meaning uses Genius's API, not a scraper.** Genius answers servers with a human check, and its terms forbid scraping. The API has the same notes. It is called only while Meaning is on.
- **The title links back to Spotify and the cover is never cropped**, as its design guidelines ask. They also say not to blur artwork, which the experimental Blurred cover style does as a background. They also ask for the Spotify logo, which is left out because this app uses no logos.
- **Lyrics and Genius notes are cached** in the browser for up to 90 and 7 days.

## Next ideas

- **Native iOS app**: a Live Activity for the lock screen and StandBy support for a phone on its charger.
- **ShazamKit**: sync from any audio source, with precise offsets and no per-request fee.
- Translation and romanised lyrics.
- Phone as remote, TV or tablet as the display.

[FEATURES.md](../FEATURES.md) has the full list, including what isn't possible and why.
