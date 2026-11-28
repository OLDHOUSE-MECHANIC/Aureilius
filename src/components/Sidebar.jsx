import React from 'react'
import { AudioWaveform, BarChart3, BookOpen, Compass, Keyboard, Library, Plus, Settings2 } from 'lucide-react'
import { useApp } from '../state/AppContext'
import { formatDuration } from '../lib/utils'

export function Brand({ compact = false }) {
  return (
    <div className={`brand ${compact ? 'brand-compact' : ''}`}>
      <span className="brand-mark"><AudioWaveform size={20} /></span>
      {!compact && <span className="brand-name">aureilius</span>}
    </div>
  )
}

export default function Sidebar() {
  const {
    data, view, setView, collectionFilter, setCollectionFilter, setStatusFilter,
    setSearch, setModal, setShortcutsOpen,
  } = useApp()
  const collections = Array.from(new Set(data.books.flatMap((book) => book.collections || []))).filter(Boolean)
  const totalSeconds = data.books.reduce((sum, book) => sum + (book.duration || 0), 0)

  const goLibrary = (collection = 'all') => {
    setView('library')
    setCollectionFilter(collection)
    setStatusFilter('all')
    setSearch('')
  }

  return (
    <aside className="sidebar">
      <Brand />
      <nav className="side-nav" aria-label="Main">
        <button className={view === 'library' && collectionFilter === 'all' ? 'active' : ''} onClick={() => goLibrary('all')}>
          <Library size={18} /> <span>Library</span>
        </button>
        <button className={view === 'discover' ? 'active' : ''} onClick={() => setView('discover')}>
          <Compass size={18} /> <span>Discover</span>
        </button>
        <button className={view === 'stats' ? 'active' : ''} onClick={() => setView('stats')}>
          <BarChart3 size={18} /> <span>Statistics</span>
        </button>
        <button className={view === 'settings' ? 'active' : ''} onClick={() => setView('settings')}>
          <Settings2 size={18} /> <span>Settings</span>
        </button>
      </nav>

      <div className="side-section">
        <div className="side-section-heading">
          <span>Collections</span>
          <button onClick={() => setModal({ type: 'add' })} aria-label="Add audiobook"><Plus size={15} /></button>
        </div>
        <div className="collection-list">
          {collections.length === 0 && <p className="side-empty">Group books by collection when you add them.</p>}
          {collections.map((collection) => (
            <button
              key={collection}
              className={view === 'library' && collectionFilter === collection ? 'active' : ''}
              onClick={() => goLibrary(collection)}
            >
              <BookOpen size={15} />
              <span>{collection}</span>
              <em>{data.books.filter((book) => (book.collections || []).includes(collection)).length}</em>
            </button>
          ))}
        </div>
      </div>

      <button className="sidebar-add" onClick={() => setModal({ type: 'add' })}>
        <Plus size={17} /> Add audiobook
      </button>

      <div className="sidebar-footer">
        <div>
          <strong>{data.books.length}</strong> audiobooks
        </div>
        <div>{formatDuration(totalSeconds)} in your shelf</div>
        <button onClick={() => setShortcutsOpen(true)}><Keyboard size={14} /> Keyboard shortcuts</button>
      </div>
    </aside>
  )
}
