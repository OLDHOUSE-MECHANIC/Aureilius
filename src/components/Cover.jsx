import React, { useState } from 'react'
import { initials, coverGradient, youtubeThumb } from '../lib/utils'

export default function Cover({ book, className = '', showMonogram = true }) {
  const [failed, setFailed] = useState(false)
  const seed = book?.coverSeed || book?.title || book?.videoId || 'Aureilius'
  const src = book?.cover || (book?.videoId ? youtubeThumb(book.videoId, 'mqdefault') : null)

  return (
    <div className={`cover ${className}`} style={{ background: coverGradient(seed) }}>
      {showMonogram && <span className="cover-monogram" aria-hidden="true">{initials(book?.title || 'A')}</span>}
      {src && !failed && (
        <img
          src={src}
          alt=""
          loading="lazy"
          onError={() => setFailed(true)}
          onLoad={(event) => {
            if (event.currentTarget.naturalWidth < 40) setFailed(true)
          }}
        />
      )}
    </div>
  )
}
