'use strict';
const test = require('node:test');
const assert = require('node:assert');
const { provenance } = require('../lib/provenance');

test('provenance reports a short commit hash and a dirty flag, nothing else', () => {
  const p = provenance();
  assert.deepStrictEqual(Object.keys(p).sort(), ['commit', 'dirty']);
  assert.match(p.commit, /^([0-9a-f]{7,}|unknown)$/);
  assert.ok(p.dirty === null || typeof p.dirty === 'boolean');
});
