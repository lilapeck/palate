'use strict';
const { test, before, after } = require('node:test');
const assert = require('node:assert/strict');
const { createApp } = require('../server');
const { generateJson, GeminiError } = require('../lib/gemini');
const { buildProfile, buildPrompt, validateProfile } = require('../lib/profile');

const KEY = 'SECRET-TEST-KEY-123';
const env = { GEMINI_API_KEY: KEY, GEMINI_MODEL: 'test-model' };
const noSleep = async () => {};

const items = [
  { name: 'Clairo', category: 'artist', match: { title: 'Clairo', creator: '', year: null, source: 'iTunes', sourceId: '1' } },
  { name: 'The Social Network', category: 'movie', match: { title: 'The Social Network', creator: '', year: 2010, source: 'TMDB', sourceId: '2' } },
  { name: 'matcha', category: 'food', manual: true, description: 'earthy, calm, a small daily ritual' },
];
const goodProfile = {
  summary: 'You like quiet intensity.',
  connection: 'partial',
  connection_note: 'Two items connect closely; one stands apart.',
  qualities: [
    { name: 'Quiet intensity', description: 'd', item_ids: [1, 3] },
    { name: 'Obsessive focus', description: 'd', item_ids: [2] },
    { name: 'Small rituals', description: 'd', item_ids: [3, 1] },
  ],
};
const reply = (obj, status = 200) => async () => ({
  ok: status < 400, status,
  json: async () => ({ candidates: [{ content: { parts: [{ text: typeof obj === 'string' ? obj : JSON.stringify(obj) }] } }] }),
});

test('T9: a valid profile is accepted and cited ids become item names', async () => {
  const p = await buildProfile(items, { fetchImpl: reply(goodProfile), env, sleep: noSleep });
  assert.equal(p.qualities.length, 3);
  assert.deepEqual(p.qualities[0].items, ['Clairo', 'matcha']);
  assert.equal(p.connection, 'partial');
});

test('T9: citing an item that is not in the list is rejected', () => {
  const bad = structuredClone(goodProfile);
  bad.qualities[0].item_ids = [1, 9];
  assert.throws(() => validateProfile(bad, items), /not in your list/);
  bad.qualities[0].item_ids = [];
  assert.throws(() => validateProfile(bad, items), /did not cite/);
});

test('T9: wrong number of qualities, bad connection value, or empty summary are rejected', () => {
  assert.throws(() => validateProfile({ ...goodProfile, qualities: goodProfile.qualities.slice(0, 2) }, items), /3 to 5/);
  assert.throws(() => validateProfile({ ...goodProfile, connection: 'great' }, items), /strongly/);
  assert.throws(() => validateProfile({ ...goodProfile, summary: ' ' }, items), /summary/);
  assert.throws(() => validateProfile(null, items), /empty/);
});

test('fewer than 3 items is refused before calling the model', async () => {
  let called = false;
  await assert.rejects(buildProfile(items.slice(0, 2), { fetchImpl: async () => { called = true; }, env }), (e) => e.kind === 'too_few');
  assert.equal(called, false);
});

test('manual descriptions go into the prompt, and items are fenced as data', () => {
  const prompt = buildPrompt(items);
  assert.match(prompt, /3\. \[food\] matcha — described by the user: earthy, calm, a small daily ritual/);
  assert.match(prompt, /<items>[\s\S]*<\/items>/);
  assert.match(prompt, /2\. \[movie\] The Social Network \(2010\)/);
});

test('the key goes in a header, never in the URL or body, and the model comes from GEMINI_MODEL', async () => {
  let seen;
  const fetchImpl = async (url, opts) => { seen = { url, opts }; return reply(goodProfile)(); };
  await generateJson({ system: 's', prompt: 'p', schema: {} }, { fetchImpl, env, sleep: noSleep });
  assert.match(seen.url, /models\/test-model:generateContent$/);
  assert.doesNotMatch(seen.url, new RegExp(KEY));
  assert.doesNotMatch(seen.opts.body, new RegExp(KEY));
  assert.equal(seen.opts.headers['x-goog-api-key'], KEY);
});

test('T17: no key (or a placeholder) gives a plain not_configured error', async () => {
  for (const e of [{}, { GEMINI_API_KEY: 'your-gemini-key-here' }]) {
    await assert.rejects(generateJson({ system: 's', prompt: 'p', schema: {} }, { fetchImpl: async () => { throw new Error('no call'); }, env: e }),
      (err) => err instanceof GeminiError && err.kind === 'not_configured');
  }
});

test('503 is retried and then succeeds', async () => {
  let calls = 0; const waits = [];
  const fetchImpl = async () => (++calls < 3 ? reply('', 503)() : reply(goodProfile)());
  const out = await generateJson({ system: 's', prompt: 'p', schema: {} }, { fetchImpl, env, sleep: async (ms) => waits.push(ms) });
  assert.equal(calls, 3);
  assert.equal(out.connection, 'partial');
  assert.equal(waits.length, 2);
});

test('persistent 503 / 429 give plain messages after retries, without the key', async () => {
  for (const [status, kind] of [[503, 'overloaded'], [429, 'rate_limit']]) {
    let calls = 0;
    await assert.rejects(
      generateJson({ system: 's', prompt: 'p', schema: {} }, { fetchImpl: async () => { calls++; return reply('', status)(); }, env, sleep: noSleep }),
      (e) => e.kind === kind && !e.message.includes(KEY));
    assert.equal(calls, 3);
  }
});

test('timeouts, network failures, rejected keys and invalid JSON are handled', async () => {
  const timeout = async () => { const e = new Error('t'); e.name = 'TimeoutError'; throw e; };
  await assert.rejects(generateJson({ system: 's', prompt: 'p', schema: {} }, { fetchImpl: timeout, env, sleep: noSleep }), (e) => e.kind === 'timeout');
  await assert.rejects(generateJson({ system: 's', prompt: 'p', schema: {} }, { fetchImpl: async () => { throw new TypeError('x'); }, env, sleep: noSleep }), (e) => e.kind === 'network');
  await assert.rejects(generateJson({ system: 's', prompt: 'p', schema: {} }, { fetchImpl: reply('', 403), env, sleep: noSleep }), (e) => e.kind === 'rejected');
  await assert.rejects(generateJson({ system: 's', prompt: 'p', schema: {} }, { fetchImpl: reply('not json {'), env, sleep: noSleep }), (e) => e.kind === 'bad_output');
});

// HTTP layer
let server, base, impl;
before(async () => {
  server = createApp({ profileImpl: (it) => impl(it) }).listen(0);
  await new Promise((r) => server.once('listening', r));
  base = `http://127.0.0.1:${server.address().port}`;
});
after(() => server.close());
const post = (body) => fetch(`${base}/api/profile`, { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(body) });

test('POST /api/profile returns the profile and passes validated items', async () => {
  let got;
  impl = async (it) => { got = it; return { summary: 'ok' }; };
  const res = await post({ items });
  assert.equal(res.status, 200);
  assert.equal((await res.json()).profile.summary, 'ok');
  assert.equal(got.length, 3);
  assert.equal(got[2].description, 'earthy, calm, a small daily ritual');
});

test('POST /api/profile rejects too few items, invalid items and non-arrays', async () => {
  impl = async () => { throw Object.assign(new Error('Add at least 3 items before building a profile.'), { kind: 'too_few' }); };
  assert.equal((await post({ items: items.slice(0, 1) })).status, 400);
  assert.equal((await post({ items: [{ name: '', category: 'book' }, ...items] })).status, 400);
  assert.equal((await post({ items: 'nope' })).status, 400);
  assert.equal((await post({})).status, 400);
});

test('T17: model failures become a plain 503 with no key, stack or internals', async () => {
  impl = async () => { throw new GeminiError('Gemini is very busy right now. Please try again in a minute.', 'overloaded'); };
  let res = await post({ items });
  assert.equal(res.status, 503);
  assert.match((await res.json()).error, /busy/);
  impl = async () => { throw new Error(`boom ${KEY} at /Users/x/server.js`); };
  res = await post({ items });
  const text = JSON.stringify(await res.json());
  assert.equal(res.status, 503);
  assert.doesNotMatch(text, /SECRET|\.js|boom/);
});

test('AI-written descriptions are labeled as written by Palate in the prompt', () => {
  const p = buildPrompt([{ name: 'sushi', category: 'food', manual: true, description: 'rice and fish', aiWritten: true }, items[0], items[1]]);
  assert.match(p, /1\. \[food\] sushi — description written by Palate: rice and fish/);
});

test('a catalog-matched item with a description sends both to the model', () => {
  const p = buildPrompt([{ name: 'Heat', category: 'movie', match: { title: 'Heat', creator: '', year: 1995 }, description: 'Patient crime drama.', aiWritten: true }, items[0], items[1]]);
  assert.match(p, /1\. \[movie\] Heat \(1995\) — description written by Palate: Patient crime drama\./);
});

test('weak-connection rule (issue #6): system prompt makes the summary open with the split, and the model decides connection first', async () => {
  let sent;
  const spy = async (url, opts) => { sent = JSON.parse(opts.body); return reply(goodProfile)(); };
  await buildProfile(items, { fetchImpl: spy, env, sleep: noSleep });
  const system = sent.systemInstruction.parts[0].text;
  assert.match(system, /OPEN by saying plainly that these items do not share one thread/);
  const schema = sent.generationConfig.responseSchema;
  assert.deepEqual(schema.propertyOrdering.slice(0, 3), ['connection', 'connection_note', 'summary']);
});
