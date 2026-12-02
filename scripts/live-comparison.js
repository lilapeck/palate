'use strict';
// AC8 comparison. Run: npm run live:comparison -- test/fixtures/lila-sample.json movie
// Makes two sets for the same list and category and hides which is which (Set A / Set B):
//   Palate: taste profile, then 3 recommendations at slider 50
//   Plain:  the SAME Gemini model with a one-line prompt (no profile, no slider)
// Also prints the exact one-line prompt so you can paste it into claude.ai by hand (baseline C).
// Writes results/comparison-<list>-<category>-<time>.json (fill in `ratings`) and a matching -key.json.
// Open the key only after rating. Never prints or saves API keys.
const fs = require('fs');
const path = require('path');
try { process.loadEnvFile(); } catch { /* no .env */ }
const { provenance } = require('../lib/provenance');
const { buildProfile } = require('../lib/profile');
const { recommend } = require('../lib/recommend');
const { verifyRecommendation } = require('../lib/verify');
const { plainPrompt, plainRecommendations, blindShape, alreadyInList } = require('../lib/compare');
const { validateItem } = require('../lib/items');

const SLIDER = 50;
const OUT_DIR = process.env.OUT_DIR || 'results'; // e.g. OUT_DIR=results/comparison-v2
const blank = () => ({ fit: null, surprise: null, explanation: null, note: '' });

(async () => {
  const [file, category = 'movie'] = process.argv.slice(2);
  if (!file) { console.error('Usage: npm run live:comparison -- <list.json> [category]'); process.exit(1); }
  const items = JSON.parse(fs.readFileSync(file, 'utf8')).map((i) => {
    const v = validateItem(i);
    if (!v.ok) throw new Error(`Bad item ${JSON.stringify(i)}: ${v.error}`);
    return v.item;
  });
  const ranAt = new Date().toISOString();
  const profile = await buildProfile(items);
  const palate = await recommend({ items, profile, category, slider: SLIDER }, { verifyImpl: verifyRecommendation });
  const plain = await plainRecommendations(items, category);
  const plainDuplicates = alreadyInList(plain, items);

  const palateIsA = Math.random() < 0.5;
  const sets = palateIsA ? { A: palate.map(blindShape), B: plain.map(blindShape) } : { A: plain.map(blindShape), B: palate.map(blindShape) };
  const prompt = plainPrompt(items, category);
  const base = `comparison-${path.basename(file, '.json')}-${category.replace(/\s+/g, '')}-${ranAt.replace(/[:.]/g, '-')}`;
  fs.mkdirSync(OUT_DIR, { recursive: true });
  fs.writeFileSync(path.join(OUT_DIR, `${base}.json`), JSON.stringify({
    ranAt, provenance: provenance(), model: process.env.GEMINI_MODEL || 'default', list: path.basename(file), category, paletteSlider: SLIDER,
    instructions: 'Rate each set 1-5 on fit (would I like these?), surprise (would I have found them myself? higher = less obvious) and explanation (convincing, specific?). Add one sentence in note. Then paste the claude.ai answer under claudeChat.answer and rate it too.',
    items, sets,
    claudeChat: { prompt, answer: '' },
    ratings: { A: blank(), B: blank(), claudeChat: blank() },
  }, null, 2));
  fs.writeFileSync(path.join(OUT_DIR, `${base}-key.json`), JSON.stringify({ palateIs: palateIsA ? 'A' : 'B', plainRecsAlreadyInYourList: plainDuplicates }, null, 2));

  for (const k of ['A', 'B']) {
    console.log(`=== Set ${k} ===`);
    for (const r of sets[k]) console.log(`- ${r.title}${r.year ? ` (${r.year})` : ''} ${r.creator}\n    ${r.why}`);
  }
  console.log(`\nPrompt for claude.ai (baseline C):\n${prompt}`);
  console.log(`\nSaved ${OUT_DIR}/${base}.json (key in ...-key.json: don't open until you've rated)`);
})().catch((e) => { console.error('ERROR:', e.message); process.exit(2); });
