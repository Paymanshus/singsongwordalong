# Install singsongwordalong

Instructions for a coding agent setting this app up for someone. They work for a human too.

## Rules

- The user does every login, terms screen, and consent screen themselves.
- The app needs a Spotify **client ID**, which is public. Never ask for the client **secret**.
- Never ask for the Genius token in chat. The user types it into a file or prompt themselves.
- Never commit `.env.local` or `.dev.vars`. Both are already in `.gitignore`.

## 1. Ask the user

1. **Where will you use it?** "This computer" needs steps 2 to 5. "My phone" also needs step 6, because Spotify only accepts HTTPS addresses away from your own machine.
2. **Do you have Spotify Premium?** Spotify requires it to create an app. Without it, skip step 3: searching for a song by hand still works.
3. **Do you want Meaning (Genius notes beside the lyrics)?** It's optional and needs a free Genius token.

Tell them this too: Spotify's [developer policy](https://developer.spotify.com/policy) says not to combine its content with lyrics, so Spotify could disable their app. It's for personal, non-commercial use.

## 2. Get the code

Needs Git and Node 22 or later (`node --version`).

```bash
git clone https://github.com/Paymanshus/singsongwordalong.git
cd singsongwordalong
npm install
cp .env.example .env.local
```

## 3. Create a Spotify app (user)

Ask the user to:

1. Open the [Spotify dashboard](https://developer.spotify.com/dashboard) and choose **Create app**. Any name and description will do.
2. Add this redirect URI exactly (`localhost` is rejected): `http://127.0.0.1:8788/callback`
3. Tick **Web API**, save, and send you the **Client ID**.

Then set it in `.env.local`, and leave `VITE_REDIRECT_URI` empty:

```
VITE_SPOTIFY_CLIENT_ID=their-client-id
```

## 4. Add Genius notes (optional)

Run `cp .dev.vars.example .dev.vars`. Ask the user to create a client at [genius.com/api-clients](https://genius.com/api-clients), choose **Generate Access Token**, and paste it after `GENIUS_ACCESS_TOKEN=` in `.dev.vars`.

## 5. Run and check

```bash
npm run preview
```

This keeps running, so start it in the background. Then check:

- `curl -s -o /dev/null -w '%{http_code}' http://127.0.0.1:8788/` prints `200`.
- The user opens `http://127.0.0.1:8788`, connects Spotify, plays a song, and sees lyrics.

Run the command again after changing `.env.local`, since its values are built in.

## 6. Put it on a phone (optional)

This uses a free Cloudflare account. Pick a project name and use it in place of `NAME`.

```bash
npx wrangler login                                          # user approves in the browser
npx wrangler pages project create NAME --production-branch main
npm run build
npx wrangler pages deploy dist --project-name NAME --branch main
```

1. Run these from the project root, or Meaning won't be included.
2. Find the site's address with `npx wrangler pages project list`. It can differ from `NAME.pages.dev` if that was taken.
3. Ask the user to add `https://THE-ADDRESS/callback` as a second redirect URI in their Spotify app.
4. For Meaning, ask the user to run `npx wrangler pages secret put GENIUS_ACCESS_TOKEN --project-name NAME` in their own terminal, then deploy again.
5. On an iPhone: open the address in Safari, tap **Share**, then **Add to Home Screen**. Open it from the icon, connect Spotify there, and tap the screen once so it stays awake.

## If something fails

| Problem | Fix |
| --- | --- |
| "INVALID_CLIENT" or a redirect URI error | The URI in the dashboard must match the address bar exactly, plus `/callback`. Use `127.0.0.1`. |
| "Spotify isn't set up on this site yet" | The client ID is missing from `.env.local`, or the app wasn't rebuilt after adding it. |
| Someone else can't connect | Add them under **User Management** in the Spotify dashboard (five people at most). |
| Port 8788 is busy | Stop whatever is using it. The port has to match the redirect URI. |

More detail is in [docs/GUIDE.md](docs/GUIDE.md).
