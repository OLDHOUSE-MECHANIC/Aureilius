import express from 'express'
import path from 'node:path'
import fs from 'node:fs'
import { Readable } from 'node:stream'
import {
  ROOT,
  ensureDirs,
  extractVideoId,
  getInfo,
  getStream,
  getCaptions,
  summarizeInfo,
} from './lib.js'
import {
  initStore,
  getLibraryForToken,
  saveLibraryForToken,
  claimLegacyBooks,
  setShelfDisplayName,
  setBookVisibility,
  deleteBookForToken,
  discoverBooks,
  copyBookToShelf,
} from './store.js'

const app = express()
const PORT = Number(process.env.PORT) || 8787

app.disable('x-powered-by')
app.use(express.json({ limit: '30mb' }))

const VIDEO_ID_RE = /^[a-zA-Z0-9_-]{11}$/
const badRequest = (res, message) => res.status(400).json({ error: message })
const shelfToken = (req) =>
  req.get('X-Aureilius-Token') || req.query?.token || req.body?.token || ''
const handleStoreError = (res, err) => {
  const status = err?.status || 500
  if (status >= 500) console.error('[store]', err.message)
  res.status(status).json({ error: err?.message || 'Could not save your shelf.' })
}

app.get('/api/health', (_req, res) => {
  res.json({ ok: true, service: 'aureilius', time: Date.now() })
})

const quickCache = new Map()

app.get('/api/resolve', async (req, res) => {
  try {
    const videoId = extractVideoId(String(req.query.url || ''))
    if (!videoId) return badRequest(res, 'That does not look like a YouTube link.')
    if (req.query.quick === '1') {
      const cached = quickCache.get(videoId)
      if (cached && Date.now() - cached.at < 24 * 60 * 60 * 1000) return res.json(cached.data)
      const response = await fetch(
        `https://www.youtube.com/oembed?url=${encodeURIComponent(`https://www.youtube.com/watch?v=${videoId}`)}&format=json`,
        { signal: AbortSignal.timeout(12000) },
      )
      if (!response.ok) throw new Error(`oEmbed responded ${response.status}`)
      const data = await response.json()
      const result = {
        videoId,
        title: data.title || 'Untitled narration',
        channel: data.author_name || 'Unknown narrator',
        duration: 0,
        thumbnail: `https://i.ytimg.com/vi/${videoId}/hqdefault.jpg`,
        description: '',
        quick: true,
      }
      quickCache.set(videoId, { at: Date.now(), data: result })
      return res.json(result)
    }
    const info = await getInfo(videoId)
    res.json(summarizeInfo(info))
  } catch (err) {
    console.error('[resolve]', err.message)
    res.status(502).json({ error: 'Could not read that video. Check the link and try again.' })
  }
})

app.get('/api/captions', async (req, res) => {
  try {
    const videoId = String(req.query.videoId || '')
    if (!VIDEO_ID_RE.test(videoId)) return badRequest(res, 'Invalid video id.')
    const data = await getCaptions(videoId, String(req.query.lang || 'en'))
    res.json(data)
  } catch (err) {
    console.error('[captions]', err.message)
    res.status(err.status || 502).json({ error: err.message || 'Could not load subtitles.' })
  }
})

app.get('/api/stream/:videoId', async (req, res) => {
  const videoId = req.params.videoId
  if (!VIDEO_ID_RE.test(videoId)) return badRequest(res, 'Invalid video id.')

  const codec = req.query.codec === 'opus' ? 'opus' : 'm4a'
  const proxy = async (force) => {
    const stream = await getStream(videoId, { force, codec })
    const controller = new AbortController()
    res.on('close', () => { if (!res.writableFinished) controller.abort() })
    const headers = { ...stream.headers, 'User-Agent': stream.headers['User-Agent'] || 'Mozilla/5.0' }
    delete headers['Content-Length']
    delete headers['content-length']
    delete headers['Content-Encoding']
    if (req.headers.range) headers.Range = req.headers.range
    const upstream = await fetch(stream.url, {
      headers,
      signal: controller.signal,
      redirect: 'follow',
    })
    if (!upstream.ok && upstream.status !== 206) {
      if (upstream.status === 403 || upstream.status === 410 || upstream.status === 429) {
        upstream.body?.cancel().catch(() => {})
        if (!force) return proxy(true)
      }
      const detail = await upstream.text().catch(() => '')
      throw Object.assign(new Error(`Audio source responded ${upstream.status}: ${detail.slice(0, 120)}`), { status: 502 })
    }
    res.status(upstream.status)
    res.setHeader('Content-Type', stream.contentType)
    res.setHeader('Accept-Ranges', 'bytes')
    res.setHeader('Cache-Control', 'private, max-age=300')
    const len = upstream.headers.get('content-length')
    if (len) res.setHeader('Content-Length', len)
    const range = upstream.headers.get('content-range')
    if (range) res.setHeader('Content-Range', range)
    for (const name of ['etag', 'last-modified']) {
      const value = upstream.headers.get(name)
      if (value) res.setHeader(name, value)
    }
    if (!upstream.body) return res.end()
    const body = Readable.fromWeb(upstream.body)
    body.on('error', (error) => {
      if (error?.name !== 'AbortError') console.error('[stream] upstream body error:', error?.message || error)
      if (!res.destroyed) res.destroy()
    })
    body.pipe(res)
  }

  try {
    await proxy(false)
  } catch (err) {
    if (err?.name !== 'AbortError') {
      console.error('[stream]', err.message, err.cause?.message || '', err.cause?.code || '')
    }
    if (!res.headersSent && err?.name !== 'AbortError') {
      res.status(err.status || 502).json({ error: err.message || 'Could not start audio.' })
    }
    else res.end()
  }
})

app.get('/api/library', async (req, res) => {
  try {
    res.json(await getLibraryForToken(shelfToken(req)))
  } catch (err) {
    handleStoreError(res, err)
  }
})

app.put('/api/library', async (req, res) => {
  try {
    if (!req.body || !Array.isArray(req.body.books)) return badRequest(res, 'Invalid library payload.')
    res.json(await saveLibraryForToken(shelfToken(req), req.body))
  } catch (err) {
    handleStoreError(res, err)
  }
})

app.post('/api/shelf/claim', async (req, res) => {
  try {
    res.json(await claimLegacyBooks(shelfToken(req), req.body?.displayName || ''))
  } catch (err) {
    handleStoreError(res, err)
  }
})

app.patch('/api/shelf', async (req, res) => {
  try {
    res.json(await setShelfDisplayName(shelfToken(req), req.body?.displayName))
  } catch (err) {
    handleStoreError(res, err)
  }
})

app.post('/api/books/:id/visibility', async (req, res) => {
  try {
    res.json(await setBookVisibility(shelfToken(req), req.params.id, Boolean(req.body?.isPublic)))
  } catch (err) {
    handleStoreError(res, err)
  }
})

app.delete('/api/books/:id', async (req, res) => {
  try {
    res.json(await deleteBookForToken(shelfToken(req), req.params.id))
  } catch (err) {
    handleStoreError(res, err)
  }
})

app.get('/api/discover', async (req, res) => {
  try {
    const books = await discoverBooks(shelfToken(req), String(req.query.query || ''), Number(req.query.limit) || 80)
    res.json({ books })
  } catch (err) {
    handleStoreError(res, err)
  }
})

app.post('/api/discover/copy', async (req, res) => {
  try {
    res.json(await copyBookToShelf(shelfToken(req), req.body?.bookId, req.body?.sourceToken || ''))
  } catch (err) {
    handleStoreError(res, err)
  }
})

const dist = path.join(ROOT, 'dist')
if (fs.existsSync(dist)) {
  app.use(express.static(dist))
  app.get(/^(?!\/api\/).*/, (_req, res) => res.sendFile(path.join(dist, 'index.html')))
}

await ensureDirs()
try {
  await initStore()
} catch (error) {
  console.error('[startup] shared storage unavailable:', error.message)
}
app.listen(PORT, '0.0.0.0', () => {
  console.log(`Aureilius API listening on http://localhost:${PORT}`)
})
