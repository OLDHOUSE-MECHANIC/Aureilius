import React, {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useMemo,
  useRef,
  useState,
} from 'react'
import {
  fetchCaptions,
  getLibrary,
  putLibrary,
  claimLegacyLibrary,
  updateShelfName,
  setBookPublic as setBookPublicApi,
  deleteBookApi,
  getDiscoverBooks,
  copyDiscoverBook as copyDiscoverBookApi,
} from '../lib/api'
import { createEngine } from '../lib/playerEngine'
import {
  clamp,
  dayKey,
  isValidShelfCode,
  newShelfToken,
  normalizeShelfCode,
  uid,
} from '../lib/utils'

const AppContext = createContext(null)
const LS_KEY = 'aureilius.library.v1'
const TOKEN_KEY = 'aureilius.shelf.token.v1'
const MIGRATED_KEY = 'aureilius.shelf.migrated.v1'

const emptyCaptionState = (lang = 'en') => ({
  loading: false,
  cues: [],
  langs: [],
  lang,
  source: null,
  error: null,
})

const emptyData = {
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
}

function hydrateData(value = {}) {
  return {
    ...emptyData,
    ...value,
    version: 1,
    settings: { ...emptyData.settings, ...(value.settings || {}) },
    books: Array.isArray(value.books) ? value.books : [],
    queue: Array.isArray(value.queue) ? value.queue : [],
    listeningLog: value.listeningLog && typeof value.listeningLog === 'object' ? value.listeningLog : {},
    displayName: value.displayName || '',
  }
}

function bookSignature(book = {}) {
  const { updatedAt, ...rest } = book
  return JSON.stringify(rest)
}

function touchChangedBooks(previous, next) {
  const before = new Map((previous.books || []).map((book) => [book.id, book]))
  let changed = (next.books || []).length !== (previous.books || []).length
  const books = (next.books || []).map((book) => {
    const saved = before.get(book.id)
    if (!saved || bookSignature(saved) !== bookSignature(book)) {
      changed = true
      return { ...book, updatedAt: Date.now() }
    }
    return { ...book, updatedAt: saved.updatedAt || book.updatedAt }
  })
  return changed ? { ...next, books } : next
}

function mergeBooks(primary = [], extras = []) {
  const seen = new Set(primary.map((book) => book.id))
  return [
    ...primary,
    ...extras.filter((book) => {
      if (!book?.id || seen.has(book.id)) return false
      seen.add(book.id)
      return true
    }).map((book) => ({ ...book, updatedAt: book.updatedAt || Date.now() })),
  ]
}

function mergeBootData(remote, local) {
  const base = hydrateData(remote)
  if (!local) return base
  return {
    ...base,
    books: mergeBooks(base.books, local.books),
    queue: base.queue.length ? base.queue : local.queue,
    listeningLog: { ...(local.listeningLog || {}), ...(base.listeningLog || {}) },
    settings: base.books.length ? base.settings : { ...base.settings, ...(local.settings || {}) },
    displayName: base.displayName || local.displayName || '',
  }
}

export function AppProvider({ children }) {
  const [data, setData] = useState(emptyData)
  const [booting, setBooting] = useState(true)
  const [shelfToken, setShelfToken] = useState('')
  const [shelfName, setShelfName] = useState('')
  const [discoverBooks, setDiscoverBooks] = useState([])
  const [discoverLoading, setDiscoverLoading] = useState(false)
  const [toasts, setToasts] = useState([])
  const [view, setView] = useState('library')
  const [search, setSearch] = useState('')
  const [statusFilter, setStatusFilter] = useState('all')
  const [collectionFilter, setCollectionFilter] = useState('all')
  const [sort, setSort] = useState('recent')
  const [layout, setLayout] = useState('grid')
  const [modal, setModal] = useState(null)
  const [nowPlayingOpen, setNowPlayingOpen] = useState(false)
  const [transcriptOpen, setTranscriptOpen] = useState(true)
  const [sidePanel, setSidePanel] = useState('transcript')
  const [shortcutsOpen, setShortcutsOpen] = useState(false)
  const [sleepMenuOpen, setSleepMenuOpen] = useState(false)
  const [speedMenuOpen, setSpeedMenuOpen] = useState(false)

  const [currentId, setCurrentId] = useState(null)
  const [isPlaying, setIsPlaying] = useState(false)
  const [currentTime, setCurrentTime] = useState(0)
  const [duration, setDuration] = useState(0)
  const [buffered, setBuffered] = useState(0)
  const [recapTarget, setRecapTarget] = useState(null)
  const [captionState, setCaptionState] = useState(emptyCaptionState())
  const [captionLang, setCaptionLang] = useState('en')
  const [sleepUntil, setSleepUntil] = useState(null)
  const [sleepRemaining, setSleepRemaining] = useState(0)
  const [muted, setMuted] = useState(false)
  const [repeat, setRepeat] = useState('off')
  const [engineError, setEngineError] = useState(null)

  const dataRef = useRef(data)
  const currentIdRef = useRef(currentId)
  const currentTimeRef = useRef(currentTime)
  const durationRef = useRef(duration)
  const isPlayingRef = useRef(isPlaying)
  const engineRef = useRef(null)
  const engineModeRef = useRef('stream')
  const fallbackRef = useRef(false)
  const captionCacheRef = useRef(new Map())
  const saveTimerRef = useRef(null)
  const shelfTokenRef = useRef(shelfToken)
  const shelfNameRef = useRef(shelfName)
  const saveWarnedRef = useRef(false)

  shelfTokenRef.current = shelfToken
  shelfNameRef.current = shelfName
  dataRef.current = data
  currentIdRef.current = currentId
  currentTimeRef.current = currentTime
  durationRef.current = duration
  isPlayingRef.current = isPlaying

  const settings = data.settings
  const currentBook = useMemo(
    () => data.books.find((book) => book.id === currentId) || null,
    [data.books, currentId],
  )
  const bookRef = useRef(currentBook)
  bookRef.current = currentBook

  const updateData = useCallback((updater) => {
    setData((previous) => {
      const next = typeof updater === 'function' ? updater(previous) : updater
      return touchChangedBooks(previous, next)
    })
  }, [])

  const toast = useCallback((message, kind = 'info') => {
    const id = uid()
    setToasts((previous) => [...previous.slice(-3), { id, message, kind }])
    setTimeout(() => setToasts((previous) => previous.filter((item) => item.id !== id)), 3600)
  }, [])

  // ---- persistence -------------------------------------------------------
  useEffect(() => {
    let cancelled = false
    ;(async () => {
      let token = ''
      try { token = normalizeShelfCode(localStorage.getItem(TOKEN_KEY) || '') } catch {}
      if (!isValidShelfCode(token)) {
        token = newShelfToken()
        try { localStorage.setItem(TOKEN_KEY, token) } catch {}
      }
      setShelfToken(token)
      shelfTokenRef.current = token

      let local = null
      try {
        const raw = localStorage.getItem(LS_KEY)
        if (raw) local = hydrateData(JSON.parse(raw))
      } catch {}

      let remote = null
      try { remote = await getLibrary(token) } catch {}
      if (!cancelled && remote && !(remote.books || []).length) {
        try {
          await claimLegacyLibrary(token, local?.displayName || '')
          remote = await getLibrary(token)
        } catch {}
      }
      if (cancelled) return

      const migrated = (() => {
        try { return localStorage.getItem(MIGRATED_KEY) === '1' } catch { return false }
      })()
      const initial = hydrateData(remote ? mergeBootData(remote, migrated ? null : local) : (local || emptyData))
      setData(initial)
      setShelfName(initial.displayName || '')
      shelfNameRef.current = initial.displayName || ''
      if (!migrated && local) {
        try { localStorage.setItem(MIGRATED_KEY, '1') } catch {}
      }
      setBooting(false)
    })()
    return () => { cancelled = true }
  }, [])

  const flushSave = useCallback(() => {
    const snapshot = { ...dataRef.current, displayName: shelfNameRef.current }
    try { localStorage.setItem(LS_KEY, JSON.stringify(snapshot)) } catch {}
    const token = shelfTokenRef.current
    if (!token) return
    putLibrary(snapshot, token)
      .then(() => { saveWarnedRef.current = false })
      .catch(() => {
        if (saveWarnedRef.current) return
        saveWarnedRef.current = true
        toast('Cloud save is unavailable — changes are on this device only.', 'error')
      })
  }, [toast])

  useEffect(() => {
    if (booting) return undefined
    clearTimeout(saveTimerRef.current)
    saveTimerRef.current = setTimeout(flushSave, 500)
    return () => clearTimeout(saveTimerRef.current)
  }, [data, booting, flushSave])

  useEffect(() => {
    const onHide = () => { if (document.visibilityState === 'hidden') flushSave() }
    document.addEventListener('visibilitychange', onHide)
    window.addEventListener('beforeunload', flushSave)
    return () => {
      document.removeEventListener('visibilitychange', onHide)
      window.removeEventListener('beforeunload', flushSave)
    }
  }, [flushSave])

  // ---- engine ------------------------------------------------------------
  const handleEndedRef = useRef(null)
  const handleErrorRef = useRef(null)

  const handlers = useRef({
    time: (time) => {
      if (!Number.isFinite(time)) return
      currentTimeRef.current = time
      setCurrentTime(time)
    },
    duration: (value) => {
      if (!Number.isFinite(value) || value <= 0) return
      durationRef.current = value
      setDuration(value)
      const id = currentIdRef.current
      if (id) {
        const known = dataRef.current.books.find((book) => book.id === id)
        if (known && (!known.duration || Math.abs(known.duration - value) > 5)) {
          updateData((previous) => ({
            ...previous,
            books: previous.books.map((book) => (book.id === id ? { ...book, duration: value } : book)),
          }))
        }
      }
    },
    state: (playing) => {
      isPlayingRef.current = playing
      setIsPlaying(playing)
    },
    buffered: setBuffered,
    ended: () => handleEndedRef.current?.(),
    error: (error) => handleErrorRef.current?.(error),
  }).current

  const preferredCodec = useCallback(() => {
    const configured = dataRef.current.settings.audioFormat
    if (configured === 'm4a' || configured === 'opus') return configured
    try {
      return new Audio().canPlayType('audio/webm; codecs="opus"') ? 'opus' : 'm4a'
    } catch {
      return 'm4a'
    }
  }, [])

  const getEngine = useCallback(() => {
    const desired = dataRef.current.settings.engine === 'embed' ? 'embed' : 'stream'
    if (engineRef.current && engineModeRef.current === desired) return engineRef.current
    engineRef.current?.destroy()
    engineRef.current = createEngine(desired, handlers)
    engineModeRef.current = desired
    return engineRef.current
  }, [handlers])

  useEffect(() => () => engineRef.current?.destroy(), [])

  const persistProgress = useCallback(() => {
    const id = currentIdRef.current
    const time = currentTimeRef.current
    const total = durationRef.current
    if (!id) return
    updateData((previous) => {
      const index = previous.books.findIndex((book) => book.id === id)
      if (index < 0) return previous
      const book = previous.books[index]
      const finished = total > 0 && time >= total - 3
      const position = finished ? total : clamp(time, 0, total || Infinity)
      if (Math.abs((book.position || 0) - position) < 0.5 && book.finished === Boolean(finished || book.finished)) {
        return previous
      }
      const books = [...previous.books]
      books[index] = {
        ...book,
        position,
        finished: Boolean(finished || book.finished),
        finishedAt: finished && !book.finished ? Date.now() : book.finishedAt,
      }
      return { ...previous, books }
    })
  }, [updateData])

  const playBook = useCallback(async (book, options = {}) => {
    if (!book?.videoId) return
    const config = dataRef.current.settings
    const { startAt = null, restart = false, autoplay = true } = options

    if (isPlayingRef.current) {
      engineRef.current?.pause()
      isPlayingRef.current = false
      setIsPlaying(false)
    }
    persistProgress()

    const engine = getEngine()
    let saved = Number(book.position) || 0
    if (book.finished || (book.duration && saved >= book.duration - 5)) saved = 0
    let position = startAt !== null ? startAt : restart ? 0 : Math.max(0, saved - (config.recapSeconds || 0))
    position = clamp(position, 0, Math.max(0, saved))
    const hasRecap = startAt === null && !restart && saved - position > 5

    currentIdRef.current = book.id
    setCurrentId(book.id)
    currentTimeRef.current = position
    setCurrentTime(position)
    durationRef.current = book.duration || 0
    setDuration(book.duration || 0)
    setBuffered(0)
    setRecapTarget(hasRecap ? saved : null)
    setCaptionState(emptyCaptionState(captionLang))
    setEngineError(null)
    fallbackRef.current = false

    updateData((previous) => ({
      ...previous,
      queue: previous.queue.filter((id) => id !== book.id),
      books: previous.books.map((item) =>
        item.id === book.id
          ? {
              ...item,
              lastPlayedAt: Date.now(),
              playCount: (item.playCount || 0) + 1,
              finished: hasRecap || saved === 0 ? false : item.finished,
              finishedAt: hasRecap || saved === 0 ? null : item.finishedAt,
            }
          : item,
      ),
    }))

    try {
      await engine.load(book, {
        startAt: position,
        rate: config.playbackRate || 1,
        volume: config.volume ?? 0.85,
        codec: preferredCodec(),
      })
    } catch (error) {
      handleErrorRef.current?.(error)
      return
    }
    if (autoplay) {
      try {
        await engine.play()
      } catch (error) {
        if (error?.name === 'NotAllowedError') {
          isPlayingRef.current = false
          setIsPlaying(false)
          toast('Press play to start the narration')
        } else handleErrorRef.current?.(error)
      }
    }
  }, [captionLang, getEngine, persistProgress, preferredCodec, toast, updateData])

  const getNextBook = useCallback((direction = 1, { wrap = true } = {}) => {
    const snapshot = dataRef.current
    const books = snapshot.books
    if (!books.length) return null
    if (direction === 1 && snapshot.queue.length) {
      const queued = books.find((book) => book.id === snapshot.queue[0])
      if (queued) return queued
    }
    const index = books.findIndex((book) => book.id === currentIdRef.current)
    if (index < 0) return wrap ? books[0] : null
    const nextIndex = index + direction
    if (nextIndex >= 0 && nextIndex < books.length) return books[nextIndex]
    return wrap && direction === 1 ? books[0] : null
  }, [])

  handleEndedRef.current = () => {
    persistProgress()
    isPlayingRef.current = false
    setIsPlaying(false)
    const snapshot = dataRef.current
    if (snapshot.settings.autoplayNext) {
      if (repeat === 'one') {
        playBook(bookRef.current, { startAt: 0 })
        return
      }
      const next = getNextBook(1, { wrap: repeat === 'all' })
      if (next && next.id !== currentIdRef.current) {
        playBook(next)
        toast(`Up next · ${next.title}`)
        return
      }
    }
    toast('Finished. A good chapter of life.', 'success')
  }

  handleErrorRef.current = (error) => {
    isPlayingRef.current = false
    setIsPlaying(false)
    if (engineModeRef.current === 'stream' && !fallbackRef.current) {
      fallbackRef.current = true
      updateData((previous) => ({ ...previous, settings: { ...previous.settings, engine: 'embed' } }))
      toast('Direct audio was blocked — switched to YouTube audio.', 'info')
    } else {
      setEngineError(error?.message || 'Playback could not start.')
      toast(error?.message || 'Playback could not start.', 'error')
    }
  }

  const togglePlay = useCallback(() => {
    if (!currentBook) {
      const first = dataRef.current.books[0]
      if (first) playBook(first)
      else setModal({ type: 'add' })
      return
    }
    const engine = getEngine()
    if (isPlayingRef.current) engine.pause()
    else engine.play().catch((error) => {
      if (error?.name === 'NotAllowedError') toast('Tap play again to allow audio')
      else handleErrorRef.current?.(error)
    })
  }, [currentBook, getEngine, playBook, toast])

  const seek = useCallback((seconds) => {
    const total = durationRef.current
    const target = clamp(Number(seconds) || 0, 0, total || Infinity)
    currentTimeRef.current = target
    setCurrentTime(target)
    engineRef.current?.seek(target)
    if (recapTarget && target >= recapTarget) setRecapTarget(null)
  }, [recapTarget])

  const skip = useCallback((delta) => seek(currentTimeRef.current + delta), [seek])

  const skipRecap = useCallback(() => {
    if (recapTarget === null) return
    seek(recapTarget)
    setRecapTarget(null)
    toast('Recap skipped')
  }, [recapTarget, seek, toast])

  const setRate = useCallback((rate) => {
    engineRef.current?.setRate(rate)
    updateData((previous) => ({ ...previous, settings: { ...previous.settings, playbackRate: rate } }))
  }, [updateData])

  const setVolume = useCallback((volume) => {
    const value = clamp(Number(volume) || 0, 0, 1)
    setMuted(value === 0)
    engineRef.current?.setVolume(value)
    updateData((previous) => ({ ...previous, settings: { ...previous.settings, volume: value } }))
  }, [updateData])

  const toggleMute = useCallback(() => {
    const next = !muted
    setMuted(next)
    if (engineRef.current) engineRef.current.muted = next
  }, [muted])

  const setSetting = useCallback((key, value) => {
    updateData((previous) => ({ ...previous, settings: { ...previous.settings, [key]: value } }))
  }, [updateData])

  // Switch engine when the setting changes.
  const pendingReloadRef = useRef(false)
  useEffect(() => {
    const desired = settings.engine === 'embed' ? 'embed' : 'stream'
    if (engineModeRef.current === desired) return undefined
    const book = bookRef.current
    if (!book) {
      engineRef.current?.destroy()
      engineRef.current = createEngine(desired, handlers)
      engineModeRef.current = desired
      return undefined
    }
    pendingReloadRef.current = true
    return undefined
  }, [settings.engine, handlers])

  useEffect(() => {
    if (!pendingReloadRef.current) return
    pendingReloadRef.current = false
    const book = bookRef.current
    if (!book) return
    const desired = dataRef.current.settings.engine === 'embed' ? 'embed' : 'stream'
    engineRef.current?.destroy()
    engineRef.current = createEngine(desired, handlers)
    engineModeRef.current = desired
    const wasPlaying = isPlayingRef.current
    const position = currentTimeRef.current
    engineRef.current
      .load(book, {
        startAt: position,
        rate: dataRef.current.settings.playbackRate || 1,
        volume: dataRef.current.settings.volume ?? 0.85,
        codec: preferredCodec(),
      })
      .then(() => {
        if (wasPlaying) return engineRef.current?.play()
        return undefined
      })
      .catch((error) => handleErrorRef.current?.(error))
  }, [data, handlers, preferredCodec])

  // ---- listening progress ------------------------------------------------
  useEffect(() => {
    if (!isPlaying) return undefined
    const interval = setInterval(() => persistProgress(), 5000)
    return () => {
      clearInterval(interval)
      persistProgress()
    }
  }, [isPlaying, persistProgress])

  useEffect(() => {
    if (!isPlaying) return undefined
    const interval = setInterval(() => {
      const key = dayKey()
      updateData((previous) => ({
        ...previous,
        listeningLog: { ...previous.listeningLog, [key]: (previous.listeningLog[key] || 0) + 10 },
      }))
    }, 10000)
    return () => clearInterval(interval)
  }, [isPlaying, updateData])

  // ---- sleep timer -------------------------------------------------------
  useEffect(() => {
    if (!sleepUntil) {
      setSleepRemaining(0)
      return undefined
    }
    const tick = () => {
      const remaining = Math.max(0, sleepUntil - Date.now())
      setSleepRemaining(remaining)
      if (remaining === 0) {
        engineRef.current?.pause()
        setSleepUntil(null)
        toast('Sleep timer finished. Sweet dreams.', 'success')
      }
    }
    tick()
    const interval = setInterval(tick, 1000)
    return () => clearInterval(interval)
  }, [sleepUntil, toast])

  const setSleep = useCallback((minutes) => {
    setSleepMenuOpen(false)
    if (!minutes) {
      setSleepUntil(null)
      toast('Sleep timer off')
      return
    }
    let milliseconds = minutes * 60000
    if (minutes === -1) {
      const book = bookRef.current
      const nextChapter = book?.chapters?.find((chapter) => chapter.time > currentTimeRef.current + 1)
      const target = nextChapter?.time || durationRef.current
      milliseconds = Math.max(0, (target - currentTimeRef.current) * 1000)
      if (!milliseconds) {
        toast('Add a chapter marker to use this timer', 'error')
        return
      }
    }
    setSleepUntil(Date.now() + milliseconds)
    toast(minutes === -1 ? 'Stopping at the next chapter' : `Sleep timer · ${minutes} min`)
  }, [toast])

  // ---- transcript --------------------------------------------------------
  useEffect(() => {
    if (!currentBook) {
      setCaptionState(emptyCaptionState(captionLang))
      return undefined
    }
    const key = `${currentBook.videoId}:${captionLang}`
    const cached = captionCacheRef.current.get(key)
    if (cached) {
      setCaptionState({ loading: false, ...cached, error: null })
      return undefined
    }
    let cancelled = false
    setCaptionState({ ...emptyCaptionState(captionLang), loading: true })
    fetchCaptions(currentBook.videoId, captionLang)
      .then((result) => {
        if (cancelled) return
        captionCacheRef.current.set(key, result)
        setCaptionState({ loading: false, ...result, error: null })
      })
      .catch((error) => {
        if (cancelled) return
        setCaptionState({ ...emptyCaptionState(captionLang), error: error.message })
      })
    return () => { cancelled = true }
  }, [currentBook?.videoId, captionLang])

  const activeCueIndex = useMemo(() => {
    const cues = captionState.cues
    if (!cues.length) return -1
    let low = 0
    let high = cues.length - 1
    let found = -1
    while (low <= high) {
      const middle = (low + high) >> 1
      if (cues[middle].start <= currentTime) {
        found = middle
        low = middle + 1
      } else high = middle - 1
    }
    return found
  }, [captionState.cues, currentTime])

  // ---- media keys / lockscreen -------------------------------------------
  useEffect(() => {
    if (!currentBook || !('mediaSession' in navigator)) return undefined
    const cover = currentBook.cover
    try {
      navigator.mediaSession.metadata = new MediaMetadata({
        title: currentBook.title,
        artist: currentBook.author || 'Audiobook narration',
        album: 'Aureilius',
        artwork: cover ? [{ src: cover, sizes: '512x512', type: 'image/jpeg' }] : [],
      })
    } catch {}
    const actions = [
      ['play', () => getEngine().play().catch(() => {})],
      ['pause', () => getEngine().pause()],
      ['seekto', (details) => seek(details.seekTime || 0)],
      ['seekbackward', (details) => skip(-(details?.seekOffset || 10))],
      ['seekforward', (details) => skip(details?.seekOffset || 10)],
      ['previoustrack', () => playBook(getNextBook(-1))],
      ['nexttrack', () => playBook(getNextBook(1))],
    ]
    for (const [action, handler] of actions) {
      try { navigator.mediaSession.setActionHandler(action, handler) } catch {}
    }
    return () => {
      for (const [action] of actions) {
        try { navigator.mediaSession.setActionHandler(action, null) } catch {}
      }
    }
  }, [currentBook?.id, currentBook?.title, currentBook?.author, currentBook?.cover, getEngine, getNextBook, playBook, seek, skip])

  useEffect(() => {
    if (!currentBook || !('mediaSession' in navigator)) return
    try {
      navigator.mediaSession.setPositionState({
        duration: durationRef.current || currentBook.duration || 0,
        playbackRate: settings.playbackRate || 1,
        position: currentTimeRef.current,
      })
    } catch {}
  }, [currentBook?.id, currentTime, duration, settings.playbackRate])

  // ---- keyboard shortcuts ------------------------------------------------
  useEffect(() => {
    const onKeyDown = (event) => {
      const tag = event.target?.tagName
      if (['INPUT', 'TEXTAREA', 'SELECT'].includes(tag) || event.target?.isContentEditable) return
      if (event.metaKey || event.ctrlKey || event.altKey) return
      const key = event.key.toLowerCase()
      const actions = {
        ' ': () => togglePlay(),
        k: () => togglePlay(),
        arrowleft: () => skip(event.shiftKey ? -30 : -10),
        arrowright: () => skip(event.shiftKey ? 30 : 10),
        j: () => skip(-10),
        l: () => skip(10),
        m: () => toggleMute(),
        '[': () => setRate(clamp((settings.playbackRate || 1) - 0.25, 0.5, 3)),
        ']': () => setRate(clamp((settings.playbackRate || 1) + 0.25, 0.5, 3)),
        t: () => { setTranscriptOpen((open) => !open); setSidePanel('transcript') },
        n: () => setModal((current) => (current ? current : { type: 'note' })),
        s: () => setSleepMenuOpen((open) => !open),
        f: () => setNowPlayingOpen(true),
        '?': () => setShortcutsOpen(true),
      }
      const action = actions[key] || actions[event.key]
      if (action) {
        event.preventDefault()
        action()
      }
      if (key === 'escape') {
        setModal(null)
        setNowPlayingOpen(false)
        setShortcutsOpen(false)
        setSleepMenuOpen(false)
      }
    }
    window.addEventListener('keydown', onKeyDown)
    return () => window.removeEventListener('keydown', onKeyDown)
  }, [togglePlay, skip, toggleMute, setRate, settings.playbackRate])

  // ---- library actions ---------------------------------------------------
  const addBook = useCallback((book) => {
    updateData((previous) => ({ ...previous, books: [book, ...previous.books] }))
    toast('Added to your shelf', 'success')
  }, [toast, updateData])

  const updateBook = useCallback((id, patch) => {
    updateData((previous) => ({
      ...previous,
      books: previous.books.map((book) => (book.id === id ? { ...book, ...patch } : book)),
    }))
  }, [updateData])

  const deleteBook = useCallback((id) => {
    if (currentIdRef.current === id) {
      engineRef.current?.pause()
      currentIdRef.current = null
      setCurrentId(null)
      setIsPlaying(false)
      setRecapTarget(null)
    }
    updateData((previous) => ({
      ...previous,
      books: previous.books.filter((book) => book.id !== id),
      queue: previous.queue.filter((queued) => queued !== id),
    }))
    deleteBookApi(id, shelfTokenRef.current).catch(() => {
      toast('Removed here, but the server could not confirm the delete', 'error')
    })
    toast('Removed from your shelf')
  }, [toast, updateData])

  const toggleFinished = useCallback((id) => {
    updateData((previous) => ({
      ...previous,
      books: previous.books.map((book) =>
        book.id === id
          ? { ...book, finished: !book.finished, finishedAt: !book.finished ? Date.now() : null }
          : book,
      ),
    }))
  }, [updateData])

  const resetProgress = useCallback((id) => {
    updateData((previous) => ({
      ...previous,
      books: previous.books.map((book) =>
        book.id === id ? { ...book, position: 0, finished: false, finishedAt: null } : book,
      ),
    }))
    toast('Progress reset')
  }, [toast, updateData])

  const addNote = useCallback((bookId, text, time = currentTimeRef.current) => {
    if (!text.trim()) return
    const note = { id: uid(), time, text: text.trim(), createdAt: Date.now() }
    updateData((previous) => ({
      ...previous,
      books: previous.books.map((book) =>
        book.id === bookId ? { ...book, notes: [...(book.notes || []), note] } : book,
      ),
    }))
    toast('Note saved', 'success')
  }, [toast, updateData])

  const deleteNote = useCallback((bookId, noteId) => {
    updateData((previous) => ({
      ...previous,
      books: previous.books.map((book) =>
        book.id === bookId ? { ...book, notes: (book.notes || []).filter((note) => note.id !== noteId) } : book,
      ),
    }))
  }, [updateData])

  const addChapter = useCallback((bookId, title, time = currentTimeRef.current) => {
    const chapter = { id: uid(), time, title: title.trim() || `Chapter ${(currentBook?.chapters?.length || 0) + 1}` }
    updateData((previous) => ({
      ...previous,
      books: previous.books.map((book) =>
        book.id === bookId ? { ...book, chapters: [...(book.chapters || []), chapter].sort((a, b) => a.time - b.time) } : book,
      ),
    }))
    toast('Chapter marked', 'success')
  }, [toast, updateData, currentBook?.chapters?.length])

  const deleteChapter = useCallback((bookId, chapterId) => {
    updateData((previous) => ({
      ...previous,
      books: previous.books.map((book) =>
        book.id === bookId ? { ...book, chapters: (book.chapters || []).filter((chapter) => chapter.id !== chapterId) } : book,
      ),
    }))
  }, [updateData])

  const addToQueue = useCallback((id) => {
    updateData((previous) =>
      previous.queue.includes(id) ? previous : { ...previous, queue: [...previous.queue, id] },
    )
    toast('Added to queue')
  }, [toast, updateData])

  const playNext = useCallback((id) => {
    updateData((previous) => ({ ...previous, queue: [id, ...previous.queue.filter((item) => item !== id)] }))
    toast('Playing next')
  }, [toast, updateData])

  const removeFromQueue = useCallback((id) => {
    updateData((previous) => ({ ...previous, queue: previous.queue.filter((item) => item !== id) }))
  }, [updateData])

  const setQueue = useCallback((queue) => updateData((previous) => ({ ...previous, queue })), [updateData])

  const importLibrary = useCallback((payload) => {
    if (!payload || !Array.isArray(payload.books)) {
      toast('That file is not an Aureilius library', 'error')
      return
    }
    updateData((previous) => ({
      ...emptyData,
      ...payload,
      settings: { ...emptyData.settings, ...(payload.settings || {}) },
      books: [...payload.books, ...previous.books].filter(
        (book, index, all) => all.findIndex((item) => item.id === book.id) === index,
      ),
    }))
    toast(`Imported ${payload.books.length} audiobooks`, 'success')
  }, [toast, updateData])

  const clearLibrary = useCallback(() => {
    const ids = dataRef.current.books.map((book) => book.id)
    updateData((previous) => ({ ...emptyData, settings: previous.settings }))
    ids.forEach((id) => deleteBookApi(id, shelfTokenRef.current).catch(() => {}))
    toast('Shelf cleared')
  }, [toast, updateData])

  const renameShelf = useCallback((name) => {
    const clean = String(name || '').slice(0, 60)
    setShelfName(clean)
    shelfNameRef.current = clean
    updateShelfName(clean, shelfTokenRef.current).catch(() => {
      toast('Could not rename your shelf on the server', 'error')
    })
  }, [toast])

  const joinShelf = useCallback(async (code) => {
    const clean = normalizeShelfCode(code)
    if (!isValidShelfCode(clean)) {
      toast('That shelf code does not look right', 'error')
      return false
    }
    try {
      const remote = await getLibrary(clean)
      try {
        localStorage.setItem(TOKEN_KEY, clean)
        localStorage.setItem(MIGRATED_KEY, '1')
      } catch {}
      shelfTokenRef.current = clean
      setShelfToken(clean)
      const next = hydrateData(remote)
      setData(next)
      setShelfName(next.displayName || '')
      shelfNameRef.current = next.displayName || ''
      toast('Joined that shelf', 'success')
      return true
    } catch (error) {
      toast(error.message || 'Could not join that shelf', 'error')
      return false
    }
  }, [toast])

  const loadDiscover = useCallback(async (query = '') => {
    setDiscoverLoading(true)
    try {
      const result = await getDiscoverBooks(query, shelfTokenRef.current)
      setDiscoverBooks(Array.isArray(result.books) ? result.books : [])
    } catch (error) {
      setDiscoverBooks([])
      toast(error.message || 'Could not load Discover', 'error')
    } finally {
      setDiscoverLoading(false)
    }
  }, [toast])

  const copyDiscoverBook = useCallback(async (book) => {
    if (!book?.id) return null
    try {
      const result = await copyDiscoverBookApi(book.id, shelfTokenRef.current, book.ownerToken || '')
      updateData((previous) => ({
        ...previous,
        books: [result.book, ...previous.books.filter((saved) => saved.id !== result.book.id)],
      }))
      toast(result.duplicate ? 'Already on your shelf' : `Copied “${result.book.title}” to your shelf`, 'success')
      return result.book
    } catch (error) {
      toast(error.message || 'Could not copy that book', 'error')
      return null
    }
  }, [toast, updateData])

  const toggleBookVisibility = useCallback((id, isPublic) => {
    updateData((previous) => ({
      ...previous,
      books: previous.books.map((book) => (book.id === id ? { ...book, isPublic } : book)),
    }))
    setBookPublicApi(id, isPublic, shelfTokenRef.current).catch(() => {
      toast('Could not update sharing on the server', 'error')
    })
  }, [toast, updateData])

  const value = useMemo(() => ({
    data,
    settings,
    booting,
    shelfToken, shelfName,
    discoverBooks, discoverLoading,
    toasts,
    view, setView,
    search, setSearch,
    statusFilter, setStatusFilter,
    collectionFilter, setCollectionFilter,
    sort, setSort,
    layout, setLayout,
    modal, setModal,
    nowPlayingOpen, setNowPlayingOpen,
    transcriptOpen, setTranscriptOpen,
    sidePanel, setSidePanel,
    shortcutsOpen, setShortcutsOpen,
    sleepMenuOpen, setSleepMenuOpen,
    speedMenuOpen, setSpeedMenuOpen,

    currentBook,
    currentId,
    isPlaying,
    currentTime,
    duration,
    buffered,
    recapTarget,
    captionState,
    captionLang, setCaptionLang,
    activeCueIndex,
    sleepUntil, sleepRemaining,
    muted, repeat, setRepeat,
    engineError,

    playBook, togglePlay, seek, skip, skipRecap,
    setRate, setVolume, toggleMute, setSetting,
    getNextBook, setSleep,
    addBook, updateBook, deleteBook,
    toggleFinished, resetProgress,
    addNote, deleteNote, addChapter, deleteChapter,
    addToQueue, playNext, removeFromQueue, setQueue,
    importLibrary, clearLibrary,
    renameShelf, joinShelf,
    loadDiscover, copyDiscoverBook, toggleBookVisibility,
    toast, updateData,
  }), [
    data, settings, booting, shelfToken, shelfName, discoverBooks, discoverLoading,
    toasts, view, search, statusFilter, collectionFilter, sort, layout,
    modal, nowPlayingOpen, transcriptOpen, sidePanel, shortcutsOpen, sleepMenuOpen, speedMenuOpen,
    currentBook, currentId, isPlaying, currentTime, duration, buffered, recapTarget, captionState,
    captionLang, activeCueIndex, sleepUntil, sleepRemaining, muted, repeat, engineError,
    playBook, togglePlay, seek, skip, skipRecap, setRate, setVolume, toggleMute, setSetting,
    getNextBook, setSleep, addBook, updateBook, deleteBook, toggleFinished, resetProgress,
    addNote, deleteNote, addChapter, deleteChapter, addToQueue, playNext, removeFromQueue,
    setQueue, importLibrary, clearLibrary, renameShelf, joinShelf,
    loadDiscover, copyDiscoverBook, toggleBookVisibility, toast, updateData,
  ])

  return <AppContext.Provider value={value}>{children}</AppContext.Provider>
}

export function useApp() {
  const context = useContext(AppContext)
  if (!context) throw new Error('useApp must be used inside AppProvider')
  return context
}
