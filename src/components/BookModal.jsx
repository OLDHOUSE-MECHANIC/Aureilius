import React, { useEffect, useRef, useState } from 'react'
import { Check, Globe2, Image as ImageIcon, Link2, Loader2, Lock, Sparkles, Upload, WandSparkles } from 'lucide-react'
import Modal from './Modal'
import Cover from './Cover'
import { useApp } from '../state/AppContext'
import { resolveVideo, resolveVideoQuick } from '../lib/api'
import { formatDuration, parseVideoId, uid, youtubeThumb } from '../lib/utils'

const COVER_MODES = [
  { id: 'youtube', label: 'YouTube', icon: ImageIcon },
  { id: 'url', label: 'Link', icon: Link2 },
  { id: 'upload', label: 'Upload', icon: Upload },
  { id: 'generated', label: 'Generated', icon: Sparkles },
]

export default function BookModal() {
  const { modal, setModal, data, addBook, updateBook, toast } = useApp()
  const original = modal?.bookId ? data.books.find((book) => book.id === modal.bookId) : null
  const isEdit = Boolean(original)

  const [url, setUrl] = useState(original?.url || '')
  const [title, setTitle] = useState(original?.title || '')
  const [author, setAuthor] = useState(original?.author || '')
  const [description, setDescription] = useState(original?.description || '')
  const [collections, setCollections] = useState((original?.collections || []).join(', '))
  const [tags, setTags] = useState((original?.tags || []).join(', '))
  const [isPublic, setIsPublic] = useState(original ? original.isPublic !== false : true)
  const [coverMode, setCoverMode] = useState(original?.coverMode || (original?.cover ? 'url' : 'youtube'))
  const [coverUrl, setCoverUrl] = useState(original?.coverMode === 'url' ? original?.cover || '' : '')
  const [uploadedCover, setUploadedCover] = useState(original?.coverMode === 'upload' ? original?.cover || '' : '')
  const [coverSeed, setCoverSeed] = useState(original?.coverSeed || uid())
  const [preview, setPreview] = useState(
    original
      ? { title: original.originalTitle || original.title, channel: original.author, duration: original.duration, thumbnail: original.cover }
      : null,
  )
  const [fetching, setFetching] = useState(false)
  const [saving, setSaving] = useState(false)
  const touchedTitle = useRef(isEdit)
  const touchedAuthor = useRef(isEdit)
  const requestRef = useRef(0)

  const videoId = parseVideoId(url)
  const existingCollections = Array.from(
    new Set(data.books.flatMap((book) => book.collections || [])),
  ).filter(Boolean).slice(0, 8)

  const activeCover =
    coverMode === 'youtube'
      ? preview?.thumbnail || (videoId ? youtubeThumb(videoId, 'hqdefault') : null)
      : coverMode === 'url'
        ? coverUrl || null
        : coverMode === 'upload'
          ? uploadedCover || null
          : null

  const fetchMeta = async () => {
    if (!videoId || fetching) return
    const requestId = ++requestRef.current
    setFetching(true)
    const apply = (result) => {
      if (!touchedTitle.current) setTitle(result.title)
      if (!touchedAuthor.current) setAuthor(result.channel)
    }
    try {
      try {
        const quick = await resolveVideoQuick(url)
        if (requestRef.current !== requestId) return
        setPreview(quick)
        apply(quick)
      } catch {}
      const result = await resolveVideo(url)
      if (requestRef.current !== requestId) return
      setPreview(result)
      apply(result)
    } catch (error) {
      if (requestRef.current === requestId && !preview) {
        toast(error.message || 'Could not load that video', 'error')
      }
    } finally {
      if (requestRef.current === requestId) setFetching(false)
    }
  }

  useEffect(() => {
    if (!videoId || preview || fetching) return undefined
    const timer = setTimeout(fetchMeta, 850)
    return () => clearTimeout(timer)
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [videoId, preview, fetching])

  const handleUpload = (event) => {
    const file = event.target.files?.[0]
    if (!file) return
    if (file.size > 8 * 1024 * 1024) {
      toast('Please choose an image smaller than 8 MB', 'error')
      return
    }
    const reader = new FileReader()
    reader.onload = () => {
      setUploadedCover(String(reader.result))
      setCoverMode('upload')
    }
    reader.readAsDataURL(file)
  }

  const save = () => {
    if (!videoId) {
      toast('Paste a valid YouTube link first', 'error')
      return
    }
    if (!title.trim()) {
      toast('Give this audiobook a name', 'error')
      return
    }
    setSaving(true)
    const book = {
      id: original?.id || uid(),
      videoId,
      url: url.trim(),
      title: title.trim(),
      originalTitle: preview?.title || original?.originalTitle || title.trim(),
      author: author.trim() || 'Unknown narrator',
      description: description.trim(),
      collections: collections.split(',').map((item) => item.trim()).filter(Boolean),
      tags: tags.split(',').map((item) => item.trim()).filter(Boolean),
      cover: activeCover || '',
      coverMode,
      coverSeed,
      duration: preview?.duration || original?.duration || 0,
      addedAt: original?.addedAt || Date.now(),
      lastPlayedAt: original?.lastPlayedAt || null,
      position: original?.position || 0,
      finished: original?.finished || false,
      finishedAt: original?.finishedAt || null,
      playCount: original?.playCount || 0,
      notes: original?.notes || [],
      chapters: original?.chapters || [],
      rating: original?.rating || 0,
      isPublic,
    }
    if (isEdit) updateBook(book.id, book)
    else addBook(book)
    setSaving(false)
    setModal(null)
  }

  return (
    <Modal
      title={isEdit ? 'Edit audiobook' : 'Add an audiobook'}
      subtitle={isEdit ? 'Update the details on your shelf.' : 'Paste a YouTube narration and make it yours.'}
      onClose={() => setModal(null)}
      size="large"
      footer={
        <>
          <button className="button button-ghost" onClick={() => setModal(null)}>Cancel</button>
          <button className="button button-primary" onClick={save} disabled={saving}>
            <Check size={16} /> {isEdit ? 'Save changes' : 'Add to shelf'}
          </button>
        </>
      }
    >
      <div className="form-grid">
        <div className="form-main">
          <label className="field">
            <span>YouTube link</span>
            <div className="input-with-action">
              <input
                value={url}
                onChange={(event) => setUrl(event.target.value)}
                placeholder="https://www.youtube.com/watch?v=…"
                spellCheck={false}
              />
              <button className="button button-subtle" onClick={fetchMeta} disabled={!videoId || fetching}>
                {fetching ? <Loader2 size={16} className="spin" /> : <WandSparkles size={16} />} Fetch
              </button>
            </div>
          </label>

          {preview && (
            <div className="link-preview">
              <img src={preview.thumbnail || youtubeThumb(videoId, 'mqdefault')} alt="" />
              <div>
                <strong>{preview.title}</strong>
                <span>{preview.channel}{preview.duration ? ` · ${formatDuration(preview.duration)}` : ''}</span>
              </div>
              <Check size={16} className="preview-check" />
            </div>
          )}

          <div className="two-columns">
            <label className="field">
              <span>Name</span>
              <input
                value={title}
                onChange={(event) => { touchedTitle.current = true; setTitle(event.target.value) }}
                placeholder="e.g. The Hobbit"
              />
            </label>
            <label className="field">
              <span>Author / narrator</span>
              <input
                value={author}
                onChange={(event) => { touchedAuthor.current = true; setAuthor(event.target.value) }}
                placeholder="e.g. J. R. R. Tolkien"
              />
            </label>
          </div>

          <label className="field">
            <span>Description <em>optional</em></span>
            <textarea
              value={description}
              onChange={(event) => setDescription(event.target.value)}
              placeholder="A few words about this narration…"
              rows={3}
            />
          </label>

          <label className="form-share">
            <span className="form-share-icon">{isPublic ? <Globe2 size={17} /> : <Lock size={17} />}</span>
            <span>
              <strong>Share in Discover</strong>
              <em>{isPublic ? 'Others can see this book and copy it to their shelf.' : 'Only you can see this book.'}</em>
            </span>
            <input
              type="checkbox"
              className="switch"
              checked={isPublic}
              onChange={(event) => setIsPublic(event.target.checked)}
            />
          </label>

          <div className="two-columns">
            <label className="field">
              <span>Collections <em>comma separated</em></span>
              <input value={collections} onChange={(event) => setCollections(event.target.value)} placeholder="Fantasy, Favourites" />
              {existingCollections.length > 0 && (
                <div className="suggestion-chips">
                  {existingCollections.map((collection) => (
                    <button
                      key={collection}
                      type="button"
                      onClick={() => setCollections((current) =>
                        current.split(',').map((item) => item.trim()).includes(collection)
                          ? current
                          : [current, collection].filter(Boolean).join(', '),
                      )}
                    >+ {collection}</button>
                  ))}
                </div>
              )}
            </label>
            <label className="field">
              <span>Tags <em>comma separated</em></span>
              <input value={tags} onChange={(event) => setTags(event.target.value)} placeholder="classic, bedtime" />
            </label>
          </div>
        </div>

        <aside className="form-cover">
          <span className="field-label">Cover</span>
          <div className="cover-editor-preview">
            <Cover
              book={{ title: title || 'A', cover: activeCover, coverSeed, videoId }}
              className="cover-large"
            />
          </div>
          <div className="cover-mode-tabs">
            {COVER_MODES.map(({ id, label, icon: Icon }) => (
              <button
                key={id}
                className={coverMode === id ? 'active' : ''}
                onClick={() => setCoverMode(id)}
                title={label}
              ><Icon size={16} /></button>
            ))}
          </div>
          <p className="cover-mode-label">
            {COVER_MODES.find((mode) => mode.id === coverMode)?.label}
          </p>
          {coverMode === 'url' && (
            <input value={coverUrl} onChange={(event) => setCoverUrl(event.target.value)} placeholder="https://…/cover.jpg" />
          )}
          {coverMode === 'upload' && (
            <label className="upload-button">
              <Upload size={15} /> Choose image
              <input type="file" accept="image/*" onChange={handleUpload} hidden />
            </label>
          )}
          {coverMode === 'generated' && (
            <button className="upload-button" onClick={() => setCoverSeed(uid())}>
              <Sparkles size={15} /> Shuffle cover
            </button>
          )}
          {coverMode === 'youtube' && <p className="field-hint">Uses the video thumbnail automatically.</p>}
        </aside>
      </div>
    </Modal>
  )
}
