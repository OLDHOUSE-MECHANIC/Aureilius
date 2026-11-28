import React, { useEffect, useMemo, useState } from 'react'
import { Check, Compass, Globe2, Loader2, Plus, Search, Sparkles } from 'lucide-react'
import Cover from './Cover'
import { useApp } from '../state/AppContext'
import { formatDuration } from '../lib/utils'

export default function DiscoverView() {
  const {
    data, discoverBooks, discoverLoading, loadDiscover, copyDiscoverBook,
    setView, setModal, toast,
  } = useApp()
  const [query, setQuery] = useState('')
  const [copyingId, setCopyingId] = useState('')
  const [copiedIds, setCopiedIds] = useState(() => new Set())

  useEffect(() => {
    const timer = setTimeout(() => loadDiscover(query), 260)
    return () => clearTimeout(timer)
  }, [query, loadDiscover])

  const ownedVideoIds = useMemo(
    () => new Set(data.books.map((book) => book.videoId).filter(Boolean)),
    [data.books],
  )
  const publicCount = data.books.filter((book) => book.isPublic).length

  const copy = async (book) => {
    setCopyingId(book.id)
    const copied = await copyDiscoverBook(book)
    if (copied) setCopiedIds((previous) => new Set([...previous, book.id]))
    setCopyingId('')
  }

  return (
    <div className="view discover-view">
      <header className="view-header">
        <div className="view-heading">
          <h1>Discover</h1>
          <p>Books other listeners have shared. Copy any of them onto your own shelf.</p>
        </div>
        <div className="header-tools">
          <label className="search-box">
            <Search size={17} />
            <input
              value={query}
              onChange={(event) => setQuery(event.target.value)}
              placeholder="Search shared books…"
            />
            {query && <button onClick={() => setQuery('')} aria-label="Clear search">×</button>}
          </label>
          <button className="button button-subtle" onClick={() => setView('library')}>My shelf</button>
        </div>
      </header>

      <div className="discover-note">
        <Compass size={17} />
        <span>
          {publicCount
            ? `${publicCount} of your books are visible here. Sharing never moves them out of your shelf.`
            : 'Want to share one of yours? Open it from your shelf and switch on “Share in Discover”.'}
        </span>
        {!publicCount && (
          <button className="button button-subtle" onClick={() => setModal({ type: 'add' })}>Add a book</button>
        )}
      </div>

      {discoverLoading ? (
        <div className="discover-status"><Loader2 size={20} className="spin" /> Looking through shared shelves…</div>
      ) : discoverBooks.length === 0 ? (
        <div className="empty-state">
          <div className="empty-icon"><Sparkles size={34} /></div>
          <h2>Nothing shared yet</h2>
          <p>
            {query
              ? 'No shared books match that search. Try another title, author or tag.'
              : 'Once someone switches a book to public, it will show up here for you to copy.'}
          </p>
          <button className="button button-primary" onClick={() => setView('library')}>
            <Compass size={16} /> Back to my shelf
          </button>
        </div>
      ) : (
        <div className="book-grid discover-grid">
          {discoverBooks.map((book) => {
            const already = copiedIds.has(book.id) || ownedVideoIds.has(book.videoId)
            return (
              <article key={`${book.ownerToken}-${book.id}`} className="book-card discover-card">
                <div className="discover-art">
                  <Cover book={book} className="cover-card" />
                  <span className="discover-shared"><Globe2 size={13} /></span>
                </div>
                <div className="card-body">
                  <button
                    className="card-title"
                    onClick={() => toast(`Shared by ${book.ownerName || 'a listener'}`)}
                    title={book.title}
                  >{book.title}</button>
                  <p className="card-author">{book.author || 'Unknown narrator'}</p>
                  <div className="discover-owner">Shared by {book.ownerName || 'a listener'}</div>
                  {book.description && <p className="discover-description">{book.description}</p>}
                  {(book.collections || []).length > 0 && (
                    <div className="card-collections">
                      {book.collections.slice(0, 2).map((collection) => <span key={collection}>{collection}</span>)}
                    </div>
                  )}
                  <div className="card-progress-label">
                    <span>{book.duration ? formatDuration(book.duration) : 'Length unknown'}</span>
                  </div>
                  <button
                    className={`button ${already ? 'button-subtle' : 'button-primary'} discover-copy`}
                    disabled={already || copyingId === book.id}
                    onClick={() => copy(book)}
                  >
                    {copyingId === book.id
                      ? <Loader2 size={15} className="spin" />
                      : already
                        ? <Check size={15} />
                        : <Plus size={15} />}
                    {already ? 'On your shelf' : 'Add to my shelf'}
                  </button>
                </div>
              </article>
            )
          })}
        </div>
      )}
    </div>
  )
}
