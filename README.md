# singsongwordalong

Big synced lyrics for whatever you're playing on Spotify. Prop your phone up sideways and sing.

**[Open the app](https://singsongwordalong.pages.dev)**

![Lyrics filling the screen, coloured from the album cover](docs/screenshot.png)

- **Follows Spotify** on any of your devices. The next song's lyrics load by themselves.
- **Fills in each line as it's sung**, word by word where timings exist.
- **Colours come from the album cover**, in six different styles, and always stay easy to read.
- **Meaning** shows Genius notes beside the lyrics.
- **Music videos** are recognised, and one tap lines the lyrics up.
- **Keeps the screen on**, and installs to your Home Screen.

## Who can use it

- **Without signing in:** anyone. Choose "Pick a song yourself", search, and tap Start when the music does.
- **With Spotify:** only people the app's owner has added. Spotify limits personal apps to five.

There's no server-side account or tracking. Your Spotify sign-in stays in your browser.

## Run your own

You need Node 22+, Spotify Premium, and a client ID from the [Spotify dashboard](https://developer.spotify.com/dashboard) with `http://127.0.0.1:5173/callback` as a redirect URI.

```bash
npm install
cp .env.example .env.local   # paste in your client ID
npm run dev
```

No keys are stored in this repository. Deploying, the Genius key and everything else are in [docs/GUIDE.md](docs/GUIDE.md), and the full feature list is in [FEATURES.md](FEATURES.md).

## Credits

Built with React, Vite and Cloudflare Pages. Lyrics come from [LRCLIB](https://lrclib.net) and notes from [Genius](https://genius.com). A personal, non-commercial project, not affiliated with Spotify or Genius.
