'use strict';
// Early test (README): runs a list through profile + recommendations at slider 0 and slider 100.
// Run: npm run live:early-test -- test/fixtures/lila-sample.json [category]
// Writes results/early-test-<list>-<category>-<timestamp>.json (sets shuffled as A/B so you can judge blind)
// and a matching ...-key.json that says which set is which. Open the key only after you have judged.
// Never prints or saves API keys.
const fs = require('fs');
const path = require('path');
try { process.loadEnvFile(); } catch { /* no .env */ }
const { provenance } = require('../lib/provenance');
const { buildProfile } = require('../lib/profile');
const { recommend, sharedTitles } = require('../lib/recommend');
const { verifyRecommendation } = require('../lib/verify');
const { validateItem } = require('../lib/items');

(async () => {
  const [file, category = 'movie'] = process.argv.slice(2);
  if (!file) { console.error('Usage: npm run live:early-test -- <list.json> [category]'); process.exit(1); }
  const items = JSON.parse(fs.readFileSync(file, 'utf8')).map((i) => {
    const v = validateItem(i);
    if (!v.ok) throw new Error(`Bad item ${JSON.stringify(i)}: ${v.error}`);
    return v.item;
  });
  const ranAt = new Date().toISOString();
  const profile = await buildProfile(items);
  const familiar = await recommend({ items, profile, category, slider: 0 }, { verifyImpl: verifyRecommendation });
  const unexpected = await recommend({ items, profile, category, slider: 100 }, { verifyImpl: verifyRecommendation });
  const shared = sharedTitles(familiar, unexpected);

  const unexpectedIsA = Math.random() < 0.5;
  const sets = unexpectedIsA ? { A: unexpected, B: familiar } : { A: familiar, B: unexpected };
  const base = `early-test-${path.basename(file, '.json')}-${category.replace(/\s+/g, '')}-${ranAt.replace(/[:.]/g, '-')}`;
  fs.mkdirSync('results', { recursive: true });
  fs.writeFileSync(path.join('results', `${base}.json`), JSON.stringify({
    ranAt, provenance: provenance(), model: process.env.GEMINI_MODEL || 'default', list: path.basename(file), category, items, profile,
    sharedTitlesBetweenSets: shared, passesT14_atMost1Shared: shared <= 1, sets,
    judgment: { whichSetIsUnexpected: '', pickedWouldNotHaveFound_gladToSee: '', notes: '' },
  }, null, 2));
  fs.writeFileSync(path.join('results', `${base}-key.json`), JSON.stringify({ unexpectedIs: unexpectedIsA ? 'A' : 'B' }, null, 2));

  console.log(`Profile: ${profile.summary}\n`);
  for (const k of ['A', 'B']) {
    console.log(`=== Set ${k} ===`);
    for (const r of sets[k]) console.log(`- ${r.title}${r.year ? ` (${r.year})` : ''} [${r.category}] ${r.creator}\n    ${r.why}`);
  }
  console.log(`\nTitles shared between the two sets: ${shared} (T14 needs at most 1)`);
  console.log(`Saved results/${base}.json (key in ...-key.json, don't open it until you've judged)`);
})().catch((e) => { console.error('ERROR:', e.message); process.exit(2); });
