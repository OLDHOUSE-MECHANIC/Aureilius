import { execFile } from 'node:child_process'
import { promisify } from 'node:util'
import fs from 'node:fs/promises'
import path from 'node:path'
import { fileURLToPath } from 'node:url'

const execFileAsync = promisify(execFile)
const __dirname = path.dirname(fileURLToPath(import.meta.url))
export const ROOT = path.resolve(__dirname, '..')
export const DATA_DIR =
  process.env.AUREILIUS_DATA_DIR || process.env.AURALIS_DATA_DIR || path.join(ROOT, 'data')
export const CACHE_DIR = path.join(DATA_DIR, 'cache')
const LIBRARY_FILE = path.join(DATA_DIR, 'library.json')
export const SEED_FILE = path.join(DATA_DIR, 'seed-library.json')

const INFO_TTL = 45 * 60 * 1000
const CAPTION_TTL = 12 * 60 * 60 * 1000

const infoCache = new Map()
const streamCache = new Map()
const captionCache = new Map()
const inflight = new Map()

export const defaultLibrary = () => ({
  version: 1,
  books: [],
  queue: [],
  listeningLog: {},
  settings: {
    playbackRate: 1,
    volume: 0.85,
    recapSeconds: 60,
    autoplayNext: true,
    sleepMinutes: 30,
    transcriptFont: 16,
    followTranscript: true,
    engine: 'stream',
    audioFormat: 'auto',
    showTranscript: true,
  },
})

export async function ensureDirs() {
  await fs.mkdir(CACHE_DIR, { recursive: true })
}

export async function readLibrary() {
  try {
    const raw = await fs.readFile(LIBRARY_FILE, 'utf8')
    const parsed = JSON.parse(raw)
    const base = defaultLibrary()
    return {
      ...base,
      ...parsed,
      settings: { ...base.settings, ...(parsed.settings || {}) },
      books: Array.isArray(parsed.books) ? parsed.books : [],
      queue: Array.isArray(parsed.queue) ? parsed.queue : [],
      listeningLog: parsed.listeningLog && typeof parsed.listeningLog === 'object' ? parsed.listeningLog : {},
    }
  } catch {
    return defaultLibrary()
  }
}

function normalizeLibrary(parsed) {
  const base = defaultLibrary()
  return {
    ...base,
    ...parsed,
    settings: { ...base.settings, ...(parsed.settings || {}) },
    books: Array.isArray(parsed.books) ? parsed.books : [],
    queue: Array.isArray(parsed.queue) ? parsed.queue : [],
    listeningLog: parsed.listeningLog && typeof parsed.listeningLog === 'object' ? parsed.listeningLog : {},
  }
}

// Old hosted installs kept one JSON shelf. Read the committed seed first, then
// the runtime file, so a deploy can never silently erase what was saved live.
export async function readLegacyLibrary() {
  const sources = [SEED_FILE, LIBRARY_FILE]
  const merged = defaultLibrary()
  for (const file of sources) {
    try {
      const parsed = normalizeLibrary(JSON.parse(await fs.readFile(file, 'utf8')))
      merged.books = [
        ...merged.books,
        ...parsed.books.filter((book) => book?.id && !merged.books.some((saved) => saved.id === book.id)),
      ]
      merged.queue = [...new Set([...merged.queue, ...parsed.queue])]
      merged.listeningLog = { ...merged.listeningLog, ...parsed.listeningLog }
      merged.settings = { ...merged.settings, ...parsed.settings }
      if (parsed.displayName) merged.displayName = parsed.displayName
    } catch {}
  }
  return merged
}

export async function deleteBookFromJson(bookId) {
  const current = await readLegacyLibrary()
  await writeLibrary({
    ...current,
    books: current.books.filter((book) => book.id !== bookId),
    queue: current.queue.filter((id) => id !== bookId),
  })
}

let writeChain = Promise.resolve()
export function writeLibrary(data) {
  writeChain = writeChain.then(async () => {
    await ensureDirs()
    const tmp = `${LIBRARY_FILE}.${process.pid}.tmp`
    await fs.writeFile(tmp, JSON.stringify(data, null, 2), 'utf8')
    await fs.rename(tmp, LIBRARY_FILE)
  }).catch((err) => console.error('[library] write failed:', err.message))
  return writeChain
}

async function singleflight(key, fn) {
  if (inflight.has(key)) return inflight.get(key)
  const promise = fn().finally(() => inflight.delete(key))
  inflight.set(key, promise)
  return promise
}

export function extractVideoId(input) {
  if (!input || typeof input !== 'string') return null
  const value = input.trim()
  if (/^[a-zA-Z0-9_-]{11}$/.test(value)) return value
  let url
  try {
    url = new URL(value.startsWith('http') ? value : `https://${value}`)
  } catch {
    return null
  }
  const host = url.hostname.replace(/^www\./, '')
  if (host === 'youtu.be') {
    const id = url.pathname.split('/').filter(Boolean)[0]
    return /^[a-zA-Z0-9_-]{11}$/.test(id) ? id : null
  }
  if (['youtube.com', 'm.youtube.com', 'music.youtube.com', 'youtube-nocookie.com'].includes(host)) {
    const params = url.searchParams
    const candidates = [params.get('v'), ...url.pathname.split('/').filter(Boolean)]
    for (const candidate of candidates) {
      if (candidate && /^[a-zA-Z0-9_-]{11}$/.test(candidate)) return candidate
    }
  }
  return null
}

async function runYtDlp(args, timeout = 90000) {
  const binary = process.env.YT_DLP || 'yt-dlp'
  const { stdout } = await execFileAsync(binary, ['--no-update', ...args], {
    maxBuffer: 32 * 1024 * 1024,
    timeout,
    env: { ...process.env },
  })
  return stdout
}

export async function getInfo(videoId, { force = false } = {}) {
  const cached = infoCache.get(videoId)
  if (!force && cached && Date.now() - cached.at < INFO_TTL) return cached.data
  return singleflight(`info:${videoId}`, async () => {
    const fresh = infoCache.get(videoId)
    if (!force && fresh && Date.now() - fresh.at < INFO_TTL) return fresh.data
    const out = await runYtDlp([
      '--dump-single-json',
      '--skip-download',
      '--no-playlist',
      '--no-warnings',
      `https://www.youtube.com/watch?v=${videoId}`,
    ])
    const data = JSON.parse(out.slice(out.indexOf('{')))
    infoCache.set(videoId, { at: Date.now(), data })
    for (const key of streamCache.keys()) if (key.startsWith(`${videoId}:`)) streamCache.delete(key)
    return data
  })
}

export function summarizeInfo(info) {
  const duration = Number(info.duration) || 0
  const thumbnails = Array.isArray(info.thumbnails) ? info.thumbnails : []
  const bestThumb = thumbnails.find((t) => /maxresdefault/.test(t.url || '')) || thumbnails[thumbnails.length - 1]
  return {
    videoId: info.id,
    title: info.title || 'Untitled narration',
    channel: info.channel || info.uploader || info.artist || 'Unknown narrator',
    duration,
    thumbnail: bestThumb?.url || `https://i.ytimg.com/${info.id}/hqdefault.jpg`,
    description: (info.description || '').slice(0, 600),
    uploadDate: info.upload_date || null,
    availability: info.availability || null,
  }
}

function pickAudioFormat(info, codec = 'm4a') {
  const formats = (info.formats || []).filter(
    (f) => f.url && f.acodec && f.acodec !== 'none' && (f.protocol === 'https' || f.protocol === 'http'),
  )
  if (!formats.length) return null
  const score = (f) => {
    let s = Number(f.abr) || Number(f.tbr) || 0
    const isM4a = f.ext === 'm4a' || /mp4a/i.test(f.acodec || '')
    const isOpus = /opus/i.test(f.acodec || '') && f.ext === 'webm'
    if (codec === 'opus') {
      if (isOpus) s += 5000
      else if (isM4a) s += 1000
    } else if (isM4a) s += 5000
    else if (isOpus) s += 1000
    if (f.format_note?.includes('storyboard')) s -= 100000
    return s
  }
  formats.sort((a, b) => score(b) - score(a))
  return formats[0]
}

export async function getStream(videoId, { force = false, codec = 'm4a' } = {}) {
  const key = `${videoId}:${codec}`
  const cached = streamCache.get(key)
  if (!force && cached && Date.now() - cached.at < INFO_TTL) return cached.data
  return singleflight(`stream:${key}`, async () => {
    const fresh = streamCache.get(key)
    if (!force && fresh && Date.now() - fresh.at < INFO_TTL) return fresh.data
    const info = await getInfo(videoId, { force })
    const format = pickAudioFormat(info, codec)
    if (!format) throw Object.assign(new Error('No audio-only stream is available for this video.'), { status: 422 })
    const data = {
      url: format.url,
      headers: format.http_headers || {},
      contentType: format.mimeType?.split(';')[0] || (format.ext === 'm4a' ? 'audio/mp4' : 'audio/webm'),
      bitrate: format.abr || null,
      format: format.format_id,
      codec,
    }
    streamCache.set(key, { at: Date.now(), data })
    return data
  })
}

function parseVttTime(value) {
  const parts = value.trim().split(':')
  const seconds = Number(parts.pop().replace(',', '.'))
  if (parts.length === 2) return Number(parts[0]) * 3600 + Number(parts[1]) * 60 + seconds
  if (parts.length === 1) return seconds
  return 0
}

function decodeEntities(text) {
  return text
    .replace(/&amp;/g, '&')
    .replace(/&lt;/g, '<')
    .replace(/&gt;/g, '>')
    .replace(/&quot;/g, '"')
    .replace(/&#39;/g, "'")
    .replace(/&nbsp;/g, ' ')
}

function tokenize(text) {
  return text.split(/\s+/).filter(Boolean)
}

function parseVtt(raw) {
  const normalized = raw.replace(/\r\n/g, '\n').replace(/\uFEFF/g, '')
  const blocks = normalized.split(/\n{2,}/)
  const cues = []
  for (const block of blocks) {
    const lines = block.split('\n').filter((line) => line.trim())
    const timeIndex = lines.findIndex((line) => line.includes('-->'))
    if (timeIndex < 0) continue
    const match = lines[timeIndex].match(/([\d:.]+)\s*-->\s*([\d:.]+)/)
    if (!match) continue
    const start = parseVttTime(match[1])
    const end = parseVttTime(match[2])
    if (!Number.isFinite(start) || !Number.isFinite(end) || end <= start) continue
    const text = decodeEntities(lines.slice(timeIndex + 1).join(' ').replace(/<[^>]*>/g, '')).replace(/\s+/g, ' ').trim()
    if (text) cues.push({ start, end, text })
  }
  return cues.sort((a, b) => a.start - b.start)
}

// YouTube auto-captions repeat earlier words in every cue ("rolling captions").
// Keep only the genuinely new words so the transcript reads like normal text.
function dedupeRolling(cues) {
  let recent = []
  return cues.map((cue) => {
    const words = tokenize(cue.text)
    let overlap = 0
    const max = Math.min(words.length, recent.length, 24)
    for (let k = max; k > 0; k -= 1) {
      if (recent.slice(-k).join(' ') === words.slice(0, k).join(' ')) {
        overlap = k
        break
      }
    }
    const added = words.slice(overlap)
    recent = [...recent, ...added].slice(-60)
    return { ...cue, text: added.length ? added.join(' ') : words.slice(-3).join(' ') }
  })
}

function langFromFilename(filename, videoId) {
  const base = path.basename(filename, '.vtt')
  const parts = base.split('.')
  if (parts[0] !== videoId) return null
  const langParts = parts.slice(1).filter((part) => part !== 'NA')
  if (!langParts.length) return null
  return langParts.join('.')
}

function chooseLanguage(files, videoId, requested) {
  const langs = files
    .map((file) => langFromFilename(file, videoId))
    .filter(Boolean)
    .filter((code, index, all) => all.indexOf(code) === index)
  if (!langs.length) return null
  const pref = (requested || 'en').toLowerCase()
  const score = (code) => {
    const base = code.split(/[-.]/)[0].toLowerCase()
    let s = 0
    if (code.toLowerCase() === pref) s += 100
    if (base === pref) s += 60
    if (code.toLowerCase().startsWith(pref)) s += 30
    if (!/-orig|auto/.test(code)) s += 20
    if (code.split(/[-.]/).length === 1) s += 5
    return s
  }
  langs.sort((a, b) => score(b) - score(a) || a.length - b.length)
  return langs[0]
}

export async function getCaptions(videoId, requestedLang = 'en', { force = false } = {}) {
  const key = `${videoId}:${requestedLang || 'en'}`
  const cached = captionCache.get(key)
  if (!force && cached && Date.now() - cached.at < CAPTION_TTL) return cached.data
  return singleflight(`captions:${key}`, async () => {
    const fresh = captionCache.get(key)
    if (!force && fresh && Date.now() - fresh.at < CAPTION_TTL) return fresh.data

    const safeLang = String(requestedLang || 'en').replace(/[^a-zA-Z0-9._-]/g, '_')
    const cacheFile = path.join(CACHE_DIR, `${videoId}-${safeLang}-captions.json`)
    if (!force) {
      try {
        const data = JSON.parse(await fs.readFile(cacheFile, 'utf8'))
        captionCache.set(key, { at: Date.now(), data })
        return data
      } catch {}
    }

    const workDir = path.join(CACHE_DIR, `subs-${videoId}-${Date.now()}`)
    await fs.mkdir(workDir, { recursive: true })
    const outTemplate = path.join(workDir, '%(id)s.%(ext)s')
    const baseArgs = [
      '--skip-download',
      '--write-subs',
      '--write-auto-subs',
      '--sub-format', 'vtt',
      '--no-warnings',
      '-o', outTemplate,
      `https://www.youtube.com/watch?v=${videoId}`,
    ]
    try {
      try {
        await runYtDlp([...baseArgs, '--sub-langs', `${requestedLang || 'en'}.*,${requestedLang || 'en'}`], 60000)
      } catch {}
      let files = (await fs.readdir(workDir)).filter((file) => file.endsWith('.vtt')).map((file) => path.join(workDir, file))
      if (!files.length) {
        try {
          await runYtDlp([...baseArgs, '--sub-langs', 'all'], 90000)
        } catch {}
        files = (await fs.readdir(workDir)).filter((file) => file.endsWith('.vtt')).map((file) => path.join(workDir, file))
      }
      if (!files.length) throw Object.assign(new Error('No subtitles were found for this narration.'), { status: 404 })

      const languages = {}
      for (const file of files) {
        const code = langFromFilename(file, videoId)
        if (!code) continue
        const cues = dedupeRolling(parseVtt(await fs.readFile(file, 'utf8')))
        if (!cues.length) continue
        const existing = languages[code]
        if (!existing || cues.length > existing.cues.length) {
          languages[code] = {
            code,
            source: /-orig|auto/.test(code) ? 'auto' : 'manual',
            cues,
          }
        }
      }
      const selectedCode = chooseLanguage(files, videoId, requestedLang)
      const selected = selectedCode && languages[selectedCode] ? selectedCode : Object.keys(languages)[0]
      if (!selected) throw Object.assign(new Error('Subtitle files could not be parsed.'), { status: 422 })
      const data = {
        videoId,
        lang: selected,
        langs: Object.values(languages).map(({ code, source, cues }) => ({ code, source, count: cues.length })),
        cues: languages[selected].cues,
        source: languages[selected].source,
      }
      await fs.writeFile(cacheFile, JSON.stringify(data), 'utf8').catch(() => {})
      captionCache.set(key, { at: Date.now(), data })
      return data
    } finally {
      await fs.rm(workDir, { recursive: true, force: true }).catch(() => {})
    }
  })
}
