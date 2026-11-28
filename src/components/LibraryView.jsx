import React, { useMemo } from 'react'
import { ArrowRight, Grid2X2, Headphones, List, Play, Plus, Search, SlidersHorizontal } from 'lucide-react'
import BookCard from './BookCard'
import Cover from './Cover'
import { useApp } from '../state/AppContext'
import { formatDuration, formatTime, progressOf } from '../lib/utils'

const FILTERS = [
  { id: 'all', label: 'All books' },
  { id: 'progress', label: 'In progress' },
  { id: 'finished', label: 'Finished' },
  { id: 'unstarted', label: 'Not started' },
]

export default function LibraryView() {
  const {
    data, search, setSearch, statusFilter, setStatusFilter, collectionFilter, setCollectionFilter,
    sort, setSort, layout, setLayout, setModal, playBook, currentBook,
  } = useApp()

  const collections = Array.from(new Set(data.books.flatMap((book) => book.collections || []))).filter(Boolean)

  const books = useMemo(() => {
    const query = search.trim().toLowerCase()
    const filtered = data.books.filter((book) => {
      if (collectionFilter !== 'all' && !(book.collections || []).includes(collectionFilter)) return false
      if (statusFilter === 'progress' && (book.finished || !book.position)) return false
      if (statusFilter === 'finished' && !book.finished) return false
      if (statusFilter === 'unstarted' && (book.finished || book.position)) return false
      if (!query) return true
      return [book.title, book.author, book.originalTitle, book.description, ...(book.tags || []), ...(book.collections || [])]
        .join(' ')
        .toLowerCase()
        .includes(query)
    })
    const sorted = [...filtered]
    if (sort === 'recent') sorted.sort((a, b) => (b.lastPlayedAt || b.addedAt || 0) - (a.lastPlayedAt || a.addedAt || 0))
    if (sort === 'added') sorted.sort((a, b) => (b.addedAt || 0) - (a.addedAt || 0))
    if (sort === 'title') sorted.sort((a, b) => a.title.localeCompare(b.title))
    if (sort === 'progress') sorted.sort((a, b) => progressOf(b) - progressOf(a))
    if (sort === 'author') sorted.sort((a, b) => (a.author || '').localeCompare(b.author || ''))
    return sorted
  }, [data.books, search, statusFilter, collectionFilter, sort])

  const continueBook = currentBook && currentBook.position > 0 && !currentBook.finished
    ? currentBook
    : [...data.books]
        .filter((book) => book.position > 0 && !book.finished)
        .sort((a, b) => (b.lastPlayedAt || 0) - (a.lastPlayedAt || 0))[0]

  return (
    <div className="view library-view">
      <header className="view-header">
        <div className="view-heading">
          <h1>Your library</h1>
          <p>{data.books.length} audiobook{data.books.length === 1 ? '' : 's'} · {formatDuration(data.books.reduce((sum, book) => sum + (book.duration || 0), 0))} of narration</p>
        </div>
        <div className="header-tools">
          <label className="search-box">
            <Search size={17} />
            <input value={search} onChange={(event) => setSearch(event.target.value)} placeholder="Search shelf…" />
            {search && <button onClick={() => setSearch('')} aria-label="Clear search">×</button>}
          </label>
          <label className="select-wrap">
            <SlidersHorizontal size={15} />
            <select value={sort} onChange={(event) => setSort(event.target.value)} aria-label="Sort books">
              <option value="recent">Recently played</option>
              <option value="added">Recently added</option>
              <option value="title">Title A–Z</option>
              <option value="author">Author A–Z</option>
              <option value="progress">Progress</option>
            </select>
          </label>
          <div className="layout-toggle">
            <button className={layout === 'grid' ? 'active' : ''} onClick={() => setLayout('grid')} aria-label="Grid view"><Grid2X2 size={16} /></button>
            <button className={layout === 'list' ? 'active' : ''} onClick={() => setLayout('list')} aria-label="List view"><List size={17} /></button>
          </div>
        </div>
      </header>

      <div className="filter-row">
        <div className="filter-chips">
          {FILTERS.map((filter) => (
            <button
              key={filter.id}
              className={statusFilter === filter.id ? 'active' : ''}
              onClick={() => setStatusFilter(filter.id)}
            >{filter.label}</button>
          ))}
        </div>
        {collections.length > 0 && (
          <label className="select-wrap collection-select">
            <select value={collectionFilter} onChange={(event) => setCollectionFilter(event.target.value)} aria-label="Filter collection">
              <option value="all">All collections</option>
              {collections.map((collection) => <option key={collection} value={collection}>{collection}</option>)}
            </select>
          </label>
        )}
      </div>

      {continueBook && statusFilter === 'all' && collectionFilter === 'all' && !search && (
        <section className="continue-strip">
          <button className="continue-art" onClick={() => playBook(continueBook)} aria-label={`Continue ${continueBook.title}`}>
            <Cover book={continueBook} className="cover-continue" />
            <span className="card-play"><Play size={18} fill="currentColor" /></span>
          </button>
          <div className="continue-info">
            <span className="eyebrow">Continue listening</span>
            <h2>{continueBook.title}</h2>
            <p>{continueBook.author} · Pick up at {formatTime(continueBook.position)} with a 1-minute recap</p>
            <div className="progress-track"><span style={{ width: `${progressOf(continueBook) * 100}%` }} /></div>
          </div>
          <button className="button button-primary continue-button" onClick={() => playBook(continueBook)}>
            Resume <ArrowRight size={16} />
          </button>
        </section>
      )}

      {data.books.length === 0 ? (
        <div className="empty-state">
          <div className="empty-icon"><Headphones size={38} /></div>
          <h2>A quiet place for your audiobooks</h2>
          <p>Paste a YouTube narration, give it a name and a cover, and Aureilius keeps your place for you.</p>
          <button className="button button-primary" onClick={() => setModal({ type: 'add' })}>
            <Plus size={17} /> Add your first audiobook
          </button>
        </div>
      ) : books.length === 0 ? (
        <div className="empty-state empty-compact">
          <Search size={28} />
          <h2>Nothing here yet</h2>
          <p>Try another search or filter.</p>
        </div>
      ) : (
        <div className={`book-grid ${layout === 'list' ? 'book-list' : ''}`}>
          {books.map((book) => <BookCard key={book.id} book={book} layout={layout} />)}
        </div>
      )}
    </div>
  )
}
