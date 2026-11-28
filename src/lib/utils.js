export const clamp = (value, min, max) => Math.min(max, Math.max(min, value))

export function formatTime(seconds, { compact = false } = {}) {
  const total = Math.max(0, Math.floor(Number(seconds) || 0))
  const hours = Math.floor(total / 3600)
  const minutes = Math.floor((total % 3600) / 60)
  const secs = total % 60
  if (hours > 0) return `${hours}:${String(minutes).padStart(2, '0')}:${String(secs).padStart(2, '0')}`
  if (compact && minutes === 0) return `${secs}s`
  return `${minutes}:${String(secs).padStart(2, '0')}`
}

export function formatDuration(seconds) {
  const total = Math.max(0, Math.round(Number(seconds) || 0))
  const hours = Math.floor(total / 3600)
  const minutes = Math.round((total % 3600) / 60)
  if (hours && minutes) return `${hours}h ${minutes}m`
  if (hours) return `${hours}h`
  return `${minutes}m`
}

export function formatAgo(timestamp) {
  if (!timestamp) return 'Never'
  const diff = Date.now() - new Date(timestamp).getTime()
  if (!Number.isFinite(diff)) return 'Unknown'
  const minutes = Math.floor(diff / 60000)
  if (minutes < 1) return 'Just now'
  if (minutes < 60) return `${minutes}m ago`
  const hours = Math.floor(minutes / 60)
  if (hours < 24) return `${hours}h ago`
  const days = Math.floor(hours / 24)
  if (days < 30) return `${days}d ago`
  return new Date(timestamp).toLocaleDateString(undefined, { month: 'short', day: 'numeric' })
}

export function uid() {
  if (globalThis.crypto?.randomUUID) return globalThis.crypto.randomUUID()
  return `${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 10)}`
}

export function newShelfToken() {
  const raw = uid().replace(/-/g, '')
  return `aur-${raw.slice(0, 6)}-${raw.slice(6, 12)}-${raw.slice(12, 18)}`
}

export function normalizeShelfCode(value = '') {
  return String(value || '').trim().toLowerCase().replace(/\s+/g, '')
}

export function isValidShelfCode(value = '') {
  return /^[a-z0-9-]{8,120}$/.test(normalizeShelfCode(value))
}

export function initials(name = '') {
  return name
    .trim()
    .split(/\s+/)
    .slice(0, 2)
    .map((word) => word[0]?.toUpperCase() || '')
    .join('') || 'A'
}

function hashString(value = '') {
  let hash = 0
  for (let i = 0; i < value.length; i += 1) hash = (hash * 31 + value.charCodeAt(i)) | 0
  return Math.abs(hash)
}

const GRADIENTS = [
  'linear-gradient(145deg, #4a4741 0%, #262522 55%, #151514 100%)',
  'linear-gradient(145deg, #54504b 0%, #2c2a27 55%, #161615 100%)',
  'linear-gradient(145deg, #3d4245 0%, #24282b 55%, #141516 100%)',
  'linear-gradient(145deg, #4d4642 0%, #292421 55%, #151312 100%)',
  'linear-gradient(145deg, #454741 0%, #262822 55%, #141512 100%)',
  'linear-gradient(145deg, #4a454a 0%, #28252a 55%, #151416 100%)',
]

export const coverGradient = (seed = '') => GRADIENTS[hashString(String(seed)) % GRADIENTS.length]

export const youtubeThumb = (videoId, quality = 'hqdefault') =>
  `https://i.ytimg.com/vi/${videoId}/${quality}.jpg`

export function progressOf(book) {
  if (!book?.duration) return 0
  return clamp((book.position || 0) / book.duration, 0, 1)
}

export function dayKey(date = new Date()) {
  const year = date.getFullYear()
  const month = String(date.getMonth() + 1).padStart(2, '0')
  const day = String(date.getDate()).padStart(2, '0')
  return `${year}-${month}-${day}`
}

export function formatDateInput(date = new Date()) {
  return dayKey(date)
}

export const SPEEDS = [0.5, 0.75, 1, 1.25, 1.5, 1.75, 2, 2.5, 3]

export const SLEEP_OPTIONS = [
  { label: 'Off', value: 0 },
  { label: '5 min', value: 5 },
  { label: '15 min', value: 15 },
  { label: '30 min', value: 30 },
  { label: '45 min', value: 45 },
  { label: '60 min', value: 60 },
  { label: 'End of chapter', value: -1 },
]

export const SHORTCUTS = [
  ['Space / K', 'Play or pause'],
  ['← / J', 'Back 10 seconds'],
  ['→ / L', 'Forward 10 seconds'],
  ['Shift + ←', 'Back 30 seconds'],
  ['Shift + →', 'Forward 30 seconds'],
  ['M', 'Mute / unmute'],
  ['[ / ]', 'Slow down / speed up'],
  ['T', 'Toggle transcript'],
  ['N', 'Add note at this moment'],
  ['S', 'Sleep timer menu'],
  ['F', 'Open now playing'],
  ['?', 'Show shortcuts'],
]

export function normalizeYouTubeUrl(value) {
  const trimmed = String(value || '').trim()
  if (!trimmed) return ''
  if (/^https?:\/\//i.test(trimmed)) return trimmed
  return `https://${trimmed}`
}

export function parseVideoId(input) {
  const value = String(input || '').trim()
  if (/^[a-zA-Z0-9_-]{11}$/.test(value)) return value
  try {
    const url = new URL(normalizeYouTubeUrl(value))
    const host = url.hostname.replace(/^www\./, '')
    if (host === 'youtu.be') {
      const id = url.pathname.split('/').filter(Boolean)[0]
      return /^[a-zA-Z0-9_-]{11}$/.test(id) ? id : null
    }
    if (/youtube\.com$|youtube-nocookie\.com$/.test(host)) {
      const candidates = [url.searchParams.get('v'), ...url.pathname.split('/').filter(Boolean)]
      return candidates.find((candidate) => /^[a-zA-Z0-9_-]{11}$/.test(candidate || '')) || null
    }
  } catch {}
  return null
}
