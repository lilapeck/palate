'use strict';

// Checks that a recommendation really exists in the category the model claimed, using the same
// catalogs as recognition (TMDB, Open Library, iTunes). place and food have no catalog and are skipped.
// If a lookup service is down, verification is skipped rather than blocking recommendations.

const { lookup } = require('./lookup');
const { norm } = require('./text');

const VERIFIABLE = ['movie', 'tv show', 'book', 'artist'];

function sameTitle(a, b) {
  const x = norm(a), y = norm(b);
  if (!x || !y) return false;
  return x === y || x.startsWith(`${y} `) || y.startsWith(`${x} `);
}

// True when the two creator names share a meaningful word (so "Sally Rooney" matches "Rooney, Sally").
function sameCreator(a, b) {
  const words = (s) => norm(s).split(' ').filter((w) => w.length > 2);
  const wb = new Set(words(b));
  return words(a).some((w) => wb.has(w));
}

async function verifyRecommendation(rec, { lookupImpl = lookup, env, fetchImpl } = {}) {
  if (!VERIFIABLE.includes(rec.category)) return { status: 'skipped' };
  // One retry per search: the catalogs are free services and occasionally time out.
  const search = async (creator) => {
    for (let attempt = 0; attempt < 2; attempt++) {
      try { return await lookupImpl({ name: rec.title, category: rec.category, creator }, { fetchImpl, env, limit: 20 }); }
      catch { /* try again, then give up */ }
    }
    return null;
  };

  // For books the catalog entry must name an author who matches. An entry with no author cannot confirm anything
  // (this is how an album called "Either/Or" once passed as a book).
  const creatorOk = (c) => rec.category !== 'book' || !rec.creator || (c.creator && sameCreator(c.creator, rec.creator));
  const findHits = (result) => result.candidates.filter((c) => sameTitle(c.title, rec.title) && creatorOk(c));
  // Search by title first (adding the author to the query can hide real books), then title + author.
  let result = await search('');
  if (!result) return { status: 'skipped' };
  let hits = findHits(result);
  if (!hits.length && rec.category === 'book' && rec.creator) {
    result = await search(rec.creator);
    if (!result) return { status: 'skipped' };
    hits = findHits(result);
  }
  if (!hits.length) return { status: 'failed' };
  // Several films can share a title: prefer the one whose year is close to the model's.
  const best = (rec.year && hits.find((c) => c.year && Math.abs(c.year - rec.year) <= 1)) || hits[0];
  // Catalog years are reliable for films and shows but not for books (Open Library reports the earliest edition).
  return { status: 'verified', year: rec.category === 'book' ? null : best.year || null, creator: best.creator || '' };
}

module.exports = { verifyRecommendation, sameTitle, sameCreator, VERIFIABLE };
