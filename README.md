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

A [`render.yaml`](./render.yaml) blueprint is included. It builds the front end, downloads a current `yt-dlp` binary into `bin/`, and serves everything from one Node web service. Create a new **Blueprint** from your repo on Render, or copy the build/start commands into a manual Node service:

- **Build:** `npm install && npm run build && mkdir -p bin && curl -fsSL https://github.com/yt-dlp/yt-dlp/releases/latest/download/yt-dlp -o bin/yt-dlp && chmod +x bin/yt-dlp`
- **Start:** `npm start`
- **Environment:** `NODE_ENV=production`, `YT_DLP=./bin/yt-dlp`
- **Health check:** `/api/health`

Render sets `PORT` for you. On the free plan the filesystem is ephemeral, so `data/library.json` may reset after a restart or deploy. For durable saves, add a Render Disk (mount it at `/data`) and set `AUREILIUS_DATA_DIR=/data`, or use Settings → Export/Import to back up the shelf as JSON. If subtitles or audio ever stop working on Render, update the downloaded `yt-dlp` binary — YouTube changes its delivery format from time to time.

## What it does

- **Audio, not video.** The Node proxy extracts only the audio track from YouTube and streams it with byte-range support, so seeking works. The video is never shown. A hidden YouTube player is available as an automatic fallback if direct audio is blocked.
- **Smart resume.** Every book remembers where you stopped. Returning starts one minute earlier (configurable, including "start exactly where I left off") with a visible recap banner and a **Skip recap** button.
- **Synced transcript.** Timed captions are fetched, cleaned of YouTube's rolling auto-caption repeats, and displayed as lines that follow along with narration. Click any line to jump there, search within it, switch languages, or change the text size.
- **Notes and chapters.** Save a thought at the exact current second, mark chapter points, and use the sleep timer's "End of chapter" option to stop at the next marker.
- **Real playback controls.** Play/pause, ±10s, previous/next, speed 0.5–3×, volume/mute, repeat, queue, sleep timer, scrubbed progress with buffered indicator, media keys and lockscreen controls.
- **A shelf, not a list.** Collections, tags, search, filters (all / in progress / finished / not started), sorting, grid/list layouts, continue-listening strip, ratings-friendly data model and JSON import/export.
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
