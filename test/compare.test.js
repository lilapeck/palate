'use strict';
const { test } = require('node:test');
const assert = require('node:assert/strict');
const { plainPrompt, plainRecommendations, blindShape, alreadyInList, summarize } = require('../lib/compare');

const items = [
  { name: 'Clairo', category: 'artist' },
  { name: 'Normal People', category: 'book', match: { title: 'Normal People', creator: 'Sally Rooney', year: 2018 } },
  { name: 'matcha', category: 'food', manual: true, description: 'earthy and calm' },
];
const env = { GEMINI_API_KEY: 'k' };
const reply = (obj) => async () => ({ ok: true, status: 200, json: async () => ({ candidates: [{ content: { parts: [{ text: JSON.stringify(obj) }] } }] }) });

test('the plain prompt is one line with the same list, and no profile or slider language', () => {
  const p = plainPrompt(items, 'movie');
  assert.equal(p, 'I like Clairo, Normal People by Sally Rooney, matcha (earthy and calm). Recommend me 3 movies and say why each one fits.');
  assert.doesNotMatch(p, /\n|slider|profile|unexpected|familiar/i);
  assert.match(plainPrompt(items, 'random'), /3 things \(any kind\)/);
});

test('the plain baseline sends no system instruction and returns a normalized shape', async () => {
  let body;
  const fetchImpl = async (url, opts) => { body = JSON.parse(opts.body); return reply({ recommendations: [{ title: 'Her', creator: 'Spike Jonze', year: 2013, why: 'w' }] })(); };
  const out = await plainRecommendations(items, 'movie', { fetchImpl, env, sleep: async () => {} });
  assert.equal(body.systemInstruction, undefined);
  assert.equal(body.contents[0].parts[0].text, plainPrompt(items, 'movie'));
  assert.deepEqual(out, [{ title: 'Her', creator: 'Spike Jonze', year: 2013, why: 'w' }]);
});

test('blindShape drops Palate-only fields; alreadyInList flags recommendations of the user\'s own items', () => {
  assert.deepEqual(blindShape({ title: 'T', creator: 'C', year: 2000, why: 'w', fits: ['x'], category: 'movie' }), { title: 'T', creator: 'C', year: 2000, why: 'w' });
  assert.deepEqual(alreadyInList([{ title: 'normal people!' }, { title: 'Her' }], items), ['normal people!']);
});

test('summarize maps A/B back to Palate vs plain using the key, and skips incomplete ratings', () => {
  const r = (f, s, e) => ({ fit: f, surprise: s, explanation: e, note: '' });
  const out = summarize([
    { label: 'one', key: { palateIs: 'A' }, ratings: { A: r(5, 4, 5), B: r(3, 2, 3), claudeChat: r(4, 3, 4) } },
    { label: 'two', key: { palateIs: 'B' }, ratings: { A: r(4, 4, 4), B: r(3, 3, 3), claudeChat: r(null, null, null) } },
  ]);
  assert.equal(out.perList[0].winner, 'palate');
  assert.equal(out.perList[1].winner, 'plainGemini');
  assert.deepEqual(out.means.palate, { fit: 4, surprise: 3.5, explanation: 4 });
  assert.deepEqual(out.means.plainGemini, { fit: 3.5, surprise: 3, explanation: 3.5 });
  assert.deepEqual(out.means.claudeChat, { fit: 4, surprise: 3, explanation: 4 });
});

test('summarize ignores the claude.ai ratings when no claude.ai answer was pasted', () => {
  const r = (f, s, e) => ({ fit: f, surprise: s, explanation: e, note: '' });
  const out = summarize([{ label: 'x', key: { palateIs: 'A' }, claudeAnswered: false, ratings: { A: r(4, 4, 4), B: r(3, 3, 3), claudeChat: r(5, 5, 5) } }]);
  assert.deepEqual(out.means.claudeChat, { fit: null, surprise: null, explanation: null });
  assert.equal(out.perList[0].scores.claudeChat, undefined);
});
