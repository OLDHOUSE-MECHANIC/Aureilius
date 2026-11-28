import React, { useEffect, useMemo, useRef, useState } from 'react'
import {
  ArrowDown, ArrowUp, Captions, Clock3, Captions as CaptionsIcon, ListMusic,
  Loader2, MapPin, MessageSquarePlus, Minus, Plus, Search, StickyNote, Trash2,
} from 'lucide-react'
import { useApp } from '../state/AppContext'
import { formatTime } from '../lib/utils'

const TABS = [
  { id: 'transcript', label: 'Transcript', icon: Captions },
  { id: 'notes', label: 'Notes', icon: StickyNote },
  { id: 'chapters', label: 'Chapters', icon: MapPin },
  { id: 'queue', label: 'Queue', icon: ListMusic },
]

function TranscriptView() {
  const {
    captionState, captionLang, setCaptionLang, activeCueIndex, currentTime, seek,
    settings, setSetting, transcriptOpen, sidePanel,
  } = useApp()
  const [query, setQuery] = useState('')
  const containerRef = useRef(null)
  const activeRef = useRef(null)

  const cues = captionState.cues
  const visible = useMemo(() => {
    if (!query.trim()) return cues
    const needle = query.trim().toLowerCase()
    return cues.filter((cue) => cue.text.toLowerCase().includes(needle))
  }, [cues, query])

  useEffect(() => {
    if (!settings.followTranscript || query || !transcriptOpen || sidePanel !== 'transcript') return
    const container = containerRef.current
    const element = activeRef.current
    if (!container || !element) return
    const target = element.offsetTop - container.clientHeight / 2 + element.clientHeight / 2
    container.scrollTo({ top: Math.max(0, target), behavior: 'smooth' })
  }, [activeCueIndex, settings.followTranscript, query, transcriptOpen, sidePanel])

  return (
    <div className="panel-view">
      <div className="panel-tools">
        <label className="mini-search">
          <Search size={14} />
          <input value={query} onChange={(event) => setQuery(event.target.value)} placeholder="Find in transcript" />
        </label>
        <div className="panel-tool-row">
          {captionState.langs.length > 1 && (
            <select value={captionState.lang || captionLang} onChange={(event) => setCaptionLang(event.target.value)} aria-label="Subtitle language">
              {captionState.langs.map((lang) => (
                <option key={lang.code} value={lang.code}>{lang.code}{lang.source === 'auto' ? ' · auto' : ''}</option>
              ))}
            </select>
          )}
          <button
            className={settings.followTranscript ? 'active' : ''}
            onClick={() => setSetting('followTranscript', !settings.followTranscript)}
            title="Follow along"
          ><span className="follow-dot" /> Follow</button>
          <div className="font-stepper">
            <button onClick={() => setSetting('transcriptFont', Math.max(13, (settings.transcriptFont || 16) - 1))} aria-label="Smaller text"><Minus size={14} /></button>
            <span>{settings.transcriptFont || 16}</span>
            <button onClick={() => setSetting('transcriptFont', Math.min(24, (settings.transcriptFont || 16) + 1))} aria-label="Larger text"><Plus size={14} /></button>
          </div>
        </div>
        {captionState.lang && <p className="caption-source">{captionState.source === 'auto' ? 'Auto-generated captions' : 'Creator captions'} · {captionState.lang}</p>}
      </div>

      <div className="transcript-list" ref={containerRef} style={{ '--transcript-font': `${settings.transcriptFont || 16}px` }}>
        {captionState.loading && (
          <div className="panel-placeholder"><Loader2 className="spin" size={20} /><span>Finding subtitles…</span></div>
        )}
        {!captionState.loading && captionState.error && (
          <div className="panel-placeholder">
            <CaptionsIcon size={22} />
            <strong>No transcript available</strong>
            <span>{captionState.error}</span>
          </div>
        )}
        {!captionState.loading && !captionState.error && !visible.length && (
          <div className="panel-placeholder"><CaptionsIcon size={22} /><span>{query ? 'No matching lines.' : 'This narration has no captions yet.'}</span></div>
        )}
        {visible.map((cue, index) => {
          const isActive = !query && index === activeCueIndex
          const isPast = !query && cue.start < currentTime
          return (
            <button
              key={`${cue.start}-${index}`}
              ref={isActive ? activeRef : null}
              className={`transcript-line ${isActive ? 'active' : ''} ${isPast ? 'past' : ''}`}
              onClick={() => seek(Math.max(0, cue.start - 0.25))}
            >
              <span className="cue-time">{formatTime(cue.start, { compact: true })}</span>
              <span className="cue-text">{cue.text}</span>
            </button>
          )
        })}
      </div>
    </div>
  )
}

function NotesView() {
  const { currentBook, currentTime, addNote, deleteNote, seek } = useApp()
  const [draft, setDraft] = useState('')
  if (!currentBook) return <div className="panel-placeholder"><StickyNote size={22} /><span>Start an audiobook to leave notes.</span></div>
  const notes = [...(currentBook.notes || [])].sort((a, b) => a.time - b.time)
  const submit = () => {
    if (!draft.trim()) return
    addNote(currentBook.id, draft, currentTime)
    setDraft('')
  }
  return (
    <div className="panel-view notes-view">
      <div className="note-composer">
        <div className="note-composer-head"><MessageSquarePlus size={15} /> Note at {formatTime(currentTime)}</div>
        <textarea
          value={draft}
          onChange={(event) => setDraft(event.target.value)}
          onKeyDown={(event) => { if ((event.metaKey || event.ctrlKey) && event.key === 'Enter') submit() }}
          placeholder="A thought, a quote, a reminder…"
          rows={3}
        />
        <button className="button button-primary" onClick={submit} disabled={!draft.trim()}>Save note</button>
      </div>
      <div className="notes-list">
        {!notes.length && <div className="panel-placeholder"><StickyNote size={22} /><span>No notes yet. Your thoughts will live here.</span></div>}
        {notes.map((note) => (
          <div key={note.id} className="note-item">
            <button className="note-time" onClick={() => seek(note.time)}><Clock3 size={13} /> {formatTime(note.time)}</button>
            <p>{note.text}</p>
            <button className="note-delete" onClick={() => deleteNote(currentBook.id, note.id)} aria-label="Delete note"><Trash2 size={14} /></button>
          </div>
        ))}
      </div>
    </div>
  )
}

function ChaptersView() {
  const { currentBook, currentTime, addChapter, deleteChapter, seek, duration } = useApp()
  const [title, setTitle] = useState('')
  if (!currentBook) return <div className="panel-placeholder"><MapPin size={22} /><span>Start an audiobook to mark chapters.</span></div>
  const chapters = [...(currentBook.chapters || [])].sort((a, b) => a.time - b.time)
  const submit = () => {
    addChapter(currentBook.id, title, currentTime)
    setTitle('')
  }
  return (
    <div className="panel-view chapters-view">
      <div className="note-composer">
        <div className="note-composer-head"><MapPin size={15} /> Mark a chapter at {formatTime(currentTime)}</div>
        <input value={title} onChange={(event) => setTitle(event.target.value)} placeholder="Chapter name (optional)" />
        <button className="button button-primary" onClick={submit}>Add chapter</button>
        {duration > 0 && <p className="field-hint">Use “End of chapter” in the sleep timer to stop at the next marker.</p>}
      </div>
      <div className="chapters-list">
        {!chapters.length && <div className="panel-placeholder"><MapPin size={22} /><span>No chapters marked yet.</span></div>}
        {chapters.map((chapter, index) => (
          <div key={chapter.id} className="chapter-item">
            <button className="chapter-main" onClick={() => seek(chapter.time)}>
              <span className="chapter-index">{String(index + 1).padStart(2, '0')}</span>
              <span><strong>{chapter.title}</strong><em>{formatTime(chapter.time)}</em></span>
            </button>
            <button className="note-delete" onClick={() => deleteChapter(currentBook.id, chapter.id)} aria-label="Delete chapter"><Trash2 size={14} /></button>
          </div>
        ))}
      </div>
    </div>
  )
}

function QueueView() {
  const { data, currentId, playBook, removeFromQueue, setQueue } = useApp()
  const books = data.queue.map((id) => data.books.find((book) => book.id === id)).filter(Boolean)
  const move = (index, direction) => {
    const next = [...data.queue]
    const target = index + direction
    if (target < 0 || target >= next.length) return
    ;[next[index], next[target]] = [next[target], next[index]]
    setQueue(next)
  }
  return (
    <div className="panel-view queue-view">
      {!books.length && <div className="panel-placeholder"><ListMusic size={22} /><span>Your queue is empty. Add books from the card menu.</span></div>}
      {books.map((book, index) => (
        <div key={book.id} className="queue-item">
          <button className="queue-main" onClick={() => playBook(book)}>
            <span className={currentId === book.id ? 'queue-cover active' : 'queue-cover'}>{index + 1}</span>
            <span><strong>{book.title}</strong><em>{book.author}</em></span>
          </button>
          <div className="queue-actions">
            <button onClick={() => move(index, -1)} aria-label="Move up"><ArrowUp size={14} /></button>
            <button onClick={() => move(index, 1)} aria-label="Move down"><ArrowDown size={14} /></button>
            <button onClick={() => removeFromQueue(book.id)} aria-label="Remove"><Trash2 size={14} /></button>
          </div>
        </div>
      ))}
      {books.length > 0 && <button className="button button-ghost queue-clear" onClick={() => setQueue([])}>Clear queue</button>}
    </div>
  )
}

export default function SidePanel({ embedded = false }) {
  const { sidePanel, setSidePanel, transcriptOpen, setTranscriptOpen } = useApp()
  if (!embedded && !transcriptOpen) return null
  return (
    <aside className={`side-panel ${embedded ? 'side-panel-embedded' : ''}`}>
      <div className="panel-tabs">
        {TABS.map(({ id, label, icon: Icon }) => (
          <button key={id} className={sidePanel === id ? 'active' : ''} onClick={() => setSidePanel(id)}>
            <Icon size={15} /> <span>{label}</span>
          </button>
        ))}
        {!embedded && (
          <button className="panel-close" onClick={() => setTranscriptOpen(false)} aria-label="Close panel">×</button>
        )}
      </div>
      {sidePanel === 'transcript' && <TranscriptView />}
      {sidePanel === 'notes' && <NotesView />}
      {sidePanel === 'chapters' && <ChaptersView />}
      {sidePanel === 'queue' && <QueueView />}
    </aside>
  )
}
