import React from 'react'
import { Check, Moon, TimerReset } from 'lucide-react'
import { useApp } from '../state/AppContext'
import { SLEEP_OPTIONS, SPEEDS, formatTime } from '../lib/utils'

export function SpeedMenu() {
  const { speedMenuOpen, setSpeedMenuOpen, settings, setRate } = useApp()
  if (!speedMenuOpen) return null
  return (
    <>
      <div className="menu-scrim fixed" onClick={() => setSpeedMenuOpen(false)} />
      <div className="popover speed-popover">
        <div className="popover-title">Playback speed</div>
        <div className="speed-grid">
          {SPEEDS.map((speed) => (
            <button
              key={speed}
              className={Math.abs((settings.playbackRate || 1) - speed) < 0.01 ? 'active' : ''}
              onClick={() => { setRate(speed); setSpeedMenuOpen(false) }}
            >{speed}×</button>
          ))}
        </div>
        <p className="popover-hint">Tip: use [ and ] to nudge the speed.</p>
      </div>
    </>
  )
}

export function SleepMenu() {
  const { sleepMenuOpen, setSleepMenuOpen, sleepRemaining, sleepUntil, setSleep } = useApp()
  if (!sleepMenuOpen) return null
  return (
    <>
      <div className="menu-scrim fixed" onClick={() => setSleepMenuOpen(false)} />
      <div className="popover sleep-popover">
        <div className="popover-title">
          <Moon size={15} /> Sleep timer
        </div>
        {sleepUntil && (
          <div className="sleep-active">
            <TimerReset size={16} />
            <span>Stopping in {formatTime(Math.ceil(sleepRemaining / 1000))}</span>
            <button onClick={() => setSleep(0)}>Cancel</button>
          </div>
        )}
        <div className="sleep-options">
          {SLEEP_OPTIONS.map((option) => (
            <button key={option.value} onClick={() => setSleep(option.value)}>
              <span>{option.label}</span>
              {!sleepUntil && option.value === 0 && <Check size={14} />}
            </button>
          ))}
        </div>
      </div>
    </>
  )
}
