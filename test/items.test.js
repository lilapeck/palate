'use strict';
const { test, before, after } = require('node:test');
const assert = require('node:assert/strict');
const { createApp } = require('../server');
const { CATEGORIES, validateItem } = require('../lib/items');

let server, base;
before(async () => {
  server = createApp().listen(0);
  await new Promise(r => server.once('listening', r));
  base = `http://127.0.0.1:${server.address().port}`;
});
after(() => server.close());

const post = (body, raw) => fetch(`${base}/api/items/validate`, {
  method: 'POST', headers: { 'Content-Type': 'application/json' },
  body: raw ?? JSON.stringify(body),
});

test('T1: all 8 categories are offered', async () => {
  const { categories } = await (await fetch(`${base}/api/categories`)).json();
  assert.deepEqual(categories, ['movie', 'tv show', 'song', 'artist', 'book', 'place', 'food', 'other']);
});

test('T1: a valid item is accepted and normalized for every category', async () => {
  for (const category of CATEGORIES) {
    const res = await post({ name: '  Clairo   Cottage ', category });
    assert.equal(res.status, 200);
    assert.deepEqual(await res.json(), { item: { name: 'Clairo Cottage', category } });
  }
});

test('T2: empty or whitespace name is rejected', async () => {
  for (const name of ['', '   ', undefined, 42]) {
    const res = await post({ name, category: 'artist' });
    assert.equal(res.status, 400);
    assert.match((await res.json()).error, /name/i);
  }
});

test('T2: invalid or missing category is rejected', async () => {
  for (const category of ['podcast', '', undefined]) {
    const res = await post({ name: 'Clairo', category });
    assert.equal(res.status, 400);
    assert.match((await res.json()).error, /category/i);
  }
});

test('T2: overlong names and malformed JSON are rejected without a stack trace', async () => {
  assert.equal((await post({ name: 'x'.repeat(121), category: 'book' })).status, 400);
  const bad = await post(null, '{not json');
  assert.equal(bad.status, 400);
  assert.doesNotMatch(JSON.stringify(await bad.json()), /at .*\.js/);
});

test('validateItem handles non-objects', () => {
  assert.equal(validateItem(null).ok, false);
});

test('aiWritten is kept only on manual items that have a description', () => {
  const { validateItem: v } = require('../lib/items');
  assert.equal(v({ name: 'sushi', category: 'food', manual: true, description: 'raw fish and rice', aiWritten: true }).item.aiWritten, true);
  assert.equal(v({ name: 'sushi', category: 'food', manual: true, description: 'raw fish and rice' }).item.aiWritten, undefined);
  assert.equal(v({ name: 'sushi', category: 'food', aiWritten: true }).item.aiWritten, undefined);
});

test('a catalog match can carry a description, and it is labeled when Palate wrote it', () => {
  const { validateItem: v } = require('../lib/items');
  const m = { title: 'Heat', creator: '', year: 1995, source: 'TMDB', sourceId: '1' };
  const a = v({ name: 'Heat', category: 'movie', match: m, description: 'Cool, patient crime drama.', aiWritten: true }).item;
  assert.equal(a.description, 'Cool, patient crime drama.');
  assert.equal(a.aiWritten, true);
  assert.equal(v({ name: 'Heat', category: 'movie', match: m }).item.description, undefined);
  assert.equal(v({ name: 'Heat', category: 'movie', match: m, description: 'x'.repeat(400) }).item.description.length, 300);
});

const importPost = (body) => fetch(`${base}/api/items/import`, { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(body) });

test('import accepts a downloaded Palate file (wrapped or a plain array), keeps valid items and counts skipped ones', async () => {
  const good = [{ name: 'Clairo', category: 'artist' }, { name: 'matcha', category: 'food', manual: true, description: 'earthy' }];
  let res = await importPost({ app: 'palate', version: 1, tastes: [...good, { name: '', category: 'book' }, { name: 'x', category: 'nope' }] });
  let data = await res.json();
  assert.equal(res.status, 200);
  assert.equal(data.items.length, 2);
  assert.equal(data.skipped, 2);
  res = await importPost(good);
  assert.equal((await res.json()).items.length, 2);
});

test('import rejects things that are not a Palate list and caps very long lists at 30', async () => {
  assert.equal((await importPost({ hello: 'world' })).status, 400);
  assert.equal((await importPost('text')).status, 400);
  assert.equal((await importPost({ tastes: [] })).status, 400);
  assert.equal((await importPost({ tastes: [{ nope: 1 }] })).status, 400);
  const many = Array.from({ length: 35 }, (_, i) => ({ name: `Item ${i}`, category: 'other' }));
  const data = await (await importPost({ tastes: many })).json();
  assert.equal(data.items.length, 30);
  assert.equal(data.truncated, 5);
});
