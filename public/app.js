const STORAGE_KEY = 'palate.tastes';
const NO_LOOKUP = ['place', 'food', 'other'];
const $ = (id) => document.getElementById(id);
const form = $('add-form'), nameInput = $('name'), categorySelect = $('category');
const message = $('message'), list = $('list'), count = $('count'), step = $('step');
const buildBtn = $('build'), buildHint = $('build-hint'), profileBox = $('profile');
const MIN_FOR_PROFILE = 3;
const recsPanel = $('recs-panel'), recCategory = $('rec-category'), slider = $('slider'), recommendBtn = $('recommend'), recsBox = $('recs');
const REC_CATEGORIES = ['movie', 'tv show', 'book', 'artist', 'place', 'food', 'random'];
const MAX_ITEMS = 30; // the most the profile step can read at once
let currentProfile = null;
let shown = {}; // picks already shown, per category, so each move of the slider gives new ones
const describing = new Set(); // list items whose description is being written right now

function clearProfile() {
  currentProfile = null;
  shown = {};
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
  downloadBtn.disabled = clearBtn.disabled = !tastes.length;
  buildBtn.disabled = tastes.length < MIN_FOR_PROFILE;
  buildHint.textContent = tastes.length < MIN_FOR_PROFILE ? `Add at least ${MIN_FOR_PROFILE} items (you have ${tastes.length}).` : '';
  list.replaceChildren(...tastes.map((t, i) => {
    const who = t.match ? [t.match.creator, t.match.year].filter(Boolean).join(', ') : '';
    const label = el('div', {}, el('span', { className: 'taste-name' }, t.name), el('span', { className: 'tag' }, t.category));
    if (who) label.append(el('div', { className: 'detail' }, who));
    if (t.description) label.append(el('div', { className: 'detail' }, `${t.aiWritten ? 'written by Palate' : 'described manually'}: ${t.description}`));
    else if (describing.has(t)) label.append(loading('Writing a description\u2026'));
    const actions = el('div', { className: 'taste-actions' });
    if (!t.description && !describing.has(t)) {
      const add = el('button', { type: 'button', className: 'btn btn-ghost' }, 'Add description');
      add.setAttribute('aria-label', `Write a description for ${t.name}`);
      add.addEventListener('click', () => writeDescription(t, true));
      actions.append(add);
    }
    const remove = el('button', { type: 'button', className: 'btn btn-ghost' }, icon('x'), 'Remove');
    remove.setAttribute('aria-label', `Remove ${t.name}`);
    remove.addEventListener('click', () => { tastes = tastes.filter((x) => x !== t); save(); clearProfile(); render(); });
    actions.append(remove);
    return el('li', {}, label, actions);
  }));
}

async function api(path, options) {
  const res = await fetch(path, options);
  const data = await res.json().catch(() => ({}));
  return { ok: res.ok, data };
}

// Asks Palate to write a short description for a list item, then saves it on the item.
// Never silent: if it cannot, it says why (busy, rate limit, or not recognized).
async function writeDescription(item, userClicked = false) {
  if (describing.has(item)) return;
  describing.add(item);
  render();
  let result;
  try {
    result = await api('/api/describe', { method: 'POST', headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ name: item.name, category: item.category, ...(item.match ? { match: item.match } : {}) }) });
  } catch { result = { ok: false, data: { error: 'Could not reach the Palate server.' } }; }
  describing.delete(item);
  if (result.ok && result.data.recognized) {
    item.description = result.data.description;
    item.aiWritten = true;
    if (tastes.includes(item)) save(); // a late description must not wipe a profile that was just built
  } else if (userClicked || !result.ok) {
    message.textContent = result.ok
      ? `Palate couldn\u2019t write a description for "${item.name}" this time. Try "Add description" again.`
      : `No description for "${item.name}": ${result.data.error || 'something went wrong.'} Use "Add description" to try again.`;
  }
  render();
}

async function saveItem(payload) {
  if (tastes.length >= MAX_ITEMS) {
    message.textContent = `You have ${MAX_ITEMS} items, the most Palate can read at once. Remove one to add another.`;
    return null;
  }
  const { ok, data } = await api('/api/items/validate', {
    method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(payload),
  });
  if (!ok) { message.textContent = data.error || 'Could not save that item.'; return null; }
  tastes.push(data.item);
  save();
  clearProfile();
  render();
  step.replaceChildren();
  nameInput.value = '';
  nameInput.focus();
  return tastes[tastes.length - 1];
}

function showChoices(pending, candidates) {
  const buttons = candidates.map((c) => {
    const text = [c.title, [c.creator, c.year].filter(Boolean).join(', ')].filter(Boolean).join(' — ');
    const b = el('button', { type: 'button', className: 'choice' }, text);
    if (c.summary) b.append(el('div', { className: 'detail' }, c.summary));
    b.addEventListener('click', async () => {
      const item = await saveItem({ ...pending, match: c });
      if (item) writeDescription(item); // catalog matches get a description too
    });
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
        ? 'Palate couldn\u2019t write a description for that this time. Try "Write it for me" again, or write your own.'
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
  shown = {};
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
    el('p', { className: 'detail' }, 'Every time you wander, Palate skips anything it has already shown you for this list.'),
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
  const category = recCategory.value;
  recsBox.replaceChildren(loading('Finding recommendations\u2026 this can take up to a minute.'));
  try {
    const { ok, data } = await api('/api/recommend', {
      method: 'POST', headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ items: tastes, profile: currentProfile, category, slider: n, avoid: (shown[category] || []).slice(-40) }),
    });
    if (!ok) { recsBox.replaceChildren(); message.textContent = data.error || 'Could not get recommendations.'; }
    else {
      shown[category] = [...(shown[category] || []), ...data.recommendations.map((r) => ({ title: r.title, creator: r.creator, category: r.category }))];
      showRecs(data.recommendations, n);
    }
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

const downloadBtn = $('download'), uploadBtn = $('upload'), uploadFile = $('upload-file'), clearBtn = $('clear-all');

downloadBtn.addEventListener('click', () => {
  const blob = new Blob([JSON.stringify({ app: 'palate', version: 1, exportedAt: new Date().toISOString(), tastes }, null, 2)], { type: 'application/json' });
  const link = el('a', { href: URL.createObjectURL(blob), download: 'palate-tastes.json' });
  document.body.append(link);
  link.click();
  link.remove();
  setTimeout(() => URL.revokeObjectURL(link.href), 1000);
});

uploadBtn.addEventListener('click', () => uploadFile.click());
uploadFile.addEventListener('change', async () => {
  const file = uploadFile.files[0];
  uploadFile.value = ''; // so the same file can be chosen again later
  if (!file) return;
  message.textContent = '';
  if (file.size > 45000) { message.textContent = 'That file is too big to be a Palate list.'; return; }
  let parsed;
  try { parsed = JSON.parse(await file.text()); }
  catch { message.textContent = 'That file is not a Palate list (it could not be read as JSON).'; return; }
  try {
    const { ok, data } = await api('/api/items/import', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(parsed) });
    if (!ok) { message.textContent = data.error || 'Could not read that file.'; return; }
    const key = (t) => `${t.category}|${t.name.toLowerCase()}`;
    const have = new Set(tastes.map(key));
    let added = 0, duplicates = 0, full = 0;
    for (const item of data.items) {
      if (have.has(key(item))) { duplicates++; continue; }
      if (tastes.length >= MAX_ITEMS) { full++; continue; }
      tastes.push(item); have.add(key(item)); added++;
    }
    save();
    clearProfile();
    render();
    const notes = [duplicates && `${duplicates} already in your list`, (data.skipped || 0) && `${data.skipped} unreadable`, (full + (data.truncated || 0)) && `${full + (data.truncated || 0)} left out (the limit is ${MAX_ITEMS})`].filter(Boolean);
    message.textContent = `Added ${added} item${added === 1 ? '' : 's'} from your file${notes.length ? ` (${notes.join(', ')})` : ''}.`;
  } catch {
    message.textContent = 'Could not reach the Palate server.';
  }
});

clearBtn.addEventListener('click', () => {
  if (!tastes.length) return;
  if (!window.confirm(`Remove all ${tastes.length} items from your list? You can download it first to keep a copy.`)) return;
  tastes = [];
  describing.clear();
  save();
  clearProfile();
  step.replaceChildren();
  message.textContent = '';
  render();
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
