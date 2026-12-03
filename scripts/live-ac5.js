'use strict';
// Live check for AC5 (issue #6): does a list with nothing in common get an honest "no single thread" profile?
// Run: npm run live:ac5 -- <label> [runs]   e.g. npm run live:ac5 -- before 5
// Saves results/ac5-<label>-<time>.json with every summary in full so they can be read. Never prints or saves API keys.
const fs = require('fs');
try { process.loadEnvFile(); } catch { /* no .env */ }
const { buildProfile } = require('../lib/profile');
const { validateItem } = require('../lib/items');
const { provenance } = require('../lib/provenance');

// Words an honest summary of a split list would use. A rough proxy only: every summary is saved in full and read by a person.
const SPLIT_WORDS = /\b(no single|no one|not one|no unifying|no common|no shared|nothing (ties|links|connects)|don't (share|connect)|doesn't (share|connect)|do not (share|connect)|separate|unrelated|distinct (groups|worlds)|split|pull(s|ed)? in different|different directions|doesn't (add up|resolve)|don't (add up|resolve)|scattered|disparate|little (in common|thread)|not a single)\b/i;

function load(file) { return JSON.parse(fs.readFileSync(file, 'utf8')).map((it) => validateItem(it).item); }
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));

(async () => {
  const label = process.argv[2] || 'run';
  const runs = Number(process.argv[3]) || 5;
  const lists = [
    { name: 'hard-no-common', file: 'test/fixtures/hard-no-common.json', expect: 'weak' },
    { name: 'lila-sample', file: 'test/fixtures/lila-sample.json', expect: 'not-weak' },
    { name: 'persona-bold', file: 'test/fixtures/persona-bold.json', expect: 'not-weak' },
  ];
  const out = { label, ranAt: new Date().toISOString(), provenance: provenance(), model: process.env.GEMINI_MODEL || 'default', lists: [] };
  for (const l of lists) {
    const items = load(l.file);
    const results = [];
    for (let i = 0; i < runs; i++) {
      try {
        const p = await buildProfile(items);
        const flagged = p.connection === 'weak';
        results.push({ connection: p.connection, flaggedWeak: flagged, summaryNamesSplit: SPLIT_WORDS.test(p.summary + ' ' + p.connection_note), summary: p.summary, connection_note: p.connection_note, qualities: p.qualities.map((q) => q.name) });
      } catch (e) { results.push({ error: e.message }); }
      await sleep(3000);
    }
    const ok = results.filter((r) => !r.error);
    out.lists.push({
      name: l.name, expect: l.expect, runs: results.length, answered: ok.length,
      passFlag: ok.filter((r) => (l.expect === 'weak' ? r.flaggedWeak : !r.flaggedWeak)).length,
      passSummary: l.expect === 'weak' ? ok.filter((r) => r.flaggedWeak && r.summaryNamesSplit).length : null,
      results,
    });
    const L = out.lists[out.lists.length - 1];
    console.log(`${l.name}: answered ${L.answered}/${L.runs}; connection as expected ${L.passFlag}/${L.answered}` + (L.passSummary != null ? `; flagged AND summary names the split ${L.passSummary}/${L.answered}` : ''));
  }
  fs.mkdirSync('results', { recursive: true });
  const file = `results/ac5-${label}-${out.ranAt.replace(/[:.]/g, '-')}.json`;
  fs.writeFileSync(file, JSON.stringify(out, null, 2));
  console.log('Saved', file);
})();
