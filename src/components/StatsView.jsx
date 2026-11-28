import React, { useMemo } from 'react'
import { BookCheck, Clock3, Flame, Headphones, TrendingUp } from 'lucide-react'
import { useApp } from '../state/AppContext'
import { dayKey, formatDuration } from '../lib/utils'

const WEEKDAYS = ['Sun', 'Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat']

export default function StatsView() {
  const { data, setView } = useApp()
  const totalListened = Object.values(data.listeningLog || {}).reduce((sum, value) => sum + value, 0)
  const finished = data.books.filter((book) => book.finished).length
  const inProgress = data.books.filter((book) => book.position > 0 && !book.finished).length

  const week = useMemo(() => {
    const days = []
    for (let offset = 6; offset >= 0; offset -= 1) {
      const date = new Date()
      date.setDate(date.getDate() - offset)
      const key = dayKey(date)
      days.push({ key, label: WEEKDAYS[date.getDay()], seconds: data.listeningLog?.[key] || 0 })
    }
    return days
  }, [data.listeningLog])

  const maxSeconds = Math.max(60, ...week.map((day) => day.seconds))
  const streak = useMemo(() => {
    let count = 0
    for (let offset = 0; offset < 400; offset += 1) {
      const date = new Date()
      date.setDate(date.getDate() - offset)
      if ((data.listeningLog?.[dayKey(date)] || 0) > 0) count += 1
      else if (offset > 0) break
    }
    return count
  }, [data.listeningLog])

  const collections = useMemo(() => {
    const counts = {}
    data.books.forEach((book) => (book.collections || []).forEach((collection) => {
      counts[collection] = (counts[collection] || 0) + 1
    }))
    return Object.entries(counts).sort((a, b) => b[1] - a[1]).slice(0, 6)
  }, [data.books])

  const completion = data.books.length ? Math.round((finished / data.books.length) * 100) : 0

  return (
    <div className="view stats-view">
      <header className="view-header">
        <div className="view-heading"><h1>Listening, at a glance</h1><p>A quiet record of where your time goes.</p></div>
      </header>

      <div className="stat-grid">
        <div className="stat-card"><Clock3 size={19} /><span>Total listened</span><strong>{formatDuration(totalListened)}</strong></div>
        <div className="stat-card"><BookCheck size={19} /><span>Finished</span><strong>{finished}</strong></div>
        <div className="stat-card"><Headphones size={19} /><span>In progress</span><strong>{inProgress}</strong></div>
        <div className="stat-card"><Flame size={19} /><span>Day streak</span><strong>{streak} day{streak === 1 ? '' : 's'}</strong></div>
      </div>

      <div className="stats-panels">
        <section className="stats-card">
          <div className="stats-card-head"><div><h2>This week</h2><p>Minutes spent listening</p></div><TrendingUp size={18} /></div>
          <div className="week-chart">
            {week.map((day) => (
              <div key={day.key} className="week-bar-wrap">
                <div className="week-bar" style={{ height: `${Math.max(3, (day.seconds / maxSeconds) * 100)}%` }} title={formatDuration(day.seconds)} />
                <span>{day.label}</span>
              </div>
            ))}
          </div>
        </section>
        <section className="stats-card completion-card">
          <div className="stats-card-head"><div><h2>Shelf completion</h2><p>{finished} of {data.books.length} books</p></div></div>
          <div className="completion-ring" style={{ '--completion': `${completion}%` }}>
            <div><strong>{completion}%</strong><span>finished</span></div>
          </div>
        </section>
      </div>

      <section className="stats-card collections-card">
        <div className="stats-card-head"><div><h2>Your collections</h2><p>Where your shelf is concentrated</p></div></div>
        {collections.length ? (
          <div className="collection-bars">
            {collections.map(([name, count]) => (
              <div key={name} className="collection-bar">
                <span>{name}</span>
                <div><i style={{ width: `${(count / data.books.length) * 100}%` }} /></div>
                <em>{count}</em>
              </div>
            ))}
          </div>
        ) : (
          <p className="muted">Add collections to books to see them here.</p>
        )}
      </section>

      {!data.books.length && (
        <button className="button button-primary" onClick={() => setView('library')}>Go to your library</button>
      )}
    </div>
  )
}
