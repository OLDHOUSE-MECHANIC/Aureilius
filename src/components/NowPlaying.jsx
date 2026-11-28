import React from 'react'
import {
  ChevronDown, Captions, ListMusic, MessageSquarePlus, Moon, Pause, Play,
  RotateCcw, RotateCw, SkipBack, SkipForward, Sparkles,
} from 'lucide-react'
import Cover from './Cover'
import Scrubber from './Scrubber'
import SidePanel from './SidePanel'
import { SpeedMenu, SleepMenu } from './PlayerMenus'
import { useApp } from '../state/AppContext'
import { formatTime } from '../lib/utils'

export default function NowPlaying() {
  const {
    nowPlayingOpen, setNowPlayingOpen, currentBook, isPlaying, togglePlay, skip,
    getNextBook, playBook, currentTime, duration, recapTarget, skipRecap,
    settings, setSpeedMenuOpen, sleepMenuOpen, setSleepMenuOpen, sleepRemaining,
    setSidePanel, sidePanel, repeat, setRepeat, setModal,
  } = useApp()
  if (!nowPlayingOpen) return null

  const recapSeconds = settings.recapSeconds || 60

  return (
    <div className="now-playing" role="dialog" aria-modal="true" aria-label="Now playing">
      <div className="np-backdrop">
        {currentBook?.cover && <img src={currentBook.cover} alt="" />}
      </div>
      <div className="np-inner">
        <header className="np-header">
          <button className="icon-button" onClick={() => setNowPlayingOpen(false)} aria-label="Close"><ChevronDown size={24} /></button>
          <div><span>Now playing</span><strong>{currentBook?.title || 'Nothing playing'}</strong></div>
          <button className="icon-button" onClick={() => setModal({ type: 'note' })} aria-label="Add note"><MessageSquarePlus size={20} /></button>
        </header>

        <div className="np-main">
          <section className="np-player">
            <div className="np-art-wrap">
              {currentBook ? (
                <Cover book={currentBook} className="cover-np" />
              ) : (
                <div className="cover cover-np cover-empty"><Sparkles size={36} /></div>
              )}
            </div>
            <div className="np-meta">
              <h2>{currentBook?.title || 'Pick an audiobook'}</h2>
              <p>{currentBook?.author || 'Your shelf is waiting'}</p>
            </div>
            {recapTarget !== null && (
              <div className="recap-banner">
                <Sparkles size={16} />
                <span>Resuming with a {Math.round(recapSeconds / 60)}-minute recap · {formatTime(Math.max(0, recapTarget - recapSeconds))} → {formatTime(recapTarget)}</span>
                <button onClick={skipRecap}>Skip recap</button>
              </div>
            )}
            <Scrubber className="scrubber-np" />
            <div className="np-transport">
              <button className="icon-button" onClick={() => { const book = getNextBook(-1); if (book) playBook(book) }} aria-label="Previous"><SkipBack size={22} /></button>
              <button className="icon-button skip-button" onClick={() => skip(-10)} aria-label="Back 10 seconds"><RotateCcw size={22} /><em>10</em></button>
              <button className="np-play" onClick={togglePlay} aria-label={isPlaying ? 'Pause' : 'Play'}>
                {isPlaying ? <Pause size={30} fill="currentColor" /> : <Play size={30} fill="currentColor" />}
              </button>
              <button className="icon-button skip-button" onClick={() => skip(10)} aria-label="Forward 10 seconds"><RotateCw size={22} /><em>10</em></button>
              <button className="icon-button" onClick={() => { const book = getNextBook(1); if (book) playBook(book) }} aria-label="Next"><SkipForward size={22} /></button>
            </div>
            <div className="np-tools">
              <button className={repeat !== 'off' ? 'active' : ''} onClick={() => setRepeat(repeat === 'off' ? 'all' : repeat === 'all' ? 'one' : 'off')}>
                <span className="repeat-glyph">{repeat === 'one' ? '1' : '↻'}</span> Repeat
              </button>
              <button onClick={() => setSpeedMenuOpen(true)}>{settings.playbackRate || 1}× Speed</button>
              <button className={sleepMenuOpen || sleepRemaining ? 'active' : ''} onClick={() => setSleepMenuOpen(!sleepMenuOpen)}>
                <Moon size={16} /> {sleepRemaining ? formatTime(Math.ceil(sleepRemaining / 1000)) : 'Sleep'}
              </button>
              <button className={sidePanel === 'transcript' ? 'active' : ''} onClick={() => setSidePanel('transcript')}><Captions size={16} /> Text</button>
              <button className={sidePanel === 'queue' ? 'active' : ''} onClick={() => setSidePanel('queue')}><ListMusic size={16} /> Queue</button>
            </div>
          </section>
          <SidePanel embedded />
        </div>
      </div>
      <SpeedMenu />
      <SleepMenu />
    </div>
  )
}
