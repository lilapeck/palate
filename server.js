'use strict';

const path = require('path');
const express = require('express');
const { CATEGORIES, validateItem } = require('./lib/items');
const { lookup, LookupError } = require('./lib/lookup');
const { buildProfile, MAX_ITEMS } = require('./lib/profile');
const { GeminiError } = require('./lib/gemini');
const { recommend, REC_CATEGORIES } = require('./lib/recommend');
const { verifyRecommendation } = require('./lib/verify');
const { describeItem } = require('./lib/describe');

function createApp({ lookupImpl = lookup, profileImpl = buildProfile, recommendImpl = (a) => recommend(a, { verifyImpl: verifyRecommendation }), describeImpl = describeItem } = {}) {
  const app = express();
  app.use(express.json({ limit: '50kb' }));
  app.use(express.static(path.join(__dirname, 'public')));

  app.get('/api/categories', (req, res) => res.json({ categories: CATEGORIES }));

  // Validates a new taste. The server stores nothing; the browser keeps the list.
  app.post('/api/items/validate', (req, res) => {
    const result = validateItem(req.body);
    if (!result.ok) return res.status(400).json({ error: result.error });
    res.json({ item: result.item });
  });

  // Recognizes an item. Failures return a plain message; the client keeps the list and offers manual entry.
  app.get('/api/lookup', async (req, res) => {
    const check = validateItem({ name: req.query.name, category: req.query.category });
    if (!check.ok) return res.status(400).json({ error: check.error });
    try {
      res.json(await lookupImpl(check.item));
    } catch (err) {
      const message = err instanceof LookupError ? err.message : 'Lookup failed.';
      res.status(503).json({ error: message });
    }
  });

  // Writes a short description for an item that has no catalog (food, place, other) or was not found.
  app.post('/api/describe', async (req, res) => {
    const check = validateItem(req.body);
    if (!check.ok) return res.status(400).json({ error: check.error });
    try {
      res.json(await describeImpl(check.item));
    } catch (err) {
      const plain = err instanceof GeminiError;
      res.status(503).json({ error: plain ? err.message : 'Could not write a description.' });
    }
  });

  // Builds the taste profile from the user's whole list (sent by the browser; nothing is stored here).
  app.post('/api/profile', async (req, res) => {
    const raw = req.body && req.body.items;
    if (!Array.isArray(raw) || raw.length > MAX_ITEMS) {
      return res.status(400).json({ error: `Send between 3 and ${MAX_ITEMS} items.` });
    }
    const items = [];
    for (const r of raw) {
      const v = validateItem(r);
      if (!v.ok) return res.status(400).json({ error: v.error });
      items.push(v.item);
    }
    try {
      res.json({ profile: await profileImpl(items) });
    } catch (err) {
      if (err && err.kind === 'too_few') return res.status(400).json({ error: err.message });
      const plain = err instanceof GeminiError || (err && err.kind === 'bad_output');
      res.status(503).json({ error: plain ? err.message : 'Could not build the profile.' });
    }
  });

  // Recommends things for the profile. The browser sends the list and profile; nothing is stored here.
  app.post('/api/recommend', async (req, res) => {
    const { items: rawItems, profile, category, slider } = req.body || {};
    const fail = (error) => res.status(400).json({ error });
    if (!Array.isArray(rawItems) || rawItems.length < 3 || rawItems.length > MAX_ITEMS) return fail(`Send between 3 and ${MAX_ITEMS} items.`);
    if (!REC_CATEGORIES.includes(category)) return fail(`Pick a category: ${REC_CATEGORIES.join(', ')}.`);
    if (typeof slider !== 'number' || !Number.isFinite(slider) || slider < 0 || slider > 100) return fail('The slider must be a number from 0 to 100.');
    const okText = (v, max) => typeof v === 'string' && v.length <= max;
    if (!profile || !okText(profile.summary, 1500) || !okText(profile.connection_note, 1500) || !['strong', 'partial', 'weak'].includes(profile.connection)
      || !Array.isArray(profile.qualities) || profile.qualities.length < 1 || profile.qualities.length > 5
      || !profile.qualities.every((q) => q && okText(q.name, 200) && okText(q.description, 1500))) {
      return fail('Build your taste profile first.');
    }
    const items = [];
    for (const r of rawItems) {
      const v = validateItem(r);
      if (!v.ok) return fail(v.error);
      items.push(v.item);
    }
    try {
      const recommendations = await recommendImpl({ items, profile, category, slider: Math.round(slider) });
      res.json({ recommendations });
    } catch (err) {
      const plain = err instanceof GeminiError || (err && err.kind === 'bad_output');
      res.status(503).json({ error: plain ? err.message : 'Could not get recommendations.' });
    }
  });

  // Malformed JSON and other errors: plain message, no stack trace.
  app.use((err, req, res, next) => {
    const status = err.status && err.status < 500 ? err.status : 500;
    res.status(status).json({ error: status === 500 ? 'Something went wrong.' : 'Bad request.' });
  });
  return app;
}

if (require.main === module) {
  try { process.loadEnvFile(); } catch { /* no .env yet: fine for this issue */ }
  const port = Number(process.env.PORT) || 3000;
  createApp().listen(port, () => console.log(`Palate running at http://localhost:${port}`));
}

module.exports = { createApp };
