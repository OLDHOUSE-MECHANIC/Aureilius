# Aureilius

**A quiet home for the audiobooks you find on YouTube.**

YouTube is full of beautifully narrated books, but it's a terrible place to *listen* to them. Ads, autoplay, recommendations, a video you don't need, and a progress bar that forgets where you were. Aureilius strips all of that away. Paste a link, give it a name and a cover, and it becomes a book on your shelf: audio only, with the text on screen and your place always saved.

#### Access right now at: https://aureilius.onrender.com 

---

## Why you'll like it

**Just the audio.** Aureilius plays only the audio track. There's no video, no recommendations and no rabbit holes. Seeking and scrubbing work like they do in any real audiobook app.

**It remembers where you stopped.** Come back and you'll start a minute before you left off, with a small recap banner and a one-tap *Skip recap*. Prefer to resume exactly where you left? Change it in Settings.

**Read along.** Captions are pulled in and cleaned up, so you get tidy lines that follow the narrator instead of YouTube's stuttering auto-captions. Tap any line to jump there. You can search the text, switch languages and change the text size.

**Notes and chapters at the exact second.** Capture a thought the moment you have it, or drop a chapter marker where a new section begins. Then set the sleep timer to *End of chapter* and fall asleep without losing the plot.

**Controls that feel right.**
Play and pause, ±10 seconds, previous and next, speed from 0.5× to 3×, volume, repeat, a queue, and a sleep timer. Media keys and lock-screen controls work too.

**A shelf that's actually yours.** Organize books into collections, add tags, search, filter (all, in progress, finished, not started), sort, and switch between grid and list. A *Continue listening* strip puts your current book one tap away.

**Listening stats.** See your week in minutes, how much of your shelf you've finished, and which collections you spend the most time in.

**Share only what you choose.** Books are private by default. Flip on *Share in Discover* for any book and other listeners can find it and add their own copy, with their own progress, notes and chapters. Your original is never touched, and copying never overwrites anything on someone else's shelf.

**Designed to disappear.** Near-black backgrounds, muted greys, warm off-white type. There's a roomy desktop layout with a sidebar and a docked text panel, and a compact mobile layout with bottom navigation, a mini-player and a full-screen Now Playing view.

---

## Getting started

1. **Add a book.** Click **+**, paste a YouTube link, and name it. Pick a cover and a collection if you like.
2. **Press play.** The audio starts and the text follows along.
3. **Come back any time.** Your place, notes and chapters are waiting.

### Use it on more than one device

Your shelf is tied to a **shelf code**. To open the same shelf on your phone, go to **Settings → Shelf code** on the first device and enter that code on the second. You can also give your shelf a name there.

### Your data is yours

**Settings → Export** saves your whole library as a JSON file, and **Import** brings it back. It's worth exporting now and then as a backup.

---

## Keyboard shortcuts

| Key | Does |
| --- | --- |
| `Space` / `K` | Play / pause |
| `←` / `J`, `→` / `L` | Back / forward 10 seconds |
| `Shift` + `←` / `→` | Back / forward 30 seconds |
| `M` | Mute |
| `[` / `]` | Slower / faster |
| `T` | Show or hide the text panel |
| `N` | Add a note at this moment |
| `S` | Sleep timer |
| `F` | Full-screen Now Playing |
| `?` | Show all shortcuts |

---

## Good to know

- **It depends on YouTube.** Audio and captions come from the video itself. If a video has no captions, the text panel says so and everything else still works.
- **Your shelf is only as permanent as where it's hosted.** On a hosted copy without a database, data can disappear when the server restarts. Export a backup if a shelf matters to you.
- **Audio is streamed, not downloaded or stored.** Aureilius keeps your shelf data, not the recordings.
- **Please respect creators.** Aureilius is meant for personal listening to narrations you have the right to enjoy. Support the narrators and channels you love.

---

## Run your own copy

Aureilius is self-hosted. You'll need **Node 18+** and **[yt-dlp](https://github.com/yt-dlp/yt-dlp)** installed.

```bash
npm install
npm run dev        # development: open http://localhost:5173
```

```bash
npm run build
npm start          # production: open http://localhost:8787
```

| Setting | Purpose |
| --- | --- |
| `PORT` | Port to serve on (default `8787`) |
| `YT_DLP` | Path to a specific yt-dlp binary |
| `AUREILIUS_DATA_DIR` | Where your library and cache are stored |
| `DATABASE_URL` | Postgres connection string. Enables shelves that survive redeploys and sync across devices, and powers Discover |

Without `DATABASE_URL`, Aureilius keeps a single local library file, which is fine for personal use on your own machine.

## THE END !!
