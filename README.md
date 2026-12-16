# singsongwordalong

Big synced lyrics for whatever you're playing on Spotify. Prop your phone up sideways and sing.

![Lyrics filling the screen, coloured from the album cover](docs/screenshot.png)

- Follows any of your Spotify devices, and the next song's lyrics load by themselves
- Colours come from the album cover, always easy to read
- Turn on **Meaning** to read Genius notes beside the lyrics
- Keeps the screen on

## Run it

You need Node 22+, Spotify Premium, and a client ID from the [Spotify dashboard](https://developer.spotify.com/dashboard) with `http://127.0.0.1:5173/callback` as a redirect URI.

```bash
npm install
cp .env.example .env.local   # paste in your client ID
npm run dev
```

Deploying, the Genius key and everything else: [docs/GUIDE.md](docs/GUIDE.md).

For personal use. Spotify's developer policy doesn't allow public products that pair its content with lyrics. Lyrics come from [LRCLIB](https://lrclib.net).
