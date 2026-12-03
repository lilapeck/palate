'use strict';
// Issue #7: repeat the live, code-checkable criteria several times and report pass rates (not single runs).
// Run: npm run live:repeat -- [trials]   (default 4). Uses the real Gemini + catalogs, so it costs free-tier quota; calls are paced.
// Each trial, on Lila's sample list: build a profile; for movies and artists move the slider 0 -> 50 -> 100 -> 0 (as the page does,
// sending what was already shown); then write descriptions for four items. Saves results/repeat-<time>.json. Never prints or saves keys.
const fs = require('fs');
try { process.loadEnvFile(); } catch { /* no .env */ }
const { provenance } = require('../lib/provenance');
const { buildProfile } = require('../lib/profile');
const { recommend, sameMaker, norm } = require('../lib/recommend');
const { verifyRecommendation } = require('../lib/verify');
const { describeItem } = require('../lib/describe');
const { validateItem } = require('../lib/items');

const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
const PAUSE = 4000;
const DESCRIBE = [
  { name: 'united states of america', category: 'place' },
  { name: 'sushi', category: 'food' },
  { name: 'Copenhagen', category: 'place' },
  { name: 'jazz', category: 'other' },
];

(async () => {
  const trials = Number(process.argv[2]) || 4;
  const items = JSON.parse(fs.readFileSync('test/fixtures/lila-sample.json', 'utf8')).map((i) => validateItem(i).item);
  const owned = new Set(items.map((i) => norm(i.name)));
  const out = { ranAt: new Date().toISOString(), provenance: provenance(), model: process.env.GEMINI_MODEL || 'default', trials: [] };

  for (let t = 1; t <= trials; t++) {
    const trial = { n: t, sets: [], descriptions: [] };
    try {
      const profile = await buildProfile(items);
      await sleep(PAUSE);
      for (const category of ['movie', 'artist']) {
        let avoid = [];
        const titlesSeen = [];
        for (const slider of [0, 50, 100, 0]) {
          const set = { category, slider };
          try {
            const recs = await recommend({ items, profile, category, slider, avoid }, { verifyImpl: verifyRecommendation });
            let pairs = 0;
            for (let i = 0; i < recs.length; i++) for (let j = i + 1; j < recs.length; j++) if (sameMaker(recs[i], recs[j])) pairs++;
            const titles = recs.map((r) => norm(r.title));
            Object.assign(set, {
              count: recs.length,
              threePicks: recs.length === 3,
              distinctCreators: pairs === 0,
              notInList: titles.every((x) => !owned.has(x)),
              newTitles: titles.every((x) => !titlesSeen.includes(x)),
              allVerified: recs.every((r) => r.verified === true),
              explained: recs.every((r) => r.why && r.fits && r.fits.length > 0),
              picks: recs.map((r) => `${r.title}${r.creator ? ' / ' + r.creator : ''}`),
            });
            titlesSeen.push(...titles);
            avoid = [...avoid, ...recs.map((r) => ({ title: r.title, creator: r.creator, category: r.category }))];
          } catch (e) { set.error = e.message; }
          trial.sets.push(set);
          console.log(`trial ${t} ${category}@${slider}: ${set.error ? 'ERROR ' + set.error : set.picks.join(' | ')}`);
          await sleep(PAUSE);
        }
      }
    } catch (e) { trial.error = e.message; console.log(`trial ${t}: ERROR ${e.message}`); }
    for (const d of DESCRIBE) {
      try { const r = await describeItem(d); trial.descriptions.push({ ...d, described: Boolean(r && r.recognized && r.description) }); }
      catch (e) { trial.descriptions.push({ ...d, described: false, error: e.message }); }
      await sleep(PAUSE);
    }
    out.trials.push(trial);
  }

  const sets = out.trials.flatMap((t) => t.sets);
  const ok = sets.filter((s) => !s.error);
  const desc = out.trials.flatMap((t) => t.descriptions);
  const rate = (arr, f) => ({ pass: arr.filter(f).length, of: arr.length });
  out.summary = {
    sets: { attempted: sets.length, returned: ok.length, errored: sets.length - ok.length },
    threePicks: rate(ok, (s) => s.threePicks),
    distinctCreators: rate(ok, (s) => s.distinctCreators),
    notInList: rate(ok, (s) => s.notInList),
    newTitlesAcrossSliderMoves: rate(ok, (s) => s.newTitles),
    allPicksCatalogVerified: rate(ok, (s) => s.allVerified),
    everyPickExplainedAndCited: rate(ok, (s) => s.explained),
    descriptionsWritten: rate(desc, (d) => d.described),
  };
  fs.mkdirSync('results', { recursive: true });
  const file = `results/repeat-${out.ranAt.replace(/[:.]/g, '-')}.json`;
  fs.writeFileSync(file, JSON.stringify(out, null, 2));
  console.log('\n' + JSON.stringify(out.summary, null, 2) + '\nSaved ' + file);
})().catch((e) => { console.error('ERROR:', e.message); process.exit(2); });
