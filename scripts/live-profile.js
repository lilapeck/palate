'use strict';
// Live check: builds a taste profile with the real Gemini API.
// Run: npm run live:profile -- test/fixtures/lila-sample.json
// Saves results/profile-<list name>-<timestamp>.json. Never prints or saves the API key.
const fs = require('fs');
const path = require('path');
try { process.loadEnvFile(); } catch { /* no .env */ }
const { provenance } = require('../lib/provenance');
const { buildProfile, buildPrompt } = require('../lib/profile');
const { validateItem } = require('../lib/items');

(async () => {
  const file = process.argv[2];
  if (!file) { console.error('Usage: npm run live:profile -- <list.json>'); process.exit(1); }
  const items = JSON.parse(fs.readFileSync(file, 'utf8')).map((i) => {
    const v = validateItem(i);
    if (!v.ok) throw new Error(`Bad item ${JSON.stringify(i)}: ${v.error}`);
    return v.item;
  });
  const record = { ranAt: new Date().toISOString(), provenance: provenance(), model: process.env.GEMINI_MODEL || 'default', list: path.basename(file), items, prompt: buildPrompt(items) };
  try {
    record.profile = await buildProfile(items);
    console.log(JSON.stringify(record.profile, null, 2));
  } catch (e) {
    record.error = e.message;
    console.error('ERROR:', e.message);
    process.exitCode = 2;
  }
  fs.mkdirSync('results', { recursive: true });
  const out = path.join('results', `profile-${path.basename(file, '.json')}-${record.ranAt.replace(/[:.]/g, '-')}.json`);
  fs.writeFileSync(out, JSON.stringify(record, null, 2));
  console.log('saved', out);
})();
