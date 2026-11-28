const SHELF_HEADER = 'X-Aureilius-Token'

function shelfHeaders(token) {
  return token ? { [SHELF_HEADER]: token } : {}
}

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

export const getLibrary = (token) => request('/api/library', { headers: shelfHeaders(token) })

export const putLibrary = (library, token) =>
  request('/api/library', {
    method: 'PUT',
    headers: shelfHeaders(token),
    body: JSON.stringify(library),
  })

export const claimLegacyLibrary = (token, displayName = '') =>
  request('/api/shelf/claim', {
    method: 'POST',
    headers: shelfHeaders(token),
    body: JSON.stringify({ displayName }),
  })

export const updateShelfName = (displayName, token) =>
  request('/api/shelf', {
    method: 'PATCH',
    headers: shelfHeaders(token),
    body: JSON.stringify({ displayName }),
  })

export const setBookPublic = (bookId, isPublic, token) =>
  request(`/api/books/${encodeURIComponent(bookId)}/visibility`, {
    method: 'POST',
    headers: shelfHeaders(token),
    body: JSON.stringify({ isPublic }),
  })

export const deleteBookApi = (bookId, token) =>
  request(`/api/books/${encodeURIComponent(bookId)}`, {
    method: 'DELETE',
    headers: shelfHeaders(token),
  })

export const getDiscoverBooks = (query = '', token) =>
  request(`/api/discover?query=${encodeURIComponent(query)}`, { headers: shelfHeaders(token) })

export const copyDiscoverBook = (bookId, token, sourceToken = '') =>
  request('/api/discover/copy', {
    method: 'POST',
    headers: shelfHeaders(token),
    body: JSON.stringify({ bookId, sourceToken }),
  })
