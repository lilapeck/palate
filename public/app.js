const STORAGE_KEY = 'palate.tastes';
const NO_LOOKUP = ['place', 'food', 'other'];
const $ = (id) => document.getElementById(id);
const form = $('add-form'), nameInput = $('name'), categorySelect = $('category');
const message = $('message'), list = $('list'), count = $('count'), step = $('step');
const buildBtn = $('build'), buildHint = $('build-hint'), profileBox = $('profile');
const MIN_FOR_PROFILE = 3;
const recsPanel = $('recs-panel'), recCategory = $('rec-category'), slider = $('slider'), recommendBtn = $('recommend'), recsBox = $('recs');
const REC_CATEGORIES = ['movie', 'tv show', 'book', 'artist', 'place', 'food', 'random'];
let currentProfile = null;

function clearProfile() {
  currentProfile = null;
  profileBox.replaceChildren();
  recsBox.replaceChildren();
  recsPanel.hidden = true;
}

let tastes = load();

function load() {
  try {
    const saved = JSON.parse(localStorage.getItem(STORAGE_KEY));
    return Array.isArray(saved) ? saved : [];
  } catch { return []; }
}
function save() {
  try { localStorage.setItem(STORAGE_KEY, JSON.stringify(tastes)); }
  catch { message.textContent = 'Could not save to this browser, so your list will not persist.'; }
}

function el(tag, props = {}, ...children) {
  const node = Object.assign(document.createElement(tag), props);
  node.append(...children);
  return node;
}

function render() {
  count.textContent = tastes.length;
  buildBtn.disabled = tastes.length < MIN_FOR_PROFILE;
  buildHint.textContent = tastes.length < MIN_FOR_PROFILE ? `Add at least ${MIN_FOR_PROFILE} items (you have ${tastes.length}).` : '';
  list.replaceChildren(...tastes.map((t, i) => {
    const detail = t.match
      ? [t.match.creator, t.match.year].filter(Boolean).join(', ')
      : t.manual ? `described manually: ${t.description}` : '';
    const label = el('span', {}, t.name, el('span', { className: 'tag' }, t.category));
    if (detail) label.append(el('div', { className: 'detail' }, detail));
    const remove = el('button', { type: 'button', textContent: 'Remove' });
    remove.setAttribute('aria-label', `Remove ${t.name}`);
    remove.addEventListener('click', () => { tastes.splice(i, 1); save(); clearProfile(); render(); });
    return el('li', {}, label, remove);
  }));
}

async function api(path, options) {
  const res = await fetch(path, options);
  const data = await res.json().catch(() => ({}));
  return { ok: res.ok, data };
}

async function saveItem(payload) {
  const { ok, data } = await api('/api/items/validate', {
    method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(payload),
  });
  if (!ok) { message.textContent = data.error || 'Could not save that item.'; return false; }
  tastes.push(data.item);
  save();
  clearProfile();
  render();
  step.replaceChildren();
  nameInput.value = '';
  nameInput.focus();
  return true;
}

function showChoices(pending, candidates) {
  const buttons = candidates.map((c) => {
    const text = [c.title, [c.creator, c.year].filter(Boolean).join(', ')].filter(Boolean).join(' — ');
    const b = el('button', { type: 'button', className: 'choice' }, text);
    if (c.summary) b.append(el('div', { className: 'detail' }, c.summary));
    b.addEventListener('click', () => saveItem({ ...pending, match: c }));
    return b;
  });
  const none = el('button', { type: 'button', textContent: 'None of these: I’ll describe it myself' });
  none.addEventListener('click', () => showDescribe(pending, 'No problem. Add a short description instead.'));
  step.replaceChildren(
    el('p', {}, candidates.length === 1 ? `Is this "${pending.name}"?` : `Which one is "${pending.name}"?`),
    ...buttons, none);
}

function showDescribe(pending, intro) {
  const box = el('textarea', { id: 'description', rows: 3, maxLength: 300, placeholder: 'A short description, e.g. "quiet indie folk, feels like a rainy Sunday"' });
  box.setAttribute('aria-label', 'Description');
  const saveBtn = el('button', { type: 'button', textContent: 'Save with description' });
  saveBtn.addEventListener('click', () => {
    message.textContent = '';
    saveItem({ ...pending, manual: true, description: box.value });
  });
  const cancel = el('button', { type: 'button', textContent: 'Cancel' });
  cancel.addEventListener('click', () => { step.replaceChildren(); message.textContent = ''; });
  step.replaceChildren(el('p', {}, intro), box, el('div', { className: 'row' }, saveBtn, cancel));
  box.focus();
}

form.addEventListener('submit', async (e) => {
  e.preventDefault();
  message.textContent = '';
  step.replaceChildren();
  const pending = { name: nameInput.value, category: categorySelect.value };
  try {
    const check = await api('/api/items/validate', {
      method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(pending),
    });
    if (!check.ok) { message.textContent = check.data.error; return; }
    pending.name = check.data.item.name;

    if (NO_LOOKUP.includes(pending.category)) {
      showDescribe(pending, `Palate can't look up ${pending.category === 'other' ? 'this kind of item' : pending.category + 's'}. Add a short description so it knows what you mean.`);
      return;
    }
    const found = await api(`/api/lookup?${new URLSearchParams(pending)}`);
    if (!found.ok) {
      showDescribe(pending, `${found.data.error || 'Lookup failed.'} Your list is safe. You can describe it yourself instead.`);
    } else if (found.data.status === 'found') {
      showChoices(pending, found.data.candidates);
    } else {
      showDescribe(pending, `Couldn't recognize "${pending.name}". Add a short description so Palate knows what it is.`);
    }
  } catch {
    message.textContent = 'Could not reach the Palate server.';
  }
});

function showProfile(p) {
  currentProfile = p;
  recsPanel.hidden = false;
  recsBox.replaceChildren();
  const nodes = [el('h2', {}, 'Your taste profile'), el('p', {}, p.summary)];
  nodes.push(el('p', { className: p.connection === 'weak' ? 'weak' : 'detail' },
    `Connection: ${p.connection}. ${p.connection_note}`));
  for (const q of p.qualities) {
    nodes.push(el('div', { className: 'quality' },
      el('strong', {}, q.name), el('div', {}, q.description),
      el('div', { className: 'detail' }, `From: ${q.items.join(', ')}`)));
  }
  profileBox.replaceChildren(...nodes);
}

buildBtn.addEventListener('click', async () => {
  message.textContent = '';
  buildBtn.disabled = true;
  profileBox.replaceChildren(el('p', { className: 'detail' }, 'Reading your list\u2026 this can take up to a minute.'));
  try {
    const { ok, data } = await api('/api/profile', {
      method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ items: tastes }),
    });
    if (!ok) { profileBox.replaceChildren(); message.textContent = data.error || 'Could not build the profile.'; }
    else showProfile(data.profile);
  } catch {
    profileBox.replaceChildren();
    message.textContent = 'Could not reach the Palate server.';
  } finally {
    buildBtn.disabled = tastes.length < MIN_FOR_PROFILE;
  }
});

recCategory.replaceChildren(...REC_CATEGORIES.map((c) => new Option(c, c)));

function sliderLabel(n) { return n <= 25 ? 'familiar' : n <= 60 ? 'adjacent' : 'unexpected'; }

function showRecs(recs, n) {
  recsBox.replaceChildren(
    el('p', { className: 'detail' }, `Slider at ${n} (${sliderLabel(n)}).`),
    ...recs.map((r) => el('div', { className: 'rec' },
      el('strong', {}, r.title),
      el('span', { className: 'tag' }, r.category),
      el('div', { className: 'detail' }, [r.creator, r.year].filter(Boolean).join(', ')),
      el('p', {}, el('em', {}, 'Why this fits you: '), r.why),
      el('div', { className: 'detail' }, `Connects to: ${r.fits.join(', ')}`))));
}

recommendBtn.addEventListener('click', async () => {
  message.textContent = '';
  if (!currentProfile) return;
  recommendBtn.disabled = true;
  const n = Number(slider.value);
  recsBox.replaceChildren(el('p', { className: 'detail' }, 'Finding recommendations\u2026 this can take up to a minute.'));
  try {
    const { ok, data } = await api('/api/recommend', {
      method: 'POST', headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ items: tastes, profile: currentProfile, category: recCategory.value, slider: n }),
    });
    if (!ok) { recsBox.replaceChildren(); message.textContent = data.error || 'Could not get recommendations.'; }
    else showRecs(data.recommendations, n);
  } catch {
    recsBox.replaceChildren();
    message.textContent = 'Could not reach the Palate server.';
  } finally {
    recommendBtn.disabled = false;
  }
});

async function init() {
  try {
    const { data } = await api('/api/categories');
    categorySelect.replaceChildren(...data.categories.map((c) => new Option(c, c)));
  } catch {
    message.textContent = 'Could not reach the Palate server.';
  }
  render();
}
init();
