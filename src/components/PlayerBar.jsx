import React from 'react'
import {
  Captions, ChevronDown, ListMusic, Moon, Pause, Play, RotateCcw, RotateCw,
  SkipBack, SkipForward, Volume1, Volume2, VolumeX,
} from 'lucide-react'
import Cover from './Cover'
import Scrubber from './Scrubber'
import { SpeedMenu, SleepMenu } from './PlayerMenus'
import { useApp } from '../state/AppContext'
import { formatTime } from '../lib/utils'

export default function PlayerBar() {
  const {
    currentBook, isPlaying, togglePlay, skip, getNextBook, playBook, repeat, setRepeat,
    settings, setSpeedMenuOpen, sleepMenuOpen, setSleepMenuOpen, sleepRemaining,
    setTranscriptOpen, transcriptOpen, setSidePanel, sidePanel, setNowPlayingOpen,
    muted, toggleMute, setVolume,
  } = useApp()

  const VolumeIcon = muted || settings.volume === 0 ? VolumeX : settings.volume < 0.5 ? Volume1 : Volume2
  const toolActive = (panel) => transcriptOpen && sidePanel === panel

  return (
    <>
      <div className="player-bar">
        <div className="player-track">
          <button className="player-art" onClick={() => setNowPlayingOpen(true)} aria-label="Open now playing">
            {currentBook ? <Cover book={currentBook} className="cover-mini" /> : <div className="cover cover-mini cover-empty" />}
          </button>
          <div className="player-track-text">
            <strong>{currentBook?.title || 'Nothing playing'}</strong>
            <span>{currentBook ? currentBook.author : 'Choose an audiobook from your shelf'}</span>
          </div>
        </div>

        <div className="player-center">
          <div className="transport">
            <button className="icon-button" onClick={() => { const book = getNextBook(-1); if (book) playBook(book) }} aria-label="Previous audiobook"><SkipBack size={17} /></button>
            <button className="icon-button skip-button" onClick={() => skip(-10)} aria-label="Back 10 seconds"><RotateCcw size={17} /><em>10</em></button>
            <button className="play-button" onClick={togglePlay} aria-label={isPlaying ? 'Pause' : 'Play'}>
              {isPlaying ? <Pause size={20} fill="currentColor" /> : <Play size={20} fill="currentColor" />}
            </button>
            <button className="icon-button skip-button" onClick={() => skip(10)} aria-label="Forward 10 seconds"><RotateCw size={17} /><em>10</em></button>
            <button className="icon-button" onClick={() => { const book = getNextBook(1); if (book) playBook(book) }} aria-label="Next audiobook"><SkipForward size={17} /></button>
          </div>
          <Scrubber />
        </div>

        <div className="player-tools">
          <button
            className={`tool-button ${repeat !== 'off' ? 'active' : ''}`}
            onClick={() => setRepeat(repeat === 'off' ? 'all' : repeat === 'all' ? 'one' : 'off')}
            title={`Repeat ${repeat}`}
          >{repeat === 'one' ? '1' : '↻'}</button>
          <button className="tool-button speed-tool" onClick={() => setSpeedMenuOpen(true)} title="Playback speed">
            {settings.playbackRate || 1}× <ChevronDown size={12} />
          </button>
          <button
            className={`tool-button ${sleepMenuOpen || sleepRemaining > 0 ? 'active' : ''}`}
            onClick={() => setSleepMenuOpen(!sleepMenuOpen)}
            title="Sleep timer"
          ><Moon size={17} />{sleepRemaining > 0 && <span className="sleep-dot" />}</button>
          <button
            className={`tool-button ${toolActive('transcript') ? 'active' : ''}`}
            onClick={() => { setSidePanel('transcript'); setTranscriptOpen(!transcriptOpen) }}
            title="Transcript"
          ><Captions size={18} /></button>
          <button
            className={`tool-button ${toolActive('queue') ? 'active' : ''}`}
            onClick={() => { setSidePanel('queue'); setTranscriptOpen(true) }}
            title="Queue"
          ><ListMusic size={18} /></button>
          <div className="volume-control">
            <button className="tool-button" onClick={toggleMute} aria-label={muted ? 'Unmute' : 'Mute'}><VolumeIcon size={18} /></button>
            <input
              type="range" min="0" max="1" step="0.01"
              value={muted ? 0 : settings.volume ?? 0.85}
              onChange={(event) => setVolume(Number(event.target.value))}
              aria-label="Volume"
              style={{ '--fill': `${(muted ? 0 : settings.volume ?? 0.85) * 100}%` }}
            />
          </div>
        </div>
      </div>
      <SpeedMenu />
      <SleepMenu />
    </>
  )
}

export function MiniPlayer() {
  const { currentBook, isPlaying, togglePlay, currentTime, duration, setNowPlayingOpen } = useApp()
  if (!currentBook) return null
  const progress = duration ? Math.min(100, (currentTime / duration) * 100) : 0
  return (
    <div className="mini-player" onClick={() => setNowPlayingOpen(true)} role="button" tabIndex={0}>
      <div className="mini-progress" style={{ width: `${progress}%` }} />
      <Cover book={currentBook} className="cover-mini" />
      <div className="mini-text">
        <strong>{currentBook.title}</strong>
        <span>{currentBook.author}</span>
      </div>
      <button
        className="mini-play"
        onClick={(event) => { event.stopPropagation(); togglePlay() }}
        aria-label={isPlaying ? 'Pause' : 'Play'}
      >
        {isPlaying ? <Pause size={19} fill="currentColor" /> : <Play size={19} fill="currentColor" />}
      </button>
    </div>
  )
}
