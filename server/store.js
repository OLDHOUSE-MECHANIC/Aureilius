import { randomUUID } from 'node:crypto'
import pg from 'pg'
import {
  defaultLibrary,
  deleteBookFromJson,
  readLegacyLibrary,
  writeLibrary,
} from './lib.js'

const { Pool } = pg
const DATABASE_URL = process.env.DATABASE_URL
const LEGACY_TOKEN = '__legacy__'
const PUBLIC_FIELDS = [
  'videoId', 'url', 'title', 'originalTitle', 'author', 'description',
  'collections', 'tags', 'cover', 'coverMode', 'coverSeed', 'duration', 'rating', 'addedAt',
]

let pool = null
let dbReady = null

const fail = (status, message) => Object.assign(new Error(message), { status })

export function isValidShelfToken(raw) {
  const token = String(raw || '').trim()
  return token === LEGACY_TOKEN || /^[a-z0-9-]{8,120}$/i.test(token)
}

function cleanToken(raw, { allowMissing = false } = {}) {
  const token = String(raw || '').trim()
  if (!token && allowMissing) return LEGACY_TOKEN
  if (!isValidShelfToken(token)) throw fail(400, 'That shelf code is not valid.')
  return token
}

function pickFields(source = {}, fields = PUBLIC_FIELDS) {
  const result = {}
  for (const field of fields) {
    if (source[field] !== undefined && source[field] !== null) result[field] = source[field]
  }
  return result
}

function isBlank(value) {
  return value === undefined || value === null || value === '' ||
    (Array.isArray(value) && value.length === 0)
}

function unionBy(primary = [], secondary = [], keyOf) {
  const seen = new Set()
  return [...primary, ...secondary].filter((item) => {
    const key = keyOf(item)
    if (!key || seen.has(key)) return false
    seen.add(key)
    return true
  })
}

// Books are merged per id instead of replacing the whole shelf. A later edit on
// one device wins for personal fields; notes/chapters/collections are unioned so
// an older device cannot quietly erase work saved elsewhere.
function mergeBook(existing, incoming) {
  if (!existing) return { ...incoming, updatedAt: Number(incoming.updatedAt) || Date.now() }
  const existingAt = Number(existing.updatedAt) || 0
  const incomingAt = Number(incoming.updatedAt) || 0
  const incomingNewer = incomingAt >= existingAt
  const newer = incomingNewer ? incoming : existing
  const older = incomingNewer ? existing : incoming
  const merged = { ...older, ...newer }

  for (const field of ['originalTitle', 'description', 'cover', 'coverMode', 'coverSeed', 'author']) {
    if (isBlank(merged[field]) && !isBlank(older[field])) merged[field] = older[field]
  }
  merged.collections = unionBy(newer.collections || [], older.collections || [], (item) => String(item))
  merged.tags = unionBy(newer.tags || [], older.tags || [], (item) => String(item))
  merged.notes = unionBy(newer.notes || [], older.notes || [], (note) => note?.id)
    .sort((a, b) => (a.createdAt || 0) - (b.createdAt || 0))
  merged.chapters = unionBy(newer.chapters || [], older.chapters || [], (chapter) => chapter?.id)
    .sort((a, b) => (a.time || 0) - (b.time || 0))

  for (const field of ['position', 'finished', 'finishedAt', 'lastPlayedAt']) {
    merged[field] = newer[field] !== undefined ? newer[field] : older[field]
  }
  merged.playCount = Math.max(Number(existing.playCount) || 0, Number(incoming.playCount) || 0)
  merged.rating = newer.rating ?? older.rating ?? 0
  merged.isPublic = newer.isPublic !== undefined ? Boolean(newer.isPublic) : Boolean(older.isPublic)
  merged.updatedAt = Math.max(existingAt, incomingAt)
  return merged
}

function normalizeSnapshot(input = {}) {
  const base = defaultLibrary()
  return {
    ...base,
    ...input,
    version: 1,
    settings: { ...base.settings, ...(input.settings || {}) },
    books: Array.isArray(input.books) ? input.books : [],
    queue: Array.isArray(input.queue) ? input.queue.filter((id) => typeof id === 'string') : [],
    listeningLog: input.listeningLog && typeof input.listeningLog === 'object' ? input.listeningLog : {},
  }
}

function getPool() {
  if (!DATABASE_URL) return null
  if (!pool) {
    pool = new Pool({
      connectionString: DATABASE_URL,
      ssl: { rejectUnauthorized: false },
      max: 5,
      connectionTimeoutMillis: 10000,
    })
    pool.on('error', (error) => console.error('[postgres] idle client error:', error.message))
  }
  return pool
}

async function seedLegacyLibrary(client) {
  const marker = await client.query("select 1 from aureilius_meta where key = 'legacy_seeded'")
  if (marker.rowCount) return
  const legacy = await readLegacyLibrary()
  await client.query(
    `insert into aureilius_shelves (token, display_name, settings, listening_log, queue)
     values ($1, $2, $3, $4, $5) on conflict (token) do nothing`,
    [LEGACY_TOKEN, 'Saved Aureilius shelf', JSON.stringify(legacy.settings), JSON.stringify(legacy.listeningLog), JSON.stringify(legacy.queue)],
  )
  for (const book of legacy.books) {
    await client.query(
      `insert into aureilius_books (shelf_token, book_id, data, is_public)
       values ($1, $2, $3, $4) on conflict (shelf_token, book_id) do nothing`,
      [LEGACY_TOKEN, String(book.id), JSON.stringify({ ...book, isPublic: Boolean(book.isPublic) }), Boolean(book.isPublic)],
    )
  }
  await client.query(
    "insert into aureilius_meta (key, value) values ('legacy_seeded', $1) on conflict (key) do nothing",
    [JSON.stringify({ at: Date.now(), books: legacy.books.length })],
  )
}

export async function initStore() {
  if (!DATABASE_URL) return null
  if (!dbReady) {
    dbReady = (async () => {
      const client = await getPool().connect()
      try {
        await client.query(`
          CREATE TABLE IF NOT EXISTS aureilius_shelves (
            token text PRIMARY KEY,
            display_name text NOT NULL DEFAULT '',
            settings jsonb NOT NULL DEFAULT '{}'::jsonb,
            listening_log jsonb NOT NULL DEFAULT '{}'::jsonb,
            queue jsonb NOT NULL DEFAULT '[]'::jsonb,
            created_at timestamptz NOT NULL DEFAULT now(),
            updated_at timestamptz NOT NULL DEFAULT now()
          );
          CREATE TABLE IF NOT EXISTS aureilius_books (
            shelf_token text NOT NULL REFERENCES aureilius_shelves(token) ON DELETE CASCADE,
            book_id text NOT NULL,
            data jsonb NOT NULL,
            is_public boolean NOT NULL DEFAULT false,
            created_at timestamptz NOT NULL DEFAULT now(),
            updated_at timestamptz NOT NULL DEFAULT now(),
            PRIMARY KEY (shelf_token, book_id)
          );
          CREATE INDEX IF NOT EXISTS aureilius_books_public_idx
            ON aureilius_books (is_public, updated_at DESC);
          CREATE TABLE IF NOT EXISTS aureilius_book_deletes (
            shelf_token text NOT NULL,
            book_id text NOT NULL,
            deleted_at timestamptz NOT NULL DEFAULT now(),
            PRIMARY KEY (shelf_token, book_id)
          );
          CREATE TABLE IF NOT EXISTS aureilius_meta (
            key text PRIMARY KEY,
            value jsonb NOT NULL
          );
        `)
        await seedLegacyLibrary(client)
        console.log('[store] Postgres ready')
      } finally {
        client.release()
      }
    })().catch((error) => {
      dbReady = null
      console.error('[store] Postgres init failed:', error.message)
      throw error
    })
  }
  return dbReady
}

async function withClient() {
  if (!DATABASE_URL) return null
  await initStore()
  const client = await getPool().connect()
  return client
}

async function ensureShelf(client, token) {
  await client.query(
    `insert into aureilius_shelves (token) values ($1) on conflict (token) do nothing`,
    [token],
  )
}

export async function getLibraryForToken(rawToken) {
  const token = cleanToken(rawToken, { allowMissing: true })
  if (!DATABASE_URL) {
    const legacy = await readLegacyLibrary()
    return { ...legacy, token, displayName: legacy.displayName || '' }
  }
  const client = await withClient()
  try {
    await ensureShelf(client, token)
    const shelfResult = await client.query('select * from aureilius_shelves where token = $1', [token])
    const shelf = shelfResult.rows[0] || {}
    const booksResult = await client.query(
      'select book_id, data, is_public, updated_at from aureilius_books where shelf_token = $1 order by updated_at desc',
      [token],
    )
    return normalizeSnapshot({
      token,
      displayName: shelf.display_name || '',
      settings: shelf.settings || {},
      listeningLog: shelf.listening_log || {},
      queue: shelf.queue || [],
      books: booksResult.rows.map((row) => ({
        ...(row.data || {}),
        id: row.book_id,
        isPublic: Boolean(row.is_public),
        updatedAt: row.data?.updatedAt || new Date(row.updated_at).getTime(),
      })),
    })
  } finally {
    client.release()
  }
}

export async function saveLibraryForToken(rawToken, input) {
  const token = cleanToken(rawToken, { allowMissing: true })
  const snapshot = normalizeSnapshot(input)
  if (!Array.isArray(input?.books)) throw fail(400, 'Invalid library payload.')
  if (!DATABASE_URL) {
    await writeLibrary(snapshot)
    return { ok: true, saved: snapshot.books.length }
  }
  const client = await withClient()
  try {
    await client.query('begin')
    await ensureShelf(client, token)
    const displayName = input.displayName !== undefined
      ? String(input.displayName).slice(0, 60)
      : null
    await client.query(
      `update aureilius_shelves
         set display_name = coalesce($2, display_name),
             settings = $3,
             listening_log = $4,
             queue = $5,
             updated_at = now()
       where token = $1`,
      [token, displayName, JSON.stringify(snapshot.settings), JSON.stringify(snapshot.listeningLog), JSON.stringify(snapshot.queue)],
    )

    let saved = 0
    for (const book of snapshot.books) {
      const id = String(book?.id || '').slice(0, 200)
      if (!id) continue
      const incoming = { ...book, id }
      const incomingAt = Number(incoming.updatedAt) || Date.now()
      const tombstone = await client.query(
        'select deleted_at from aureilius_book_deletes where shelf_token = $1 and book_id = $2',
        [token, id],
      )
      if (tombstone.rowCount && new Date(tombstone.rows[0].deleted_at).getTime() > incomingAt) continue
      const existingResult = await client.query(
        'select data, is_public, updated_at from aureilius_books where shelf_token = $1 and book_id = $2',
        [token, id],
      )
      const existingRow = existingResult.rows[0]
      const existing = existingRow
        ? {
            ...(existingRow.data || {}),
            id,
            isPublic: Boolean(existingRow.is_public),
            updatedAt: (existingRow.data?.updatedAt) || new Date(existingRow.updated_at).getTime(),
          }
        : null
      const merged = mergeBook(existing, incoming)
      await client.query(
        `insert into aureilius_books (shelf_token, book_id, data, is_public, updated_at)
         values ($1, $2, $3, $4, $5)
         on conflict (shelf_token, book_id)
         do update set data = excluded.data, is_public = excluded.is_public, updated_at = excluded.updated_at`,
        [token, id, JSON.stringify(merged), Boolean(merged.isPublic), new Date(Number(merged.updatedAt) || Date.now()).toISOString()],
      )
      await client.query(
        'delete from aureilius_book_deletes where shelf_token = $1 and book_id = $2',
        [token, id],
      )
      saved += 1
    }
    await client.query('commit')
    return { ok: true, saved }
  } catch (error) {
    await client.query('rollback').catch(() => {})
    throw error
  } finally {
    client.release()
  }
}

export async function claimLegacyBooks(rawToken, displayName = '') {
  const token = cleanToken(rawToken)
  if (!DATABASE_URL) return { ok: true, claimed: 0 }
  const client = await withClient()
  try {
    await client.query('begin')
    await ensureShelf(client, token)
    const count = await client.query('select count(*)::int as count from aureilius_books where shelf_token = $1', [token])
    if (count.rows[0]?.count > 0) {
      await client.query('commit')
      return { ok: true, claimed: 0, reason: 'shelf-not-empty' }
    }
    const lock = await client.query(
      `insert into aureilius_meta (key, value) values ('legacy_claimed_by', $1)
       on conflict (key) do nothing returning key`,
      [JSON.stringify({ token, at: Date.now() })],
    )
    if (!lock.rowCount) {
      await client.query('commit')
      return { ok: true, claimed: 0, reason: 'already-claimed' }
    }
    const legacy = await client.query('select * from aureilius_shelves where token = $1', [LEGACY_TOKEN])
    if (legacy.rowCount) {
      const row = legacy.rows[0]
      await client.query(
        `update aureilius_shelves
            set settings = $2, listening_log = $3, queue = $4,
                display_name = coalesce(case when display_name = '' then null else display_name end, $5),
                updated_at = now()
          where token = $1`,
        [token, JSON.stringify(row.settings || {}), JSON.stringify(row.listening_log || {}), JSON.stringify(row.queue || []), String(displayName || '').slice(0, 60)],
      )
    }
    const legacyBooks = await client.query(
      'select book_id, data, is_public from aureilius_books where shelf_token = $1',
      [LEGACY_TOKEN],
    )
    let claimed = 0
    for (const row of legacyBooks.rows) {
      const data = { ...(row.data || {}), isPublic: Boolean(row.is_public) }
      const inserted = await client.query(
        `insert into aureilius_books (shelf_token, book_id, data, is_public)
         values ($1, $2, $3, $4) on conflict (shelf_token, book_id) do nothing`,
        [token, row.book_id, JSON.stringify(data), Boolean(row.is_public)],
      )
      claimed += inserted.rowCount
    }
    await client.query('commit')
    return { ok: true, claimed }
  } catch (error) {
    await client.query('rollback').catch(() => {})
    throw error
  } finally {
    client.release()
  }
}

export async function setShelfDisplayName(rawToken, name) {
  const token = cleanToken(rawToken)
  const displayName = String(name || '').slice(0, 60)
  if (!DATABASE_URL) {
    const current = await readLegacyLibrary()
    await writeLibrary({ ...current, displayName })
    return { ok: true, displayName }
  }
  const client = await withClient()
  try {
    await ensureShelf(client, token)
    await client.query('update aureilius_shelves set display_name = $2, updated_at = now() where token = $1', [token, displayName])
    return { ok: true, displayName }
  } finally {
    client.release()
  }
}

export async function setBookVisibility(rawToken, rawBookId, isPublic) {
  const token = cleanToken(rawToken)
  const bookId = String(rawBookId || '').slice(0, 200)
  if (!bookId) throw fail(400, 'Invalid book.')
  if (!DATABASE_URL) {
    const current = await readLegacyLibrary()
    await writeLibrary({
      ...current,
      books: current.books.map((book) => book.id === bookId
        ? { ...book, isPublic: Boolean(isPublic), updatedAt: Date.now() }
        : book),
    })
    return { ok: true }
  }
  const client = await withClient()
  try {
    const found = await client.query(
      'select data from aureilius_books where shelf_token = $1 and book_id = $2',
      [token, bookId],
    )
    if (!found.rowCount) throw fail(404, 'That book is no longer on your shelf.')
    const data = { ...(found.rows[0].data || {}), isPublic: Boolean(isPublic), updatedAt: Date.now() }
    await client.query(
      'update aureilius_books set is_public = $3, data = $4, updated_at = now() where shelf_token = $1 and book_id = $2',
      [token, bookId, Boolean(isPublic), JSON.stringify(data)],
    )
    return { ok: true }
  } finally {
    client.release()
  }
}

export async function deleteBookForToken(rawToken, rawBookId) {
  const token = cleanToken(rawToken, { allowMissing: true })
  const bookId = String(rawBookId || '').slice(0, 200)
  if (!bookId) throw fail(400, 'Invalid book.')
  if (!DATABASE_URL) {
    await deleteBookFromJson(bookId)
    return { ok: true }
  }
  const client = await withClient()
  try {
    await client.query('begin')
    await client.query('delete from aureilius_books where shelf_token = $1 and book_id = $2', [token, bookId])
    await client.query(
      `insert into aureilius_book_deletes (shelf_token, book_id, deleted_at)
       values ($1, $2, now())
       on conflict (shelf_token, book_id)
       do update set deleted_at = now()`,
      [token, bookId],
    )
    await client.query('commit')
    return { ok: true }
  } catch (error) {
    await client.query('rollback').catch(() => {})
    throw error
  } finally {
    client.release()
  }
}

export async function discoverBooks(rawToken, query = '', limit = 80) {
  const token = cleanToken(rawToken, { allowMissing: true })
  if (!DATABASE_URL) return []
  const client = await withClient()
  try {
    const term = String(query || '').trim().slice(0, 80)
    const max = Math.min(Math.max(Number(limit) || 80, 1), 200)
    const result = await client.query(
      `select b.book_id, b.data, b.shelf_token,
              coalesce(nullif(s.display_name, ''), 'Someone') as owner_name
         from aureilius_books b
         join aureilius_shelves s on s.token = b.shelf_token
        where b.is_public = true
          and b.shelf_token <> $1
          and b.shelf_token <> $2
          and ($3 = '' or b.data::text ilike '%' || $3 || '%')
        order by b.updated_at desc
        limit $4`,
      [token, LEGACY_TOKEN, term, max],
    )
    return result.rows.map((row) => ({
      ...pickFields(row.data || {}),
      id: row.book_id,
      isPublic: true,
      ownerToken: row.shelf_token,
      ownerName: row.owner_name,
    }))
  } finally {
    client.release()
  }
}

export async function copyBookToShelf(rawToken, rawBookId, rawSourceToken = '') {
  const token = cleanToken(rawToken)
  const bookId = String(rawBookId || '').slice(0, 200)
  if (!bookId) throw fail(400, 'Invalid book.')
  if (!DATABASE_URL) throw fail(503, 'Discovery needs a shared database on the server.')
  const client = await withClient()
  try {
    const sourceResult = rawSourceToken
      ? await client.query(
          'select book_id, data, shelf_token from aureilius_books where book_id = $1 and shelf_token = $2 and is_public = true',
          [bookId, String(rawSourceToken).slice(0, 120)],
        )
      : await client.query(
          'select book_id, data, shelf_token from aureilius_books where book_id = $1 and is_public = true order by updated_at desc limit 1',
          [bookId],
        )
    if (!sourceResult.rowCount) throw fail(404, 'That book is no longer shared.')
    const source = sourceResult.rows[0]
    await ensureShelf(client, token)

    const duplicate = await client.query(
      `select book_id, data, is_public from aureilius_books
        where shelf_token = $1 and data->>'videoId' = $2 limit 1`,
      [token, String(source.data?.videoId || '')],
    )
    if (duplicate.rowCount) {
      return {
        duplicate: true,
        book: { ...(duplicate.rows[0].data || {}), id: duplicate.rows[0].book_id, isPublic: Boolean(duplicate.rows[0].is_public) },
      }
    }

    const now = Date.now()
    const book = {
      ...pickFields(source.data || {}),
      id: randomUUID(),
      addedAt: now,
      lastPlayedAt: null,
      position: 0,
      finished: false,
      finishedAt: null,
      playCount: 0,
      notes: [],
      chapters: [],
      isPublic: false,
      copiedFrom: source.shelf_token,
      copiedAt: now,
      updatedAt: now,
    }
    await client.query(
      `insert into aureilius_books (shelf_token, book_id, data, is_public, updated_at)
       values ($1, $2, $3, false, $4)
       on conflict (shelf_token, book_id) do nothing`,
      [token, book.id, JSON.stringify(book), new Date(now).toISOString()],
    )
    return { duplicate: false, book }
  } finally {
    client.release()
  }
}
