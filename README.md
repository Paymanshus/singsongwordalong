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

## Trying it vs. using it with Spotify

**The [live app](https://singsongwordalong.pages.dev) works for anyone, without Spotify.** Choose "Pick a song yourself", search, and tap Start when the music does.

**To have it follow your Spotify, you'll need your own copy.** Spotify only lets a personal app sign in five people, and the live one is for me and a few friends (sorry). So you'll have to be slightly technical, or have a coding agent that is.

## Run your own

You need Spotify Premium, Node 22+, and a few minutes. Your copy uses your own Spotify app, so there are no keys of mine in here, and yours stay on your side.

**With a coding agent:** paste this into Claude Code, Codex, Cursor, or whatever you use. You'll only have to do the logins.

```text
Install this app for me by following https://raw.githubusercontent.com/Paymanshus/singsongwordalong/main/INSTALL.md
```

**By hand:** create an app in the [Spotify dashboard](https://developer.spotify.com/dashboard) with `http://127.0.0.1:8788/callback` as a redirect URI (Spotify doesn't accept `localhost`), then:

```bash
git clone https://github.com/Paymanshus/singsongwordalong.git
cd singsongwordalong
npm install
cp .env.example .env.local   # paste in your client ID
npm run preview              # http://127.0.0.1:8788
```

That runs it on your computer. To get it on your phone, put your copy on Cloudflare Pages (it's free): the steps are in [INSTALL.md](INSTALL.md). For everything else there's [docs/GUIDE.md](docs/GUIDE.md), and the full feature list is in [FEATURES.md](FEATURES.md).

## Credits

Lyrics come from [LRCLIB](https://lrclib.net), and notes from [Genius](https://genius.com). Built with React, Vite, and Cloudflare Pages.

This is a personal, non-commercial project with no affiliation to Spotify or Genius. If something's off or you have an idea, open an issue :)

The code is under the [MIT license](LICENSE). Lyrics, Genius notes, and album art belong to their owners, and Spotify and Genius have their own terms.
