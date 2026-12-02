'use strict';
// Live check that the 3 recommendations in a set are by 3 different creators.
// Run: npm run live:distinct   Saves results/distinct-creators-<time>.json. Never prints or saves API keys.
const fs = require('fs');
try { process.loadEnvFile(); } catch { /* no .env */ }
const { provenance } = require('../lib/provenance');
const { buildProfile } = require('../lib/profile');
const { recommend, sameMaker, norm } = require('../lib/recommend');
const { verifyRecommendation } = require('../lib/verify');
const { validateItem } = require('../lib/items');

(async () => {
  const items = JSON.parse(fs.readFileSync('test/fixtures/folk-list.json', 'utf8')).map((i) => validateItem(i).item);
  const profile = await buildProfile(items);
  const runs = [];
  for (const [category, slider] of [['artist', 0], ['artist', 50], ['artist', 100], ['random', 0], ['random', 50], ['random', 100], ['book', 0], ['book', 50], ['book', 100]]) {
    let recs;
    try { recs = await recommend({ items, profile, category, slider }, { verifyImpl: verifyRecommendation }); }
    catch (e) { runs.push({ category, slider, error: e.message }); console.log(`${category} @${slider}: ERROR ${e.message}`); continue; }
    let duplicates = 0;
    for (let i = 0; i < recs.length; i++) for (let j = i + 1; j < recs.length; j++) if (sameMaker(recs[i], recs[j])) duplicates++;
    const distinctTitles = new Set(recs.map((r) => norm(r.title))).size === recs.length;
    runs.push({ category, slider, count: recs.length, distinctTitles, sameCreatorPairs: duplicates, picks: recs.map((r) => `${r.title}${r.creator ? ' / ' + r.creator : ''} [${r.category}]`) });
    console.log(`${category} @${slider}: ${recs.length} picks, same-creator pairs: ${duplicates}\n   ${runs[runs.length - 1].picks.join('\n   ')}`);
  }
  fs.mkdirSync('results', { recursive: true });
  fs.writeFileSync(`results/distinct-creators-${new Date().toISOString().replace(/[:.]/g, '-')}.json`, JSON.stringify({ ranAt: new Date().toISOString(), provenance: provenance(), model: process.env.GEMINI_MODEL || 'default', runs }, null, 2));
  console.log(`\nsets with a repeated creator: ${runs.filter((r) => r.sameCreatorPairs > 0).length} of ${runs.filter((r) => !r.error).length} returned; errors: ${runs.filter((r) => r.error).length}`);
})().catch((e) => { console.error('ERROR:', e.message); process.exit(2); });
