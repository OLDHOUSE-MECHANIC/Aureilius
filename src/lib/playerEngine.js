let youtubeApiPromise = null

function loadYouTubeApi() {
  if (youtubeApiPromise) return youtubeApiPromise
  youtubeApiPromise = new Promise((resolve, reject) => {
    if (window.YT?.Player) return resolve(window.YT)
    let settled = false
    let check
    const finish = () => {
      if (settled || !window.YT?.Player) return
      settled = true
      clearInterval(check)
      resolve(window.YT)
    }
    window.onYouTubeIframeAPIReady = finish
    check = setInterval(finish, 200)
    const existing = document.querySelector('script[src="https://www.youtube.com/iframe_api"]')
    if (!existing) {
      const script = document.createElement('script')
      script.src = 'https://www.youtube.com/iframe_api'
      script.async = true
      script.onerror = () => {
        clearInterval(check)
        reject(new Error('Could not load the YouTube player.'))
      }
      document.body.appendChild(script)
    }
    setTimeout(() => {
      clearInterval(check)
      if (!settled) reject(new Error('Timed out loading the YouTube player.'))
    }, 15000)
  })
  return youtubeApiPromise
}

class BaseEngine {
  constructor(handlers) {
    this.handlers = handlers
    this.destroyed = false
  }

  emit(name, value) {
    if (!this.destroyed) this.handlers[name]?.(value)
  }
}

export class StreamEngine extends BaseEngine {
  constructor(handlers) {
    super(handlers)
    this.audio = new Audio()
    this.audio.preload = 'metadata'
    const { audio } = this
    audio.addEventListener('timeupdate', () => this.emit('time', audio.currentTime))
    audio.addEventListener('loadedmetadata', () => this.emit('duration', audio.duration))
    audio.addEventListener('durationchange', () => this.emit('duration', audio.duration))
    audio.addEventListener('progress', () => {
      if (!audio.buffered.length || !audio.duration) return
      this.emit('buffered', audio.buffered.end(audio.buffered.length - 1) / audio.duration)
    })
    audio.addEventListener('play', () => this.emit('state', true))
    audio.addEventListener('pause', () => this.emit('state', false))
    audio.addEventListener('ended', () => this.emit('ended'))
    audio.addEventListener('error', () => {
      const code = audio.error?.code
      if (code) this.emit('error', new Error(`Audio playback error (${code}).`))
    })
  }

  async load(book, { startAt = 0, rate = 1, volume = 1, codec = 'm4a' } = {}) {
    this.audio.pause()
    this.audio.playbackRate = rate
    this.audio.volume = volume
    this.audio.src = `/api/stream/${book.videoId}?codec=${codec}`
    this.audio.load()
    await new Promise((resolve) => {
      const done = () => {
        this.audio.removeEventListener('loadedmetadata', done)
        this.audio.removeEventListener('error', done)
        resolve()
      }
      this.audio.addEventListener('loadedmetadata', done)
      this.audio.addEventListener('error', done)
    })
    if (startAt > 0 && Number.isFinite(this.audio.duration)) {
      this.audio.currentTime = Math.min(startAt, Math.max(0, this.audio.duration - 1))
    }
    this.emit('time', this.audio.currentTime)
    this.emit('duration', this.audio.duration)
  }

  async play() {
    await this.audio.play()
  }

  pause() {
    this.audio.pause()
  }

  seek(seconds) {
    if (Number.isFinite(this.audio.duration)) this.audio.currentTime = Math.min(seconds, this.audio.duration)
    else this.audio.currentTime = seconds
    this.emit('time', this.audio.currentTime)
  }

  setRate(rate) {
    this.audio.playbackRate = rate
  }

  setVolume(volume) {
    this.audio.volume = volume
    this.audio.muted = volume === 0
  }

  get muted() {
    return this.audio.muted
  }

  set muted(value) {
    this.audio.muted = value
  }

  destroy() {
    this.destroyed = true
    this.audio.pause()
    this.audio.removeAttribute('src')
    this.audio.load()
  }
}

export class EmbedEngine extends BaseEngine {
  constructor(handlers) {
    super(handlers)
    this.player = null
    this.host = null
    this.poll = null
    this.pendingRate = 1
    this.pendingVolume = 1
  }

  async load(book, { startAt = 0, rate = 1, volume = 1 } = {}) {
    const YT = await loadYouTubeApi()
    if (this.destroyed) return
    this.stopPolling()
    if (this.player?.destroy) this.player.destroy()
    this.host?.remove()
    this.host = document.createElement('div')
    this.host.className = 'yt-hidden-player'
    document.body.appendChild(this.host)
    this.pendingRate = rate
    this.pendingVolume = volume

    await new Promise((resolve, reject) => {
      let settled = false
      const finish = () => {
        if (settled) return
        settled = true
        resolve()
      }
      this.player = new YT.Player(this.host, {
        videoId: book.videoId,
        width: '1',
        height: '1',
        playerVars: {
          controls: 0,
          disablekb: 1,
          fs: 0,
          iv_load_policy: 3,
          modestbranding: 1,
          playsinline: 1,
          rel: 0,
          origin: window.location.origin,
        },
        events: {
          onReady: () => {
            this.player.setPlaybackRate(this.pendingRate)
            this.player.setVolume(Math.round(this.pendingVolume * 100))
            if (startAt > 0) this.player.seekTo(startAt, true)
            this.emit('duration', this.player.getDuration())
            this.startPolling()
            finish()
          },
          onStateChange: (event) => {
            const state = event.data
            if (state === YT.PlayerState.PLAYING) this.emit('state', true)
            if (state === YT.PlayerState.PAUSED || state === YT.PlayerState.BUFFERING) this.emit('state', state === YT.PlayerState.PAUSED)
            if (state === YT.PlayerState.ENDED) this.emit('ended')
            if (state === YT.PlayerState.UNSTARTED) this.emit('state', false)
          },
          onError: (event) => {
            finish()
            reject(new Error(`YouTube player error (${event.data}).`))
          },
        },
      })
      setTimeout(finish, 8000)
    })
  }

  startPolling() {
    this.stopPolling()
    this.poll = setInterval(() => {
      try {
        if (!this.player?.getCurrentTime) return
        this.emit('time', this.player.getCurrentTime())
        const duration = this.player.getDuration?.()
        if (duration) this.emit('duration', duration)
        this.emit('buffered', 1)
      } catch {}
    }, 250)
  }

  stopPolling() {
    if (this.poll) clearInterval(this.poll)
    this.poll = null
  }

  async play() {
    this.player?.playVideo?.()
  }

  pause() {
    this.player?.pauseVideo?.()
  }

  seek(seconds) {
    this.player?.seekTo?.(seconds, true)
    this.emit('time', seconds)
  }

  setRate(rate) {
    this.pendingRate = rate
    this.player?.setPlaybackRate?.(rate)
  }

  setVolume(volume) {
    this.pendingVolume = volume
    this.player?.setVolume?.(Math.round(volume * 100))
    if (volume === 0) this.player?.mute?.()
    else this.player?.unMute?.()
  }

  get muted() {
    return Boolean(this.player?.isMuted?.())
  }

  set muted(value) {
    if (value) this.player?.mute?.()
    else this.player?.unMute?.()
  }

  destroy() {
    this.destroyed = true
    this.stopPolling()
    this.player?.destroy?.()
    this.host?.remove()
    this.player = null
  }
}

export function createEngine(mode, handlers) {
  return mode === 'embed' ? new EmbedEngine(handlers) : new StreamEngine(handlers)
}
