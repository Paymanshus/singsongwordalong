# singsongwordalong

Big synced lyrics for whatever you're playing on Spotify. Prop your phone up sideways, and sing (badly is fine).

**[Open the app](https://singsongwordalong.pages.dev)**

![Lyrics filling the screen, coloured from the album cover](docs/screenshot.png)

- **Follows Spotify** on any of your devices. The next song's lyrics load by themselves.
- **Fills in each line as it's sung** (word by word, where the timings exist).
- **Takes its colours from the album cover**, in six different styles. Some are louder than others, but you can always read the words.
- **Meaning** puts Genius notes next to the lyrics, for when you've sung a line a hundred times and still have no idea what it's about.
- **Handles music videos** too. They run on different timings, so tap once to line the lyrics up.
- **Keeps your screen on**, and installs to your Home Screen.

## Who can use it

- **Without signing in:** anyone! Choose "Pick a song yourself", search, and tap Start when the music does.
- **With Spotify:** only people I've added, since Spotify caps personal apps at five (sorry). You can always run your own copy though, it's quick.

There's no account to make and no tracking. Your Spotify sign-in stays in your browser.

## Run your own

You need Node 22+, Spotify Premium, and a client ID from the [Spotify dashboard](https://developer.spotify.com/dashboard) with `http://127.0.0.1:5173/callback` as a redirect URI (Spotify doesn't accept `localhost`).

```bash
npm install
cp .env.example .env.local   # paste in your client ID
npm run dev
```

Deploying it, adding a Genius key, and the reasoning behind most decisions are in [docs/GUIDE.md](docs/GUIDE.md). The full feature list is in [FEATURES.md](FEATURES.md).

## Credits

Lyrics come from [LRCLIB](https://lrclib.net), and notes from [Genius](https://genius.com). Built with React, Vite, and Cloudflare Pages.

This is a personal, non-commercial project with no affiliation to Spotify or Genius. If something's off or you have an idea, open an issue :)
