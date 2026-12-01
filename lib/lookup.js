'use strict';

// Recognizes items via iTunes (song, artist), Open Library (book) and TMDB (movie, tv show).
// place / food / other have no lookup. Text from these services is data, never instructions.

const TIMEOUT_MS = 5000;
const MAX_CANDIDATES = 5;
const LOOKUP_CATEGORIES = ['song', 'artist', 'book', 'movie', 'tv show'];

class LookupError extends Error {
  constructor(message, kind) { super(message); this.kind = kind; }
}

async function getJson(fetchImpl, url, serviceName) {
  let res;
  try {
    res = await fetchImpl(url, { signal: AbortSignal.timeout(TIMEOUT_MS) });
  } catch (err) {
    const timedOut = err && (err.name === 'TimeoutError' || err.name === 'AbortError');
    throw new LookupError(
      timedOut ? `${serviceName} took too long to answer.` : `Could not reach ${serviceName}.`,
      timedOut ? 'timeout' : 'network');
  }
  if (res.status === 429 || res.status === 403) {
    throw new LookupError(`${serviceName} is busy right now. Try again in a minute.`, 'rate_limit');
  }
  if (!res.ok) throw new LookupError(`${serviceName} had a problem (${res.status}).`, 'upstream');
  try { return await res.json(); }
  catch { throw new LookupError(`${serviceName} sent an unreadable answer.`, 'upstream'); }
}

const year = (s) => { const m = /^(\d{4})/.exec(s || ''); return m ? Number(m[1]) : null; };
const clip = (s, n = 200) => (typeof s === 'string' && s.length > n ? s.slice(0, n - 1) + '…' : s || '');

async function searchItunes(name, entity, fetchImpl, limit = MAX_CANDIDATES) {
  const url = `https://itunes.apple.com/search?${new URLSearchParams({ term: name, entity, limit: String(limit) })}`;
  const data = await getJson(fetchImpl, url, 'iTunes');
  return (data.results || []).map((r) => entity === 'song'
    ? { title: r.trackName, creator: r.artistName, year: year(r.releaseDate), source: 'iTunes', sourceId: String(r.trackId), summary: r.collectionName || '' }
    : { title: r.artistName, creator: '', year: null, source: 'iTunes', sourceId: String(r.artistId), summary: r.primaryGenreName || '' });
}

async function searchBooks(name, fetchImpl, limit = MAX_CANDIDATES, creator = '') {
  const url = `https://openlibrary.org/search.json?${new URLSearchParams({ q: creator ? `${name} ${creator}` : name, limit: String(limit), fields: 'key,title,author_name,first_publish_year' })}`;
  const data = await getJson(fetchImpl, url, 'Open Library');
  return (data.docs || []).map((d) => ({
    title: d.title, creator: (d.author_name || [])[0] || '', year: d.first_publish_year || null,
    source: 'Open Library', sourceId: d.key, summary: '',
  }));
}

async function searchTmdb(name, kind, fetchImpl, env, limit = MAX_CANDIDATES) {
  const key = env.TMDB_API_KEY;
  if (!key || key.includes('your-')) {
    throw new LookupError('Movie and TV lookup is not set up (no TMDB key).', 'not_configured');
  }
  const url = `https://api.themoviedb.org/3/search/${kind}?${new URLSearchParams({ query: name, api_key: key, include_adult: 'false' })}`;
  const data = await getJson(fetchImpl, url, 'TMDB');
  return (data.results || []).slice(0, limit).map((r) => ({
    title: r.title || r.name, creator: '', year: year(r.release_date || r.first_air_date),
    source: 'TMDB', sourceId: String(r.id), summary: clip(r.overview),
  }));
}

// Returns { status: 'found' | 'none' | 'unsupported', candidates }. Throws LookupError on failure.
// Optional: item.creator narrows book searches; deps.limit raises the number of candidates (used for verification).
async function lookup({ name, category, creator }, { fetchImpl = fetch, env = process.env, limit = MAX_CANDIDATES } = {}) {
  if (!LOOKUP_CATEGORIES.includes(category)) return { status: 'unsupported', candidates: [] };
  let candidates;
  if (category === 'song') candidates = await searchItunes(name, 'song', fetchImpl, limit);
  else if (category === 'artist') candidates = await searchItunes(name, 'musicArtist', fetchImpl, limit);
  else if (category === 'book') candidates = await searchBooks(name, fetchImpl, limit, creator);
  else candidates = await searchTmdb(name, category === 'movie' ? 'movie' : 'tv', fetchImpl, env, limit);
  candidates = candidates.filter((c) => c.title);
  return { status: candidates.length ? 'found' : 'none', candidates };
}

module.exports = { lookup, LookupError, LOOKUP_CATEGORIES };
