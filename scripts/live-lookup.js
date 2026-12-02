'use strict';
// Live smoke test: calls the real lookup services. Run: npm run live:lookup
// Saves results/live-lookup.json. Never prints or saves API keys.
const fs = require('fs');
const path = require('path');
try { process.loadEnvFile(); } catch { /* no .env */ }
const { provenance } = require('../lib/provenance');
const { lookup } = require('../lib/lookup');

const cases = [
  ['T3 book', { name: 'Normal People', category: 'book' }],
  ['T4 artist', { name: 'Clairo', category: 'artist' }],
  ['T4 song', { name: 'Sofia', category: 'song' }],
  ['T5 ambiguous movie', { name: 'Heat', category: 'movie' }],
  ['TV show', { name: 'Normal People', category: 'tv show' }],
  ['T6 made-up item', { name: 'qzxv blorptangle yelmoon', category: 'book' }],
  ['T7 place (no lookup)', { name: 'Copenhagen', category: 'place' }],
];

(async () => {
  const out = [];
  for (const [label, item] of cases) {
    try {
      const r = await lookup(item);
      console.log(`${label}: ${r.status} (${r.candidates.length})`, r.candidates.slice(0, 3).map((c) => `${c.title} / ${c.creator || '-'} / ${c.year || '-'}`));
      out.push({ label, item, status: r.status, candidates: r.candidates });
    } catch (e) {
      console.log(`${label}: ERROR ${e.kind}: ${e.message}`);
      out.push({ label, item, error: e.message });
    }
  }
  fs.mkdirSync(path.join(__dirname, '..', 'results'), { recursive: true });
  fs.writeFileSync(path.join(__dirname, '..', 'results', 'live-lookup.json'), JSON.stringify({ ranAt: new Date().toISOString(), provenance: provenance(), out }, null, 2));
})();
