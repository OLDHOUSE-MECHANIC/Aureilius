async function request(url, options = {}) {
  const response = await fetch(url, {
    ...options,
    headers: options.body ? { 'Content-Type': 'application/json', ...(options.headers || {}) } : options.headers,
  })
  const contentType = response.headers.get('content-type') || ''
  const data = contentType.includes('application/json') ? await response.json() : await response.text()
  if (!response.ok) throw new Error(data?.error || data || `Request failed (${response.status})`)
  return data
}

export const api = request

export const resolveVideo = (url) => request(`/api/resolve?url=${encodeURIComponent(url)}`)

export const resolveVideoQuick = (url) => request(`/api/resolve?quick=1&url=${encodeURIComponent(url)}`)

export const fetchCaptions = (videoId, lang = 'en') =>
  request(`/api/captions?videoId=${encodeURIComponent(videoId)}&lang=${encodeURIComponent(lang)}`)

export const getLibrary = () => request('/api/library')

export const putLibrary = (library) =>
  request('/api/library', { method: 'PUT', body: JSON.stringify(library) })
