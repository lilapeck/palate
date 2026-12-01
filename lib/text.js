'use strict';

// Lowercase, strip accents and punctuation, collapse spaces: for comparing titles and names.
const norm = (s) => String(s || '').toLowerCase().normalize('NFKD').replace(/[̀-ͯ]/g, '').replace(/[^\p{L}\p{N}]+/gu, ' ').trim();

module.exports = { norm };
