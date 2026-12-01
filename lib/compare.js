'use strict';

// AC8 comparison helpers: Palate (profile + slider) vs the same model given a plain one-line prompt.
// The plain prompt is deliberately minimal: no profile, no slider, no exclusion rules.

const { generateJson } = require('./gemini');
const { norm } = require('./recommend');

const DIMENSIONS = ['fit', 'surprise', 'explanation'];

const SCHEMA = {
  type: 'OBJECT',
  properties: {
    recommendations: {
      type: 'ARRAY',
      items: {
        type: 'OBJECT',
        properties: {
          title: { type: 'STRING' }, creator: { type: 'STRING' }, year: { type: 'INTEGER' }, why: { type: 'STRING' },
        },
        required: ['title', 'creator', 'year', 'why'],
      },
    },
  },
  required: ['recommendations'],
};

// How the user's list is written out in the plain prompt (names, plus any description they gave).
function listText(items) {
  return items.map((it) => {
    if (it.manual && it.description) return `${it.name} (${it.description})`;
    if (it.match && it.match.creator) return `${it.name} by ${it.match.creator}`;
    return it.name;
  }).join(', ');
}

function plainPrompt(items, category) {
  const kind = category === 'random' ? 'things (any kind)' : `${category}s`;
  return `I like ${listText(items)}. Recommend me 3 ${kind} and say why each one fits.`;
}

// Plain baseline: same model, one-line prompt. The JSON schema only fixes the output shape so both sets look alike.
async function plainRecommendations(items, category, deps) {
  const out = await generateJson({ prompt: plainPrompt(items, category), schema: SCHEMA }, deps);
  return (out.recommendations || []).map((r) => ({ title: r.title, creator: r.creator || '', year: r.year > 0 ? r.year : null, why: r.why }));
}

// Strip Palate-only fields so the two sets are indistinguishable by shape.
const blindShape = (r) => ({ title: r.title, creator: r.creator || '', year: r.year || null, why: r.why });

function alreadyInList(recs, items) {
  const owned = new Set(items.flatMap((it) => [norm(it.name), it.match && norm(it.match.title)].filter(Boolean)));
  return recs.filter((r) => owned.has(norm(r.title))).map((r) => r.title);
}

// ratings: { A|B|claudeChat: { fit, surprise, explanation (1-5), note } }; key: { palateIs: 'A'|'B' }
function summarize(files) {
  const totals = { palate: { fit: [], surprise: [], explanation: [] }, plainGemini: { fit: [], surprise: [], explanation: [] }, claudeChat: { fit: [], surprise: [], explanation: [] } };
  const perList = [];
  for (const { label, ratings, key, claudeAnswered = true } of files) {
    const mapping = { [key.palateIs]: 'palate', [key.palateIs === 'A' ? 'B' : 'A']: 'plainGemini', claudeChat: 'claudeChat' };
    const row = { label, scores: {} };
    for (const [slot, name] of Object.entries(mapping)) {
      if (slot === 'claudeChat' && !claudeAnswered) continue; // no claude.ai answer was pasted, so there is nothing to rate
      const r = ratings && ratings[slot];
      if (!r || !DIMENSIONS.every((d) => Number.isInteger(r[d]) && r[d] >= 1 && r[d] <= 5)) continue;
      row.scores[name] = DIMENSIONS.reduce((s, d) => s + r[d], 0);
      for (const d of DIMENSIONS) totals[name][d].push(r[d]);
    }
    if (row.scores.palate != null && row.scores.plainGemini != null) {
      row.winner = row.scores.palate > row.scores.plainGemini ? 'palate' : row.scores.palate < row.scores.plainGemini ? 'plainGemini' : 'tie';
    }
    perList.push(row);
  }
  const mean = (a) => (a.length ? Math.round((a.reduce((x, y) => x + y, 0) / a.length) * 100) / 100 : null);
  const means = {};
  for (const [name, dims] of Object.entries(totals)) means[name] = Object.fromEntries(DIMENSIONS.map((d) => [d, mean(dims[d])]));
  return { means, perList };
}

module.exports = { plainPrompt, plainRecommendations, blindShape, alreadyInList, summarize, DIMENSIONS };
