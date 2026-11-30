'use strict';

const path = require('path');
const express = require('express');
const { CATEGORIES, validateItem } = require('./lib/items');
const { lookup, LookupError } = require('./lib/lookup');

function createApp({ lookupImpl = lookup } = {}) {
  const app = express();
  app.use(express.json({ limit: '10kb' }));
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
