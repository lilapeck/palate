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
  delete document.body.dataset.stage;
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
  const node = document.createElement(tag);
  for (const [k, v] of Object.entries(props)) {
    if (k === 'role' || k === 'style' || k.startsWith('aria-')) node.setAttribute(k, v);
    else node[k] = v;
  }
  node.append(...children);
  return node;
}

const ICONS = { x: '<path d="M6 6l12 12M18 6L6 18"/>' };
function icon(name) {
  const svg = document.createElementNS('http://www.w3.org/2000/svg', 'svg');
  svg.setAttribute('viewBox', '0 0 24 24');
  svg.setAttribute('class', 'icon');
  svg.setAttribute('aria-hidden', 'true');
  svg.innerHTML = ICONS[name];
  return svg;
}

function loading(text) {
  return el('div', { className: 'loading', role: 'status' },
    el('span', { className: 'dots', 'aria-hidden': 'true' }, el('i'), el('i'), el('i')), text);
}

function render() {
  count.textContent = tastes.length;
  buildBtn.disabled = tastes.length < MIN_FOR_PROFILE;
  buildHint.textContent = tastes.length < MIN_FOR_PROFILE ? `Add at least ${MIN_FOR_PROFILE} items (you have ${tastes.length}).` : '';
  list.replaceChildren(...tastes.map((t, i) => {
    const detail = t.match
      ? [t.match.creator, t.match.year].filter(Boolean).join(', ')
      : t.manual ? `${t.aiWritten ? 'written by Palate' : 'described manually'}: ${t.description}` : '';
    const label = el('div', {}, el('span', { className: 'taste-name' }, t.name), el('span', { className: 'tag' }, t.category));
    if (detail) label.append(el('div', { className: 'detail' }, detail));
    const remove = el('button', { type: 'button', className: 'btn btn-ghost' }, icon('x'), 'Remove');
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
  none.addEventListener('click', () => showDescribe(pending, 'No problem. Let Palate write a description, or write your own.'));
  step.replaceChildren(
    el('p', {}, candidates.length === 1 ? `Is this "${pending.name}"?` : `Which one is "${pending.name}"?`),
    ...buttons, none);
}

function showDescribe(pending, intro, { autoWrite = false } = {}) {
  let aiWritten = false;
  const box = el('textarea', { id: 'description', rows: 3, maxLength: 300, placeholder: 'A short description, e.g. "quiet indie folk, feels like a rainy Sunday"' });
  box.setAttribute('aria-label', 'Description');
  box.addEventListener('input', () => { aiWritten = false; }); // once edited, it is the user's own wording
  const status = el('div', { className: 'detail', role: 'status' });
  const saveBtn = el('button', { type: 'button', textContent: 'Save with description' });
  saveBtn.addEventListener('click', () => {
    message.textContent = '';
    saveItem({ ...pending, manual: true, description: box.value, aiWritten });
  });
  const cancel = el('button', { type: 'button', textContent: 'Cancel' });
  cancel.addEventListener('click', () => { step.replaceChildren(); message.textContent = ''; });
  const editor = el('div', { className: 'editor', hidden: true }, box, status, el('div', { className: 'row' }, saveBtn, cancel));

  async function writeForMe() {
    aiBtn.disabled = true;
    editor.hidden = false;
    status.replaceChildren(loading('Writing a description\u2026'));
    let result;
    try { result = await api('/api/describe', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ name: pending.name, category: pending.category }) }); }
    catch { result = { ok: false, data: { error: 'Could not reach the Palate server.' } }; }
    aiBtn.disabled = false;
    if (result.ok && result.data.recognized) {
      box.value = result.data.description;
      aiWritten = true;
      status.textContent = 'Written by Palate. Change it if it\u2019s off, then save.';
    } else {
      aiWritten = false;
      status.textContent = result.ok
        ? 'Palate isn\u2019t sure what that is. Please describe it yourself.'
        : `${result.data.error || 'Could not write a description.'} You can write your own.`;
    }
    box.focus();
  }

  const aiBtn = el('button', { type: 'button', textContent: 'Write it for me' });
  aiBtn.addEventListener('click', writeForMe);
  const ownBtn = el('button', { type: 'button', textContent: 'I\u2019ll write my own' });
  ownBtn.addEventListener('click', () => { aiWritten = false; box.value = ''; status.textContent = ''; editor.hidden = false; box.focus(); });
  step.replaceChildren(el('p', {}, intro), el('div', { className: 'row' }, aiBtn, ownBtn), editor);
  if (autoWrite) writeForMe();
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
      showDescribe(pending, `There's no catalog for ${pending.category === 'other' ? 'this kind of item' : pending.category + 's'}, so Palate will write a short description for you. Change it if it's off, or write your own.`, { autoWrite: true });
      return;
    }
    const found = await api(`/api/lookup?${new URLSearchParams(pending)}`);
    if (!found.ok) {
      showDescribe(pending, `${found.data.error || 'Lookup failed.'} Your list is safe. Let Palate write a description, or write your own.`);
    } else if (found.data.status === 'found') {
      showChoices(pending, found.data.candidates);
    } else {
      showDescribe(pending, `Couldn't find "${pending.name}" in the catalog. Let Palate write a description, or write your own.`);
    }
  } catch {
    message.textContent = 'Could not reach the Palate server.';
  }
});

function showProfile(p) {
  currentProfile = p;
  document.body.dataset.stage = 'profile';
  recsPanel.hidden = false;
  recsBox.replaceChildren();
  const qualities = el('div', { className: 'qualities' }, ...p.qualities.map((q, i) =>
    el('div', { className: 'quality', style: `animation-delay: ${0.1 + i * 0.07}s` },
      el('span', { className: 'quality-num' }, `No. ${i + 1}`),
      el('h3', {}, q.name),
      el('p', {}, q.description),
      el('div', { className: 'sources' }, el('span', { className: 'label' }, 'From'),
        ...q.items.map((name) => el('span', { className: 'chip' }, name))))));
  profileBox.replaceChildren(
    el('p', { className: 'profile-summary' }, p.summary),
    el('div', { className: 'thread' },
      el('span', { className: `pill ${p.connection === 'weak' ? 'weak' : ''}` }, `Connection: ${p.connection}`),
      el('p', {}, p.connection_note)),
    qualities);
}

buildBtn.addEventListener('click', async () => {
  message.textContent = '';
  buildBtn.disabled = true;
  profileBox.replaceChildren(loading('Reading your list\u2026 this can take up to a minute.'));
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

function sliderLabel(n) { return n <= 25 ? 'familiar' : n <= 75 ? 'a step further' : 'unexpected'; }

function showRecs(recs, n) {
  recsBox.replaceChildren(
    el('p', { className: 'wander' }, `Wandering: ${sliderLabel(n)}`),
    el('div', { className: 'rec-grid' }, ...recs.map((r, i) => el('article', { className: 'rec' },
      el('div', { className: 'rec-top' }, el('span', { className: 'tag' }, r.category), el('span', { className: 'rec-no' }, `No. ${i + 1}`)),
      el('h3', {}, r.title),
      el('div', { className: 'detail' }, [r.creator, r.year].filter(Boolean).join(', ')),
      el('p', { className: 'rec-why' }, el('strong', {}, 'Why this fits you'), r.why),
      el('div', { className: 'sources' }, el('span', { className: 'label' }, 'Connects to'),
        ...r.fits.map((name) => el('span', { className: 'chip' }, name)))))));
}

recommendBtn.addEventListener('click', async () => {
  message.textContent = '';
  if (!currentProfile) return;
  recommendBtn.disabled = true;
  const n = Number(slider.value);
  recsBox.replaceChildren(loading('Finding recommendations\u2026 this can take up to a minute.'));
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

function paintSlider() {
  slider.style.setProperty('--pct', `${slider.value}%`);
  for (const b of document.querySelectorAll('.stop-labels button')) b.classList.toggle('on', b.dataset.v === slider.value);
}
slider.addEventListener('input', paintSlider);
for (const b of document.querySelectorAll('.stop-labels button')) {
  b.addEventListener('click', () => { slider.value = b.dataset.v; paintSlider(); });
}
paintSlider();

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
