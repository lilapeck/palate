'use strict';
const { test, before, after } = require('node:test');
const assert = require('node:assert/strict');
const { createApp } = require('../server');
const { lookup, LookupError } = require('../lib/lookup');
const { validateItem } = require('../lib/items');

const json = (body, status = 200) => async () => ({ ok: status < 400, status, json: async () => body });
const env = { TMDB_API_KEY: 'test-key' };

test('T3: book lookup returns title, author, year', async () => {
  const fetchImpl = json({ docs: [{ key: '/works/OL1W', title: 'Normal People', author_name: ['Sally Rooney'], first_publish_year: 2018 }] });
  const r = await lookup({ name: 'Normal People', category: 'book' }, { fetchImpl, env });
  assert.equal(r.status, 'found');
  assert.deepEqual(r.candidates[0], { title: 'Normal People', creator: 'Sally Rooney', year: 2018, source: 'Open Library', sourceId: '/works/OL1W', summary: '' });
});

test('T4: artist and song lookups go to iTunes', async () => {
  let seen;
  const fetchImpl = async (url) => { seen = url; return { ok: true, status: 200, json: async () => ({ results: [{ artistName: 'Clairo', artistId: 7, primaryGenreName: 'Alternative' }] }) }; };
  const r = await lookup({ name: 'Clairo', category: 'artist' }, { fetchImpl, env });
  assert.match(seen, /itunes\.apple\.com.*entity=musicArtist/);
  assert.equal(r.candidates[0].title, 'Clairo');
  const s = await lookup({ name: 'Sofia', category: 'song' }, { fetchImpl: json({ results: [{ trackName: 'Sofia', artistName: 'Clairo', trackId: 9, releaseDate: '2019-05-01T00:00:00Z' }] }), env });
  assert.deepEqual([s.candidates[0].creator, s.candidates[0].year], ['Clairo', 2019]);
});

test('T5: ambiguous movie title returns several candidates, capped at 5', async () => {
  const results = Array.from({ length: 8 }, (_, i) => ({ id: i, title: 'Heat', release_date: `${1990 + i}-01-01`, overview: 'x' }));
  const r = await lookup({ name: 'Heat', category: 'movie' }, { fetchImpl: json({ results }), env });
  assert.equal(r.candidates.length, 5);
  assert.equal(r.candidates[1].year, 1991);
});

test('book lookups can include the author and ask for more candidates', async () => {
  let seen;
  const fetchImpl = async (url) => { seen = new URL(url); return { ok: true, status: 200, json: async () => ({ docs: [] }) }; };
  await lookup({ name: 'The Rings of Saturn', category: 'book', creator: 'W.G. Sebald' }, { fetchImpl, env, limit: 20 });
  assert.equal(seen.searchParams.get('q'), 'The Rings of Saturn W.G. Sebald');
  assert.equal(seen.searchParams.get('limit'), '20');
});

test('TV shows use TMDB tv search and first_air_date', async () => {
  let seen;
  const fetchImpl = async (url) => { seen = url; return { ok: true, status: 200, json: async () => ({ results: [{ id: 1, name: 'Normal People', first_air_date: '2020-04-26' }] }) }; };
  const r = await lookup({ name: 'Normal People', category: 'tv show' }, { fetchImpl, env });
  assert.match(seen, /search\/tv/);
  assert.equal(r.candidates[0].year, 2020);
});

test('T6: no results gives status none', async () => {
  const r = await lookup({ name: 'zzqxv not a real thing', category: 'movie' }, { fetchImpl: json({ results: [] }), env });
  assert.deepEqual(r, { status: 'none', candidates: [] });
});

test('T7: place, food and other have no lookup and never call the network', async () => {
  const fetchImpl = async () => { throw new Error('network should not be called'); };
  for (const category of ['place', 'food', 'other']) {
    assert.deepEqual(await lookup({ name: 'Copenhagen', category }, { fetchImpl, env }), { status: 'unsupported', candidates: [] });
  }
});

test('T18: 429, timeout, network failure and a missing TMDB key give plain LookupErrors', async () => {
  await assert.rejects(lookup({ name: 'a', category: 'book' }, { fetchImpl: json({}, 429), env }), (e) => e instanceof LookupError && e.kind === 'rate_limit');
  const timeout = async () => { const e = new Error('t'); e.name = 'TimeoutError'; throw e; };
  await assert.rejects(lookup({ name: 'a', category: 'artist' }, { fetchImpl: timeout, env }), (e) => e.kind === 'timeout');
  const down = async () => { throw new TypeError('fetch failed'); };
  await assert.rejects(lookup({ name: 'a', category: 'book' }, { fetchImpl: down, env }), (e) => e.kind === 'network');
  await assert.rejects(lookup({ name: 'a', category: 'movie' }, { fetchImpl: json({}), env: {} }), (e) => e.kind === 'not_configured');
  await assert.rejects(lookup({ name: 'a', category: 'movie' }, { fetchImpl: json({}), env: { TMDB_API_KEY: 'your-tmdb-key-here' } }), (e) => e.kind === 'not_configured');
});

test('the TMDB key is never in an error message', async () => {
  await assert.rejects(lookup({ name: 'a', category: 'movie' }, { fetchImpl: json({}, 500), env: { TMDB_API_KEY: 'SECRETKEY123' } }),
    (e) => !e.message.includes('SECRETKEY123'));
});

test('manual items need a description; matched items keep canonical title', () => {
  assert.equal(validateItem({ name: 'Tiny Zine', category: 'book', manual: true, description: '  ' }).ok, false);
  assert.equal(validateItem({ name: 'Tiny Zine', category: 'book', manual: true, description: 'x'.repeat(301) }).ok, false);
  const m = validateItem({ name: 'normal people', category: 'book', manual: true, description: 'a hand-made zine about quiet days' });
  assert.deepEqual(m.item, { name: 'normal people', category: 'book', manual: true, description: 'a hand-made zine about quiet days' });
  const matched = validateItem({ name: 'normal people', category: 'book', match: { title: 'Normal People', creator: 'Sally Rooney', year: 2018, source: 'Open Library', sourceId: '/works/OL1W' } });
  assert.equal(matched.item.name, 'Normal People');
  assert.equal(matched.item.match.year, 2018);
});

// HTTP layer
let server, base, impl;
before(async () => {
  server = createApp({ lookupImpl: (item) => impl(item) }).listen(0);
  await new Promise((r) => server.once('listening', r));
  base = `http://127.0.0.1:${server.address().port}`;
});
after(() => server.close());

test('GET /api/lookup returns candidates, and 503 with a plain message on failure', async () => {
  impl = async () => ({ status: 'found', candidates: [{ title: 'Heat' }] });
  let res = await fetch(`${base}/api/lookup?name=Heat&category=movie`);
  assert.equal((await res.json()).status, 'found');
  impl = async () => { throw new LookupError('TMDB is busy right now. Try again in a minute.', 'rate_limit'); };
  res = await fetch(`${base}/api/lookup?name=Heat&category=movie`);
  assert.equal(res.status, 503);
  assert.match((await res.json()).error, /busy/);
  impl = async () => { throw new Error('secret internal detail at /Users/x/file.js'); };
  res = await fetch(`${base}/api/lookup?name=Heat&category=movie`);
  assert.equal(res.status, 503);
  assert.doesNotMatch(JSON.stringify(await res.json()), /secret|\.js/);
});

test('GET /api/lookup rejects empty names and bad categories', async () => {
  impl = async () => { throw new Error('should not be called'); };
  assert.equal((await fetch(`${base}/api/lookup?name=&category=movie`)).status, 400);
  assert.equal((await fetch(`${base}/api/lookup?name=Heat&category=podcast`)).status, 400);
});

test('POST /api/describe returns a description, rejects bad input, and hides internals on failure', async () => {
  const { createApp: make } = require('../server');
  const { GeminiError } = require('../lib/gemini');
  let impl;
  const srv = make({ describeImpl: (i) => impl(i) }).listen(0);
  await new Promise((r) => srv.once('listening', r));
  const url = `http://127.0.0.1:${srv.address().port}/api/describe`;
  const post = (b) => fetch(url, { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(b) });
  try {
    impl = async (i) => ({ recognized: true, description: `about ${i.name}` });
    assert.deepEqual(await (await post({ name: 'sushi', category: 'food' })).json(), { recognized: true, description: 'about sushi' });
    assert.equal((await post({ name: '', category: 'food' })).status, 400);
    assert.equal((await post({ name: 'x', category: 'nope' })).status, 400);
    impl = async () => { throw new GeminiError('Gemini is very busy right now. Please try again in a minute.', 'overloaded'); };
    const busy = await post({ name: 'sushi', category: 'food' });
    assert.equal(busy.status, 503);
    assert.match((await busy.json()).error, /busy/);
    impl = async () => { throw new Error('boom /Users/x/y.js'); };
    assert.doesNotMatch(JSON.stringify(await (await post({ name: 'sushi', category: 'food' })).json()), /boom|\.js/);
  } finally { srv.close(); }
});

test('describing a catalog match includes its creator and year, so the right thing is described', async () => {
  const { describeItem } = require('../lib/describe');
  let prompt;
  const fetchImpl = async (u, o) => { prompt = JSON.parse(o.body).contents[0].parts[0].text; return { ok: true, status: 200, json: async () => ({ candidates: [{ content: { parts: [{ text: JSON.stringify({ recognized: true, description: 'Patient crime drama.' }) }] } }] }) }; };
  await describeItem({ name: 'Heat', category: 'movie', match: { creator: 'Michael Mann', year: 1995 } }, { fetchImpl, env: { GEMINI_API_KEY: 'k' } });
  assert.match(prompt, /<item>Heat \(Michael Mann, 1995\)<\/item>/);
});

test('a decline is tried once more before it is believed (the model is not consistent)', async () => {
  const { describeItem } = require('../lib/describe');
  const answers = [{ recognized: false, description: '' }, { recognized: true, description: 'A vast, varied nation.' }];
  let calls = 0;
  const fetchImpl = async () => ({ ok: true, status: 200, json: async () => ({ candidates: [{ content: { parts: [{ text: JSON.stringify(answers[Math.min(calls++, 1)]) }] } }] }) });
  const r = await describeItem({ name: 'united states of america', category: 'place' }, { fetchImpl, env: { GEMINI_API_KEY: 'k' } });
  assert.deepEqual(r, { recognized: true, description: 'A vast, varied nation.' });
  assert.equal(calls, 2);
  // two declines in a row are believed, and cost exactly two calls
  calls = 0;
  const declined = await describeItem({ name: 'xqzv', category: 'other' }, { fetchImpl: async () => { calls++; return { ok: true, status: 200, json: async () => ({ candidates: [{ content: { parts: [{ text: JSON.stringify({ recognized: false, description: '' }) }] } }] }) }; }, env: { GEMINI_API_KEY: 'k' } });
  assert.deepEqual(declined, { recognized: false, description: '' });
  assert.equal(calls, 2);
});

test('the describe prompt allows broad things and only declines what it truly does not know', () => {
  const { describeItem } = require('../lib/describe');
  let system;
  const fetchImpl = async (u, o) => { system = JSON.parse(o.body).systemInstruction.parts[0].text; return { ok: true, status: 200, json: async () => ({ candidates: [{ content: { parts: [{ text: JSON.stringify({ recognized: true, description: 'x' }) }] } }] }) }; };
  return describeItem({ name: 'x', category: 'other' }, { fetchImpl, env: { GEMINI_API_KEY: 'k' } }).then(() => {
    assert.match(system, /countries, cities, cuisines/);
    assert.match(system, /ONLY when you genuinely do not know/);
    assert.doesNotMatch(system, /too vague/);
  });
});
