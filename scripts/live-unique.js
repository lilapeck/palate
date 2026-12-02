'use strict';
// Live check: moving the slider through all three stops (and re-asking) never repeats a title or creator.
// Run: npm run live:unique   Saves results/unique-across-slider-<time>.json. Never prints or saves API keys.
const fs = require('fs');
try { process.loadEnvFile(); } catch { /* no .env */ }
const { provenance } = require('../lib/provenance');
const { buildProfile } = require('../lib/profile');
const { recommend, norm } = require('../lib/recommend');
const { verifyRecommendation } = require('../lib/verify');
const { validateItem } = require('../lib/items');

(async () => {
  const items = JSON.parse(fs.readFileSync('test/fixtures/lila-sample.json', 'utf8')).map((i) => validateItem(i).item);
  const profile = await buildProfile(items);
  const results = [];
  for (const category of ['movie', 'tv show', 'artist']) {
    let avoid = [];
    const rounds = [];
    for (const slider of [0, 50, 100, 0]) { // the last 0 re-asks the first stop
      let recs;
      try { recs = await recommend({ items, profile, category, slider, avoid }, { verifyImpl: verifyRecommendation }); }
      catch (e) { rounds.push({ slider, error: e.message }); console.log(`${category} @${slider}: ERROR ${e.message}`); continue; }
      avoid = [...avoid, ...recs.map((r) => ({ title: r.title, creator: r.creator, category: r.category }))];
      rounds.push({ slider, picks: recs.map((r) => `${r.title}${r.creator ? ' / ' + r.creator : ''}`) });
      console.log(`${category} @${slider}: ${recs.map((r) => r.title).join(' | ')}`);
    }
    const all = rounds.flatMap((r) => r.picks || []);
    const titles = all.map((p) => norm(p.split(' / ')[0]));
    results.push({ category, rounds, picks: all.length, repeatedTitles: titles.length - new Set(titles).size });
    console.log(`  -> ${all.length} picks, repeated titles: ${titles.length - new Set(titles).size}`);
  }
  fs.mkdirSync('results', { recursive: true });
  fs.writeFileSync(`results/unique-across-slider-${new Date().toISOString().replace(/[:.]/g, '-')}.json`, JSON.stringify({ ranAt: new Date().toISOString(), provenance: provenance(), model: process.env.GEMINI_MODEL || 'default', results }, null, 2));
})().catch((e) => { console.error('ERROR:', e.message); process.exit(2); });
