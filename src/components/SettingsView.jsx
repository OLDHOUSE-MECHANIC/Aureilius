import React, { useRef } from 'react'
import { Download, Info, Keyboard, RotateCcw, Trash2, Upload } from 'lucide-react'
import { useApp } from '../state/AppContext'
import { dayKey, SLEEP_OPTIONS } from '../lib/utils'

function Toggle({ checked, onChange, label, hint }) {
  return (
    <label className="setting-row">
      <div><strong>{label}</strong>{hint && <span>{hint}</span>}</div>
      <input type="checkbox" className="switch" checked={checked} onChange={(event) => onChange(event.target.checked)} />
    </label>
  )
}

export default function SettingsView() {
  const { data, settings, setSetting, setRate, importLibrary, clearLibrary, toast, setShortcutsOpen } = useApp()
  const fileRef = useRef(null)

  const exportLibrary = () => {
    const blob = new Blob([JSON.stringify(data, null, 2)], { type: 'application/json' })
    const url = URL.createObjectURL(blob)
    const anchor = document.createElement('a')
    anchor.href = url
    anchor.download = `aureilius-library-${dayKey()}.json`
    anchor.click()
    URL.revokeObjectURL(url)
    toast('Library exported', 'success')
  }

  const importFile = (event) => {
    const file = event.target.files?.[0]
    if (!file) return
    const reader = new FileReader()
    reader.onload = () => {
      try { importLibrary(JSON.parse(String(reader.result))) }
      catch { toast('That file could not be read', 'error') }
    }
    reader.readAsText(file)
    event.target.value = ''
  }

  return (
    <div className="view settings-view">
      <header className="view-header">
        <div className="view-heading"><h1>Settings</h1><p>Make the listening experience yours.</p></div>
      </header>

      <section className="settings-section">
        <h2>Playback</h2>
        <div className="settings-card">
          <label className="setting-row">
            <div><strong>Audio engine</strong><span>How Aureilius reaches the narration. Direct audio hides the video completely.</span></div>
            <select value={settings.engine || 'stream'} onChange={(event) => setSetting('engine', event.target.value)}>
              <option value="stream">Direct audio only</option>
              <option value="embed">YouTube fallback</option>
            </select>
          </label>
          <label className="setting-row">
            <div><strong>Audio format</strong><span>Auto picks the best codec your browser can decode.</span></div>
            <select value={settings.audioFormat || 'auto'} onChange={(event) => setSetting('audioFormat', event.target.value)}>
              <option value="auto">Auto (recommended)</option>
              <option value="opus">Opus · smaller, crisp</option>
              <option value="m4a">M4A · widest support</option>
            </select>
          </label>
          <label className="setting-row">
            <div><strong>Default speed</strong><span>Applies when a book starts.</span></div>
            <select value={settings.playbackRate || 1} onChange={(event) => setRate(Number(event.target.value))}>
              {[0.5, 0.75, 1, 1.25, 1.5, 1.75, 2, 2.5, 3].map((speed) => <option key={speed} value={speed}>{speed}×</option>)}
            </select>
          </label>
          <label className="setting-row">
            <div><strong>Recap length</strong><span>How far back we start when you resume.</span></div>
            <select value={settings.recapSeconds ?? 60} onChange={(event) => setSetting('recapSeconds', Number(event.target.value))}>
              {[0, 15, 30, 60, 90, 120, 180].map((seconds) => (
                <option key={seconds} value={seconds}>{seconds ? `${seconds} seconds` : 'Start exactly where I left off'}</option>
              ))}
            </select>
          </label>
          <Toggle checked={Boolean(settings.autoplayNext)} onChange={(value) => setSetting('autoplayNext', value)} label="Autoplay next book" hint="Keep the story going when one finishes." />
          <label className="setting-row">
            <div><strong>Default sleep timer</strong><span>Used as the starting point in the sleep menu.</span></div>
            <select value={settings.sleepMinutes ?? 30} onChange={(event) => setSetting('sleepMinutes', Number(event.target.value))}>
              {SLEEP_OPTIONS.filter((option) => option.value > 0).map((option) => <option key={option.value} value={option.value}>{option.label}</option>)}
            </select>
          </label>
        </div>
      </section>

      <section className="settings-section">
        <h2>Transcript</h2>
        <div className="settings-card">
          <Toggle checked={Boolean(settings.followTranscript)} onChange={(value) => setSetting('followTranscript', value)} label="Follow along" hint="Keep the spoken line in view as it plays." />
          <Toggle checked={Boolean(settings.showTranscript)} onChange={(value) => setSetting('showTranscript', value)} label="Show text panel on desktop" hint="Hide it for a cleaner, wider shelf." />
          <label className="setting-row">
            <div><strong>Text size</strong><span>{settings.transcriptFont || 16}px</span></div>
            <input type="range" min="13" max="24" value={settings.transcriptFont || 16} onChange={(event) => setSetting('transcriptFont', Number(event.target.value))} style={{ '--fill': `${(((settings.transcriptFont || 16) - 13) / 11) * 100}%` }} />
          </label>
        </div>
      </section>

      <section className="settings-section">
        <h2>Library data</h2>
        <div className="settings-card">
          <div className="setting-row">
            <div><strong>Backup your shelf</strong><span>Download every book, note and chapter as JSON.</span></div>
            <button className="button button-subtle" onClick={exportLibrary}><Download size={15} /> Export</button>
          </div>
          <div className="setting-row">
            <div><strong>Restore a shelf</strong><span>Merge another Aureilius library into this one.</span></div>
            <button className="button button-subtle" onClick={() => fileRef.current?.click()}><Upload size={15} /> Import</button>
            <input ref={fileRef} type="file" accept="application/json,.json" hidden onChange={importFile} />
          </div>
          <div className="setting-row">
            <div><strong>Clear shelf</strong><span>Remove all books and listening history. Your settings stay.</span></div>
            <button className="button button-danger-ghost" onClick={() => {
              if (window.confirm('Clear your entire shelf? This cannot be undone.')) clearLibrary()
            }}><Trash2 size={15} /> Clear</button>
          </div>
        </div>
      </section>

      <section className="settings-section">
        <h2>Shortcuts & about</h2>
        <div className="settings-card">
          <button className="setting-row setting-button" onClick={() => setShortcutsOpen(true)}>
            <div><strong>Keyboard shortcuts</strong><span>Space, J/K/L, T, N and more.</span></div>
            <Keyboard size={18} />
          </button>
          <div className="setting-row about-row">
            <div><strong>Aureilius 1.0</strong><span>A small, calm home for narrated books.</span></div>
            <Info size={18} />
          </div>
        </div>
        <p className="settings-footnote">
          <RotateCcw size={13} /> Progress is saved automatically. When you return, playback starts one minute before where you stopped — skip the recap with one tap.
        </p>
      </section>
    </div>
  )
}
