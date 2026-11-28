import React, { useState } from 'react'
import { Check, Globe2, ListPlus, Lock, MoreHorizontal, Pencil, Play, RotateCcw, Trash2 } from 'lucide-react'
import Cover from './Cover'
import { useApp } from '../state/AppContext'
import { formatDuration, progressOf } from '../lib/utils'

export default function BookCard({ book, layout = 'grid' }) {
  const {
    currentId, isPlaying, playBook, setModal, deleteBook, toggleFinished,
    resetProgress, addToQueue, playNext, toggleBookVisibility,
  } = useApp()
  const [menuOpen, setMenuOpen] = useState(false)
  const active = currentId === book.id
  const progress = progressOf(book)

  const action = (fn) => () => { fn(); setMenuOpen(false) }

  return (
    <article className={`book-card book-card-${layout} ${active ? 'is-active' : ''}`}>
      <button className="card-art" onClick={() => playBook(book)} aria-label={`Play ${book.title}`}>
        <Cover book={book} className="cover-card" />
        <span className="card-play"><Play size={18} fill="currentColor" /></span>
        {book.finished && <span className="card-finished"><Check size={14} /></span>}
        {book.isPublic && <span className="card-shared" title="Shared in Discover"><Globe2 size={12} /></span>}
        {active && isPlaying && <span className="playing-bars" aria-label="Now playing"><i /><i /><i /></span>}
      </button>
      <div className="card-body">
        <button className="card-title" onClick={() => playBook(book)} title={book.title}>{book.title}</button>
        <p className="card-author">{book.author || 'Unknown narrator'}</p>
        <div className="card-progress-label">
          <span>{book.finished ? 'Finished' : progress > 0 ? `${Math.round(progress * 100)}%` : 'Not started'}</span>
          <span>{book.duration ? formatDuration(book.duration) : '—'}</span>
        </div>
        <div className="progress-track"><span style={{ width: `${progress * 100}%` }} /></div>
        {(book.collections || []).length > 0 && (
          <div className="card-collections">
            {book.collections.slice(0, 2).map((collection) => <span key={collection}>{collection}</span>)}
          </div>
        )}
      </div>
      <button className="card-more icon-button" onClick={() => setMenuOpen((open) => !open)} aria-label="More options">
        <MoreHorizontal size={18} />
      </button>
      {menuOpen && (
        <>
          <div className="menu-scrim" onClick={() => setMenuOpen(false)} />
          <div className="card-menu">
            <button onClick={action(() => playBook(book))}><Play size={15} /> Play</button>
            <button onClick={action(() => playNext(book.id))}><ListPlus size={15} /> Play next</button>
            <button onClick={action(() => addToQueue(book.id))}><ListPlus size={15} /> Add to queue</button>
            <button onClick={action(() => toggleFinished(book.id))}><Check size={15} /> {book.finished ? 'Mark unread' : 'Mark finished'}</button>
            <button onClick={action(() => resetProgress(book.id))}><RotateCcw size={15} /> Reset progress</button>
            <button onClick={action(() => setModal({ type: 'edit', bookId: book.id }))}><Pencil size={15} /> Edit details</button>
            <button onClick={action(() => toggleBookVisibility(book.id, !book.isPublic))}>
              {book.isPublic ? <Lock size={15} /> : <Globe2 size={15} />}
              {book.isPublic ? 'Make private' : 'Share in Discover'}
            </button>
            <button
              className="danger"
              onClick={action(() => {
                if (window.confirm(`Remove “${book.title}” from your shelf?`)) deleteBook(book.id)
              })}
            ><Trash2 size={15} /> Remove</button>
          </div>
        </>
      )}
    </article>
  )
}
