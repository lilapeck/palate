'use strict';
// Live checks for the 2026-12-01 user-testing feedback. Run: npm run live:feedback
// 1) books for a music-heavy list at slider 0 / 50 / 100: every pick must verify as a real book
// 2) the three slider stops should give clearly different sets (titles shared between stops)
// 3) AI-written descriptions for common items (sushi, pasta, Copenhagen) and an unknown one
// Saves results/feedback-fixes-<time>.json. Never prints or saves API keys.
const fs = require('fs');
try { process.loadEnvFile(); } catch { /* no .env */ }
const { provenance } = require('../lib/provenance');
const { buildProfile } = require('../lib/profile');
const { recommend, sharedTitles } = require('../lib/recommend');
const { verifyRecommendation } = require('../lib/verify');
const { describeItem } = require('../lib/describe');
const { validateItem } = require('../lib/items');

(async () => {
  const items = JSON.parse(fs.readFileSync('test/fixtures/folk-list.json', 'utf8')).map((i) => validateItem(i).item);
  const out = { ranAt: new Date().toISOString(), provenance: provenance(), model: process.env.GEMINI_MODEL || 'default', slider: {}, describe: {} };
  const profile = await buildProfile(items);
  for (const slider of [0, 50, 100]) {
    const recs = await recommend({ items, profile, category: 'book', slider }, { verifyImpl: verifyRecommendation });
    out.slider[slider] = recs.map((r) => ({ title: r.title, creator: r.creator, year: r.year, verified: r.verified === true, why: r.why }));
    console.log(`slider ${slider}:`, recs.map((r) => `${r.title} (${r.creator}, ${r.year})${r.verified ? ' ✓' : ' ?'}`).join(' | '));
  }
  const s = out.slider;
  out.sharedTitles = { '0_vs_50': sharedTitles(s[0], s[50]), '50_vs_100': sharedTitles(s[50], s[100]), '0_vs_100': sharedTitles(s[0], s[100]) };
  console.log('shared titles between stops:', out.sharedTitles);
  for (const [name, category] of [['sushi', 'food'], ['pasta', 'food'], ['Copenhagen', 'place'], ['qzxv blorp yelmoon', 'other']]) {
    out.describe[name] = await describeItem({ name, category });
    console.log(`describe ${name}:`, JSON.stringify(out.describe[name]));
  }
  fs.mkdirSync('results', { recursive: true });
  fs.writeFileSync(`results/feedback-fixes-${out.ranAt.replace(/[:.]/g, '-')}.json`, JSON.stringify(out, null, 2));
})().catch((e) => { console.error('ERROR:', e.message); process.exit(2); });
