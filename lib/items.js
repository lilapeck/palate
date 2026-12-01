'use strict';

const CATEGORIES = ['movie', 'tv show', 'song', 'artist', 'book', 'place', 'food', 'other'];
const MAX_NAME_LENGTH = 120;
const MAX_DESCRIPTION_LENGTH = 300;

const text = (v, max) => (typeof v === 'string' ? v.trim().replace(/\s+/g, ' ').slice(0, max) : '');

// Returns { ok: true, item } or { ok: false, error }.
// Optional fields: `match` (a recognized item) or `description` (manual; required when manual: true).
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
  const item = { name, category: input.category };

  if (input.manual === true) {
    const description = text(input.description, MAX_DESCRIPTION_LENGTH + 1);
    if (!description) return { ok: false, error: 'Please add a short description so Palate knows what this is.' };
    if (description.length > MAX_DESCRIPTION_LENGTH) {
      return { ok: false, error: `Descriptions can be at most ${MAX_DESCRIPTION_LENGTH} characters.` };
    }
    item.manual = true;
    item.description = description;
    if (input.aiWritten === true) item.aiWritten = true; // Palate wrote the description and the user kept it
  } else if (input.match && typeof input.match === 'object') {
    const title = text(input.match.title, MAX_NAME_LENGTH);
    if (!title) return { ok: false, error: 'The chosen match has no title.' };
    item.name = title;
    item.match = {
      title,
      creator: text(input.match.creator, MAX_NAME_LENGTH),
      year: Number.isInteger(input.match.year) ? input.match.year : null,
      source: text(input.match.source, 40),
      sourceId: text(input.match.sourceId, 80),
    };
    const blurb = text(input.description, MAX_DESCRIPTION_LENGTH);
    if (blurb) {
      item.description = blurb;
      if (input.aiWritten === true) item.aiWritten = true;
    }
  }
  return { ok: true, item };
}

module.exports = { CATEGORIES, MAX_NAME_LENGTH, MAX_DESCRIPTION_LENGTH, validateItem };
