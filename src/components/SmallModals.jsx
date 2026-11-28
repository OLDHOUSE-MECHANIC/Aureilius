import React, { useState } from 'react'
import { MessageSquarePlus } from 'lucide-react'
import Modal from './Modal'
import { useApp } from '../state/AppContext'
import { formatTime, SHORTCUTS } from '../lib/utils'

export function ShortcutsModal() {
  const { shortcutsOpen, setShortcutsOpen } = useApp()
  if (!shortcutsOpen) return null
  return (
    <Modal title="Keyboard shortcuts" subtitle="Listen without reaching for the mouse." onClose={() => setShortcutsOpen(false)} size="small">
      <div className="shortcut-list">
        {SHORTCUTS.map(([keys, label]) => (
          <div key={keys}><kbd>{keys}</kbd><span>{label}</span></div>
        ))}
      </div>
    </Modal>
  )
}

export function NoteModal() {
  const { modal, setModal, currentBook, currentTime, addNote } = useApp()
  const [text, setText] = useState('')
  if (modal?.type !== 'note') return null
  const close = () => { setText(''); setModal(null) }
  const save = () => {
    if (!currentBook || !text.trim()) return
    addNote(currentBook.id, text, currentTime)
    close()
  }
  return (
    <Modal
      title="Leave a note"
      subtitle={currentBook ? `${currentBook.title} · ${formatTime(currentTime)}` : 'Start a book first.'}
      onClose={close}
      size="small"
      footer={<><button className="button button-ghost" onClick={close}>Cancel</button><button className="button button-primary" onClick={save} disabled={!currentBook || !text.trim()}>Save</button></>}
    >
      <label className="field">
        <span>Your thought</span>
        <textarea
          autoFocus
          rows={4}
          value={text}
          onChange={(event) => setText(event.target.value)}
          onKeyDown={(event) => {
            if ((event.metaKey || event.ctrlKey) && event.key === 'Enter') save()
            if (event.key === 'Escape') close()
          }}
          placeholder="Something worth remembering…"
        />
      </label>
      <p className="field-hint"><MessageSquarePlus size={13} /> Saved at the exact moment you pressed N.</p>
    </Modal>
  )
}
