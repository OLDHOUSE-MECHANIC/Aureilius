import React, { useEffect, useState } from 'react'
import { useApp } from '../state/AppContext'
import { clamp, formatTime } from '../lib/utils'

export default function Scrubber({ className = '' }) {
  const { currentTime, duration, buffered, seek } = useApp()
  const [dragging, setDragging] = useState(false)
  const [draft, setDraft] = useState(0)

  useEffect(() => {
    if (!dragging) setDraft(currentTime)
  }, [currentTime, dragging])

  const value = dragging ? draft : currentTime
  const max = duration || 0
  const fill = max ? clamp((value / max) * 100, 0, 100) : 0
  const buffer = max ? clamp(buffered * 100, 0, 100) : 0

  return (
    <div className={`scrubber ${className}`}>
      <span className="scrubber-time">{formatTime(value)}</span>
      <div className="scrubber-track">
        <div className="scrubber-buffer" style={{ width: `${buffer}%` }} />
        <input
          type="range"
          min="0"
          max={max || 1}
          step="0.5"
          value={clamp(value, 0, max || 1)}
          aria-label="Seek"
          style={{ '--fill': `${fill}%` }}
          onPointerDown={() => { setDraft(currentTime); setDragging(true) }}
          onChange={(event) => setDraft(Number(event.target.value))}
          onPointerUp={(event) => {
            const next = Number(event.currentTarget.value)
            setDragging(false)
            setDraft(next)
            seek(next)
          }}
          onKeyUp={(event) => {
            const next = Number(event.currentTarget.value)
            setDraft(next)
            seek(next)
          }}
        />
      </div>
      <span className="scrubber-time scrubber-total">{formatTime(max)}</span>
    </div>
  )
}
