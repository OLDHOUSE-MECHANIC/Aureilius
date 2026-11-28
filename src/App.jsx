import React, { useEffect } from 'react'
import { Captions, Sparkles } from 'lucide-react'
import { AppProvider, useApp } from './state/AppContext'
import Sidebar, { Brand } from './components/Sidebar'
import MobileNav from './components/MobileNav'
import LibraryView from './components/LibraryView'
import DiscoverView from './components/DiscoverView'
import StatsView from './components/StatsView'
import SettingsView from './components/SettingsView'
import PlayerBar, { MiniPlayer } from './components/PlayerBar'
import NowPlaying from './components/NowPlaying'
import SidePanel from './components/SidePanel'
import BookModal from './components/BookModal'
import { ShortcutsModal, NoteModal } from './components/SmallModals'
import Toasts from './components/Toasts'
import { formatTime } from './lib/utils'

function Shell() {
  const {
    booting, view, settings, transcriptOpen, setTranscriptOpen, currentBook,
    recapTarget, skipRecap, nowPlayingOpen, modal,
  } = useApp()

  useEffect(() => {
    document.title = currentBook ? `${currentBook.title} · Aureilius` : 'Aureilius · Audiobook shelf'
  }, [currentBook?.title])

  if (booting) {
    return (
      <div className="boot-screen">
        <Brand />
        <div className="boot-bar"><span /></div>
      </div>
    )
  }

  return (
    <div className="app-shell">
      <Sidebar />
      <main className={`app-main ${transcriptOpen && settings.showTranscript ? 'with-panel' : ''}`}>
        <div className="main-scroll">
          {view === 'library' && <LibraryView />}
          {view === 'discover' && <DiscoverView />}
          {view === 'stats' && <StatsView />}
          {view === 'settings' && <SettingsView />}
        </div>
      </main>
      {settings.showTranscript && <SidePanel />}
      {!transcriptOpen && !nowPlayingOpen && currentBook && (
        <button className="panel-reveal" onClick={() => setTranscriptOpen(true)} title="Open transcript"><Captions size={18} /></button>
      )}

      <PlayerBar />
      <MiniPlayer />
      <MobileNav />

      {recapTarget !== null && !nowPlayingOpen && (
        <div className="recap-toast">
          <Sparkles size={16} />
          <span>Starting {Math.round((settings.recapSeconds || 60) / 60)}-min recap · {formatTime(recapTarget)}</span>
          <button onClick={skipRecap}>Skip recap</button>
        </div>
      )}

      {nowPlayingOpen && <NowPlaying />}
      {(modal?.type === 'add' || modal?.type === 'edit') && <BookModal />}
      <NoteModal />
      <ShortcutsModal />
      <Toasts />
    </div>
  )
}

export default function App() {
  return <AppProvider><Shell /></AppProvider>
}
