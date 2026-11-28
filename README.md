# Aureilius

A quiet, focused home for YouTube audiobook narrations. Paste a link, name it, choose a cover, and Aureilius keeps your place — with synced on-screen text, notes, chapters and a real audio-only player.

## Run it

Requirements: Node 18+ and `yt-dlp` on your PATH (used only by the small API server to resolve audio streams and subtitles).

```bash
npm install
npm run dev
```

Open <http://localhost:5173>. For a single-server production build:

```bash
npm run build
npm start
```

Open <http://localhost:8787>. Set `PORT` to change the API port and `YT_DLP` to point at a specific yt-dlp binary. Library data is written to `data/library.json`; subtitle/stream metadata is cached in `data/cache/`. Override the data location with `AUREILIUS_DATA_DIR`.

## Deploy to Render

A [`render.yaml`](./render.yaml) blueprint is included. It builds the front end, downloads a current `yt-dlp` binary into `bin/`, serves everything from one Node web service, and provisions a Render Postgres database for shared shelves. Create a new **Blueprint** from your repo on Render, or copy the build/start commands into a manual Node service and add Postgres:

- **Build:** `npm install && npm run build && mkdir -p bin && curl -fsSL https://github.com/yt-dlp/yt-dlp/releases/latest/download/yt-dlp -o bin/yt-dlp && chmod +x bin/yt-dlp`
- **Start:** `npm start`
- **Environment:** `NODE_ENV=production`, `YT_DLP=./bin/yt-dlp`, `DATABASE_URL=<Render Postgres connection string>`
- **Health check:** `/api/health`

Render sets `PORT` for you. `DATABASE_URL` is what makes shelves survive deploys and sync across devices; without it the app falls back to a single local `data/library.json`. On Render's free web plan the container filesystem is ephemeral, so do not rely on `data/library.json` there. Free Postgres instances may also expire; use a paid Postgres plan for a shelf you want to keep indefinitely. Settings → Export remains a good manual backup.

Migrating the old hosted shelf: the previous Render API response was saved as `data/seed-library.json`. On first Postgres start it is copied into a legacy shelf; the first browser to open the updated app claims those books into its own shelf. Existing browser copies of `aureilius.library.v1` are merged once into the same shelf. Nothing is replaced wholesale — books are merged per id, notes/chapters/collections are unioned, deletes are tombstoned, and an older device cannot erase books saved by a newer one.

## Sharing and discovery

Every browser has a shelf code stored locally and sent as `X-Aureilius-Token`. Use **Settings → Shelf code** on a second device to join the same shelf. You can also give your shelf a name there.

Books start private. Switch on **Share in Discover** in the add/edit form (or a book's card menu) to make a book visible to other listeners. **Discover** lists public books from other shelves; **Add to my shelf** makes a fresh private copy with its own progress, notes and chapters. Sharing never moves a book out of your shelf, and copying never overwrites a book you already have.

If subtitles or audio ever stop working on Render, update the downloaded `yt-dlp` binary — YouTube changes its delivery format from time to time.

## What it does

- **Audio, not video.** The Node proxy extracts only the audio track from YouTube and streams it with byte-range support, so seeking works. The video is never shown. A hidden YouTube player is available as an automatic fallback if direct audio is blocked.
- **Smart resume.** Every book remembers where you stopped. Returning starts one minute earlier (configurable, including "start exactly where I left off") with a visible recap banner and a **Skip recap** button.
- **Synced transcript.** Timed captions are fetched, cleaned of YouTube's rolling auto-caption repeats, and displayed as lines that follow along with narration. Click any line to jump there, search within it, switch languages, or change the text size.
- **Notes and chapters.** Save a thought at the exact current second, mark chapter points, and use the sleep timer's "End of chapter" option to stop at the next marker.
- **Real playback controls.** Play/pause, ±10s, previous/next, speed 0.5–3×, volume/mute, repeat, queue, sleep timer, scrubbed progress with buffered indicator, media keys and lockscreen controls.
- **A shelf, not a list.** Collections, tags, search, filters (all / in progress / finished / not started), sorting, grid/list layouts, continue-listening strip, ratings-friendly data model and JSON import/export.
- **Private shelves, shared discoveries.** Each device joins a shelf with a code. Books stay yours until you share them in Discover; anyone can copy a shared book into their own shelf without disturbing their existing library.
- **Two designed layouts.** A spacious desktop shell with sidebar and a docked transcript panel; a compact mobile shell with bottom navigation, mini-player and a full-screen now-playing view.
- **Minimal palette.** Near-black backgrounds, muted greys and warm off-white. No bright accents, no clutter.

## Keyboard shortcuts

| Keys | Action |
| --- | --- |
| Space / K | Play or pause |
| ← / J, → / L | Back / forward 10 seconds |
| Shift + ← / → | Back / forward 30 seconds |
| M | Mute |
| [ / ] | Slower / faster |
| T | Transcript panel |
| N | Note at current moment |
| S | Sleep timer |
| F | Now playing |
| ? | Shortcut list |

## Notes on sources

Availability of audio streams and captions depends on YouTube and the current state of `yt-dlp`. If a video has no captions, the transcript panel says so plainly; the rest of the shelf still works. Keep `yt-dlp` updated if YouTube changes its delivery format.
