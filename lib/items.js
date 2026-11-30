'use strict';

const CATEGORIES = ['movie', 'tv show', 'song', 'artist', 'book', 'place', 'food', 'other'];
const MAX_NAME_LENGTH = 120;

// Returns { ok: true, item } or { ok: false, error }.
function validateItem(input) {
  if (!input || typeof input !== 'object') {
    return { ok: false, error: 'Send an item with a name and a category.' };
  }
  const name = typeof input.name === 'string' ? input.name.trim().replace(/\s+/g, ' ') : '';
  if (!name) return { ok: false, error: 'Please enter a name.' };
  if (name.length > MAX_NAME_LENGTH) {
    return { ok: false, error: `Names can be at most ${MAX_NAME_LENGTH} characters.` };
  }
  if (!CATEGORIES.includes(input.category)) {
    return { ok: false, error: `Pick a category: ${CATEGORIES.join(', ')}.` };
  }
  return { ok: true, item: { name, category: input.category } };
}

module.exports = { CATEGORIES, MAX_NAME_LENGTH, validateItem };
