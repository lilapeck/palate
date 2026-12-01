'use strict';
// Summarizes your ratings. Run after rating: npm run compare:summary
// Reads results/comparison-*.json plus the matching -key.json files. Prints means and per-list winners.
const fs = require('fs');
const { summarize } = require('../lib/compare');

const files = fs.readdirSync('results').filter((f) => f.startsWith('comparison-') && !f.endsWith('-key.json') && f.endsWith('.json'));
const data = files.map((f) => {
  const r = JSON.parse(fs.readFileSync(`results/${f}`, 'utf8'));
  return {
  label: f.replace(/^comparison-|-\d{4}-.*$/g, ''),
  ratings: r.ratings,
  claudeAnswered: Boolean(r.claudeChat && r.claudeChat.answer && r.claudeChat.answer.trim()),
  key: JSON.parse(fs.readFileSync(`results/${f.replace('.json', '-key.json')}`, 'utf8')),
  };
});
const out = summarize(data);
console.log(JSON.stringify(out, null, 2));
fs.writeFileSync('results/comparison-summary.txt', JSON.stringify({ summarizedAt: new Date().toISOString(), ...out }, null, 2));
