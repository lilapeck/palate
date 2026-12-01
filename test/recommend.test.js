'use strict';
const { test, before, after } = require('node:test');
const assert = require('node:assert/strict');
const { createApp } = require('../server');
const { GeminiError } = require('../lib/gemini');
const { recommend, buildPrompt, validateRecommendations, sliderGuidance, sharedTitles } = require('../lib/recommend');

const KEY = 'SECRET-TEST-KEY-123';
const env = { GEMINI_API_KEY: KEY };
const noSleep = async () => {};

const items = [
  { name: 'Clairo', category: 'artist' },
  { name: 'The Social Network', category: 'movie', match: { title: 'The Social Network', creator: '', year: 2010, source: 'TMDB', sourceId: '2' } },
  { name: 'matcha', category: 'food', manual: true, description: 'earthy, calm, a small daily ritual' },
];
const profile = {
  summary: 'You like quiet intensity.', connection: 'partial', connection_note: 'Mostly connected.',
  qualities: [{ name: 'Quiet intensity', description: 'd', items: ['Clairo'] }, { name: 'Rituals', description: 'd', items: ['matcha'] }, { name: 'Focus', description: 'd', items: ['The Social Network'] }],
};
const rec = (title, o = {}) => ({ title, creator: `Maker of ${title}`, year: 2001, category: 'movie', why: 'Because it shares quiet intensity.', fits: [1], ...o });
const three = (cat = 'movie') => ({ recommendations: [rec('Lost in Translation', { category: cat }), rec('Her', { category: cat }), rec('Aftersun', { category: cat })] });
const reply = (obj, status = 200) => async () => ({ ok: status < 400, status, json: async () => ({ candidates: [{ content: { parts: [{ text: JSON.stringify(obj) }] } }] }) });

test('T11: returns 3 recommendations in the requested category, with fits mapped to item names', async () => {
  const r = await recommend({ items, profile, category: 'movie', slider: 30 }, { fetchImpl: reply(three()), env, sleep: noSleep });
  assert.equal(r.length, 3);
  assert.ok(r.every((x) => x.category === 'movie'));
  assert.deepEqual(r[0].fits, ['Clairo']);
});

test('T11: random accepts a mix of categories; a specific category rejects others', () => {
  const mixed = { recommendations: [rec('A', { category: 'book' }), rec('B', { category: 'artist' }), rec('C', { category: 'place' })] };
  assert.equal(validateRecommendations(mixed, { items, category: 'random' }).length, 3);
  assert.throws(() => validateRecommendations(mixed, { items, category: 'book' }), /was not a book/);
});

test('T12: nothing already in the list is recommended (name, matched title, any case or punctuation)', () => {
  for (const dup of ['the social network', 'Clairo!', 'MATCHA']) {
    const bad = { recommendations: [rec(dup), rec('Her'), rec('Aftersun')] };
    assert.throws(() => validateRecommendations(bad, { items, category: 'movie' }), /already in your list/);
  }
  assert.throws(() => validateRecommendations({ recommendations: [rec('Her'), rec('her'), rec('Aftersun')] }, { items, category: 'movie' }), /same/);
});

test('different creators: two picks by the same creator are rejected, however the creator is written', () => {
  const two = (a, b) => ({ recommendations: [rec('One', a), rec('Two', b), rec('Three')] });
  assert.throws(() => validateRecommendations(two({ creator: 'Phoebe Bridgers' }, { creator: 'phoebe  bridgers' }), { items, category: 'movie' }), /same creator/);
  assert.throws(() => validateRecommendations(two({ creator: 'Joan Didion' }, { creator: 'Joan Didion.' }), { items, category: 'movie' }), /same creator/);
  // an artist pick and another pick credited to that artist are the same maker
  const artistAndAlbum = { recommendations: [rec('Elliott Smith', { category: 'artist', creator: '' }), rec('Either/Or', { category: 'artist', creator: 'Elliott Smith' }), rec('Three', { category: 'artist', creator: '' })] };
  assert.throws(() => validateRecommendations(artistAndAlbum, { items, category: 'artist' }), /same creator/);
  // similar names that are different people are fine
  const ok = two({ creator: 'Phoebe Bridgers' }, { creator: 'Phoebe Waller-Bridge' });
  assert.equal(validateRecommendations(ok, { items, category: 'movie' }).length, 3);
});

test('a same-creator answer is retried with feedback that names the problem, then succeeds', async () => {
  const prompts = [];
  const answers = [
    { recommendations: [rec('A', { creator: 'Sufjan Stevens' }), rec('B', { creator: 'Sufjan Stevens' }), rec('C')] },
    { recommendations: [rec('A', { creator: 'Sufjan Stevens' }), rec('B2', { creator: 'Bon Iver' }), rec('C')] },
  ];
  let i = 0;
  const fetchImpl = async (u, o) => { prompts.push(JSON.parse(o.body).contents[0].parts[0].text); return reply(answers[i++])(); };
  const out = await recommend({ items, profile, category: 'movie', slider: 30 }, { fetchImpl, env, sleep: noSleep });
  assert.deepEqual(out.map((r) => r.creator), ['Sufjan Stevens', 'Bon Iver', 'Maker of C']);
  assert.match(prompts[1], /was rejected: "A" and "B" are by the same creator/);
});

test('T13: each recommendation needs an explanation and valid cited items', () => {
  const noWhy = { recommendations: [rec('A', { why: '' }), rec('B'), rec('C')] };
  assert.throws(() => validateRecommendations(noWhy, { items, category: 'movie' }), /explanation/);
  assert.throws(() => validateRecommendations({ recommendations: [rec('A', { fits: [] }), rec('B'), rec('C')] }, { items, category: 'movie' }), /connects to/);
  assert.throws(() => validateRecommendations({ recommendations: [rec('A', { fits: [7] }), rec('B'), rec('C')] }, { items, category: 'movie' }), /not in your list/);
  assert.throws(() => validateRecommendations({ recommendations: [rec('A'), rec('B')] }, { items, category: 'movie' }), /Expected 3/);
});

test('an invalid answer is retried once, then succeeds; two bad answers fail plainly', async () => {
  let calls = 0;
  const flaky = async () => (++calls === 1 ? reply({ recommendations: [rec('Clairo'), rec('Her'), rec('Aftersun')] })() : reply(three())());
  const ok = await recommend({ items, profile, category: 'movie', slider: 50 }, { fetchImpl: flaky, env, sleep: noSleep });
  assert.equal(ok.length, 3);
  assert.equal(calls, 2);
  await assert.rejects(recommend({ items, profile, category: 'movie', slider: 50 }, { fetchImpl: reply({ recommendations: [] }), env, sleep: noSleep }), (e) => e.kind === 'bad_output');
});

test('slider position changes the instructions sent to the model, at both ends', () => {
  const lo = buildPrompt({ items, profile, category: 'movie', slider: 0 });
  const hi = buildPrompt({ items, profile, category: 'movie', slider: 100 });
  assert.match(lo, /FAMILIAR \(slider 0\/100\)/);
  assert.match(hi, /UNEXPECTED \(slider 100\/100\)/);
  assert.match(hi, /OUTSIDE what the person already consumes/);
  assert.doesNotMatch(lo, /UNEXPECTED/);
  assert.match(sliderGuidance(50), /A STEP FURTHER/);
  // three distinct stops: 0, 50 and 100 each get different instructions
  assert.equal(new Set([sliderGuidance(0), sliderGuidance(50), sliderGuidance(100)].map((g) => g.split(' ')[0] + g.split(' ')[1])).size, 3);
});

test('the prompt includes the full list (with manual descriptions) and the profile as fenced data', () => {
  const p = buildPrompt({ items, profile, category: 'book', slider: 40 });
  assert.match(p, /3\. \[food\] matcha — described by the user: earthy, calm/);
  assert.match(p, /<profile>[\s\S]*Quiet intensity[\s\S]*<\/profile>/);
  assert.match(p, /All 3 picks must be a book/);
});

test('sharedTitles counts overlap ignoring case and punctuation', () => {
  assert.equal(sharedTitles([{ title: 'Her' }, { title: 'Aftersun' }], [{ title: 'HER!' }, { title: 'Moonlight' }]), 1);
});

// HTTP layer
let server, base, impl;
before(async () => {
  server = createApp({ recommendImpl: (a) => impl(a) }).listen(0);
  await new Promise((r) => server.once('listening', r));
  base = `http://127.0.0.1:${server.address().port}`;
});
after(() => server.close());
const post = (body) => fetch(`${base}/api/recommend`, { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(body) });
const good = { items, profile, category: 'movie', slider: 80 };

test('POST /api/recommend passes validated input through', async () => {
  let got;
  impl = async (a) => { got = a; return [{ title: 'Her' }]; };
  const res = await post(good);
  assert.equal(res.status, 200);
  assert.equal(got.slider, 80);
  assert.equal(got.items.length, 3);
});

test('POST /api/recommend rejects bad category, slider, profile and items', async () => {
  impl = async () => { throw new Error('should not be called'); };
  for (const bad of [
    { ...good, category: 'podcast' }, { ...good, slider: -1 }, { ...good, slider: 101 }, { ...good, slider: '50' },
    { ...good, profile: undefined }, { ...good, profile: { ...profile, connection: 'x' } }, { ...good, profile: { ...profile, qualities: [] } },
    { ...good, items: items.slice(0, 2) }, { ...good, items: [{ name: '', category: 'book' }, ...items] },
  ]) assert.equal((await post(bad)).status, 400, JSON.stringify(bad).slice(0, 80));
});

test('POST /api/recommend turns failures into a plain 503 without keys or internals', async () => {
  impl = async () => { throw new GeminiError('Gemini is very busy right now. Please try again in a minute.', 'overloaded'); };
  let res = await post(good);
  assert.equal(res.status, 503);
  assert.match((await res.json()).error, /busy/);
  impl = async () => { throw new Error(`boom ${KEY} /Users/x/y.js`); };
  res = await post(good);
  assert.doesNotMatch(JSON.stringify(await res.json()), /SECRET|\.js|boom/);
});

// ---- picks already shown (unique results each time the slider moves) ----
const shown = [{ title: 'Drive My Car', creator: 'Ryusuke Hamaguchi', category: 'movie' }, { title: 'Her', creator: 'Spike Jonze', category: 'movie' }];

test('already-shown picks are listed in the prompt, with their creators', () => {
  const p = buildPrompt({ items, profile, category: 'movie', slider: 100, avoid: shown });
  assert.match(p, /ALREADY SHOWN[\s\S]*"Drive My Car" by Ryusuke Hamaguchi; "Her" by Spike Jonze/);
  assert.doesNotMatch(buildPrompt({ items, profile, category: 'movie', slider: 100 }), /ALREADY SHOWN/);
});

test('a pick that was already shown is rejected, even with different case or punctuation', () => {
  const bad = { recommendations: [rec('drive my car!'), rec('Two'), rec('Three')] };
  assert.throws(() => validateRecommendations(bad, { items, category: 'movie', avoid: shown }), /already shown/);
});

test('a new pick by a creator who was already shown is rejected', () => {
  const bad = { recommendations: [rec('Wheel of Fortune and Fantasy', { creator: 'Ryusuke Hamaguchi' }), rec('Two'), rec('Three')] };
  assert.throws(() => validateRecommendations(bad, { items, category: 'movie', avoid: shown }), /creator already shown/);
});

test('an artist already shown cannot come back under a new title either', () => {
  const avoidArtists = [{ title: 'Big Thief', creator: '', category: 'artist' }];
  const bad = { recommendations: [rec('Masterpiece', { category: 'artist', creator: 'Big Thief' }), rec('B', { category: 'artist' }), rec('C', { category: 'artist' })] };
  assert.throws(() => validateRecommendations(bad, { items, category: 'artist', avoid: avoidArtists }), /creator already shown/);
});

test('a repeat is retried with the reason in the prompt, then the fresh set is accepted', async () => {
  const prompts = [];
  const answers = [{ recommendations: [rec('Her'), rec('Two'), rec('Three')] }, { recommendations: [rec('Perfect Days'), rec('Two'), rec('Three')] }];
  let i = 0;
  const fetchImpl = async (u, o) => { prompts.push(JSON.parse(o.body).contents[0].parts[0].text); return reply(answers[i++])(); };
  const out = await recommend({ items, profile, category: 'movie', slider: 100, avoid: shown }, { fetchImpl, env, sleep: noSleep });
  assert.equal(out[0].title, 'Perfect Days');
  assert.match(prompts[1], /was rejected: "Her" was already shown earlier/);
});

test('three slider stops in a row never repeat a title or a creator when each call avoids the earlier results', async () => {
  const sets = [['A1', 'A2', 'A3'], ['B1', 'B2', 'B3'], ['C1', 'C2', 'C3']];
  const given = [];
  let avoid = [];
  for (let k = 0; k < 3; k++) {
    const fetchImpl = reply({ recommendations: sets[k].map((t) => rec(t)) });
    const out = await recommend({ items, profile, category: 'movie', slider: [0, 50, 100][k], avoid }, { fetchImpl, env, sleep: noSleep });
    given.push(...out);
    avoid = given.map((r) => ({ title: r.title, creator: r.creator, category: r.category }));
  }
  assert.equal(new Set(given.map((r) => r.title)).size, 9);
  assert.equal(new Set(given.map((r) => r.creator)).size, 9);
});

test('POST /api/recommend passes avoid through and rejects malformed or oversized avoid lists', async () => {
  let got;
  impl = async (a) => { got = a; return [{ title: 'x' }]; };
  assert.equal((await post({ ...good, avoid: [{ title: '  Her ', creator: 'Spike Jonze', category: 'movie' }] })).status, 200);
  assert.deepEqual(got.avoid, [{ title: 'Her', creator: 'Spike Jonze', category: 'movie' }]);
  assert.deepEqual((await (async () => { await post(good); return got.avoid; })()), []);
  for (const bad of ['nope', Array.from({ length: 41 }, (_, i) => ({ title: `t${i}` })), [{ title: '' }], [{ title: 'ok', creator: 5 }], [null]]) {
    assert.equal((await post({ ...good, avoid: bad })).status, 400);
  }
});

test('lenient (the final try) drops conflicting picks instead of failing, but still needs at least 2 good ones', () => {
  const owned = { recommendations: [rec('Normal People', { category: 'movie' }), rec('Two'), rec('Three')] };
  const ownedItems = [...items, { name: 'Normal People', category: 'book' }];
  assert.throws(() => validateRecommendations(owned, { items: ownedItems, category: 'movie' }), /already in your list/);
  const kept = validateRecommendations(owned, { items: ownedItems, category: 'movie', lenient: true });
  assert.deepEqual(kept.map((r) => r.title), ['Two', 'Three']);
  const two = { recommendations: [rec('Normal People'), rec('Her', { creator: 'Spike Jonze' }), rec('Her 2', { creator: 'Spike Jonze' })] };
  assert.throws(() => validateRecommendations(two, { items: ownedItems, category: 'movie', lenient: true }), /enough new recommendations/);
  // format problems are never forgiven
  assert.throws(() => validateRecommendations({ recommendations: [rec('A', { why: '' }), rec('B'), rec('C')] }, { items, category: 'movie', lenient: true }), /explanation/);
});

test('a model that keeps suggesting something already in the list still yields a result on the third try', async () => {
  const ownedItems = [...items, { name: 'Normal People', category: 'book' }];
  const answer = { recommendations: [rec('Normal People'), rec('Two'), rec('Three')] };
  let calls = 0;
  const fetchImpl = async () => { calls++; return reply(answer)(); };
  const out = await recommend({ items: ownedItems, profile, category: 'movie', slider: 50 }, { fetchImpl, env, sleep: noSleep });
  assert.equal(calls, 3);
  assert.deepEqual(out.map((r) => r.title), ['Two', 'Three']);
});
