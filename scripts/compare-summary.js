'use strict';
// Summarizes your ratings. Run after rating: npm run compare:summary -- results/comparison-v2
// Reads comparison-*.json plus the matching -key.json files in that folder (default: results).
// Writes comparison-summary.txt next to them. Names the file if one has a JSON typo.
const fs = require('fs');
const path = require('path');
const { summarize } = require('../lib/compare');

const dir = process.argv[2] || 'results';
const read = (f) => {
  try { return JSON.parse(fs.readFileSync(path.join(dir, f), 'utf8')); }
  catch (e) { console.error(`Cannot read ${path.join(dir, f)}: ${e.message}\nOpen that file and look for an extra or missing comma or brace near the line it names.`); process.exit(1); }
};
const files = fs.readdirSync(dir).filter((f) => f.startsWith('comparison-') && !f.endsWith('-key.json') && f.endsWith('Z.json'));
if (!files.length) { console.error(`No comparison files in ${dir}`); process.exit(1); }
const data = files.map((f) => {
  const r = read(f);
  return {
    label: f.replace(/^comparison-|-\d{4}-.*$/g, ''),
    ratings: r.ratings,
    claudeAnswered: Boolean(r.claudeChat && r.claudeChat.answer && r.claudeChat.answer.trim()),
    key: read(f.replace('.json', '-key.json')),
  };
});
const out = summarize(data);
console.log(JSON.stringify(out, null, 2));
fs.writeFileSync(path.join(dir, 'comparison-summary.txt'), JSON.stringify({ summarizedAt: new Date().toISOString(), provenance: require('../lib/provenance').provenance(), ...out }, null, 2));
