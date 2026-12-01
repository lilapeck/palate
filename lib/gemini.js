'use strict';

// Minimal Gemini client: one call that returns parsed JSON. The key is sent in a header,
// never in the URL, and is never included in error messages.

const TIMEOUT_MS = 45000;
const RETRY_WAITS_MS = [1500, 4000];
const DEFAULT_MODEL = 'gemini-3.5-flash-lite';

class GeminiError extends Error {
  constructor(message, kind) { super(message); this.kind = kind; }
}

const defaultSleep = (ms) => new Promise((r) => setTimeout(r, ms));

async function generateJson({ system, prompt, schema, temperature = 0.8 }, { fetchImpl = fetch, env = process.env, sleep = defaultSleep } = {}) {
  const key = env.GEMINI_API_KEY;
  if (!key || key.includes('your-')) {
    throw new GeminiError('Palate’s AI is not set up (no Gemini key on the server).', 'not_configured');
  }
  const model = env.GEMINI_MODEL || DEFAULT_MODEL;
  const url = `https://generativelanguage.googleapis.com/v1beta/models/${encodeURIComponent(model)}:generateContent`;
  const body = JSON.stringify({
    ...(system ? { systemInstruction: { parts: [{ text: system }] } } : {}),
    contents: [{ role: 'user', parts: [{ text: prompt }] }],
    generationConfig: { responseMimeType: 'application/json', responseSchema: schema, temperature },
  });

  let lastKind = 'upstream';
  for (let attempt = 0; attempt <= RETRY_WAITS_MS.length; attempt++) {
    if (attempt > 0) await sleep(RETRY_WAITS_MS[attempt - 1]);
    let res;
    try {
      res = await fetchImpl(url, {
        method: 'POST',
        headers: { 'content-type': 'application/json', 'x-goog-api-key': key },
        body,
        signal: AbortSignal.timeout(TIMEOUT_MS),
      });
    } catch (err) {
      const timedOut = err && (err.name === 'TimeoutError' || err.name === 'AbortError');
      lastKind = timedOut ? 'timeout' : 'network';
      continue;
    }
    if (res.status === 429) { lastKind = 'rate_limit'; continue; }
    if (res.status === 503 || res.status === 500) { lastKind = 'overloaded'; continue; }
    if (res.status === 400 || res.status === 403) {
      throw new GeminiError('Gemini rejected the request. The key or model setting may be wrong.', 'rejected');
    }
    if (!res.ok) { lastKind = 'upstream'; continue; }

    let data;
    try { data = await res.json(); } catch { throw new GeminiError('Gemini sent an unreadable answer.', 'bad_output'); }
    const text = data && data.candidates && data.candidates[0] && data.candidates[0].content
      && data.candidates[0].content.parts && data.candidates[0].content.parts.map((p) => p.text || '').join('');
    if (!text) throw new GeminiError('Gemini returned no answer. Try again.', 'bad_output');
    try { return JSON.parse(text); }
    catch { throw new GeminiError('Gemini’s answer was not valid JSON. Try again.', 'bad_output'); }
  }
  const messages = {
    overloaded: 'Gemini is very busy right now. Please try again in a minute.',
    rate_limit: 'The free Gemini limit was reached. Please wait a minute and try again.',
    timeout: 'Gemini took too long to answer. Please try again.',
    network: 'Could not reach Gemini. Check your connection and try again.',
    upstream: 'Gemini had a problem. Please try again.',
  };
  throw new GeminiError(messages[lastKind], lastKind);
}

module.exports = { generateJson, GeminiError, DEFAULT_MODEL };
