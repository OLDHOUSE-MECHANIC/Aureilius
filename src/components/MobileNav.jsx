import React from 'react'
import { BarChart3, Compass, Disc3, Library, Plus, Settings2 } from 'lucide-react'
import { useApp } from '../state/AppContext'

export default function MobileNav() {
  const { view, setView, setModal, nowPlayingOpen, setNowPlayingOpen, currentBook } = useApp()
  const open = (next) => {
    setView(next)
    setNowPlayingOpen(false)
    window.scrollTo({ top: 0, behavior: 'smooth' })
  }
  return (
    <nav className="mobile-nav" aria-label="Mobile navigation">
      <button className={view === 'library' && !nowPlayingOpen ? 'active' : ''} onClick={() => open('library')}>
        <Library size={20} /><span>Shelf</span>
      </button>
      <button className={view === 'discover' ? 'active' : ''} onClick={() => open('discover')}>
        <Compass size={20} /><span>Discover</span>
      </button>
      <button onClick={() => setModal({ type: 'add' })}>
        <Plus size={22} /><span>Add</span>
      </button>
      <button className={nowPlayingOpen ? 'active' : ''} onClick={() => setNowPlayingOpen(!nowPlayingOpen)}>
        <Disc3 size={20} className={currentBook ? 'spin-slow' : ''} /><span>Playing</span>
      </button>
      <button className={view === 'stats' ? 'active' : ''} onClick={() => open('stats')}>
        <BarChart3 size={20} /><span>Stats</span>
      </button>
      <button className={view === 'settings' ? 'active' : ''} onClick={() => open('settings')}>
        <Settings2 size={20} /><span>More</span>
      </button>
    </nav>
  )
}
