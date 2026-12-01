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
