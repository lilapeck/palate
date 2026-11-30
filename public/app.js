const STORAGE_KEY = 'palate.tastes';
const NO_LOOKUP = ['place', 'food', 'other'];
const $ = (id) => document.getElementById(id);
const form = $('add-form'), nameInput = $('name'), categorySelect = $('category');
const message = $('message'), list = $('list'), count = $('count'), step = $('step');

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
  list.replaceChildren(...tastes.map((t, i) => {
    const detail = t.match
      ? [t.match.creator, t.match.year].filter(Boolean).join(', ')
      : t.manual ? `described manually: ${t.description}` : '';
    const label = el('span', {}, t.name, el('span', { className: 'tag' }, t.category));
    if (detail) label.append(el('div', { className: 'detail' }, detail));
    const remove = el('button', { type: 'button', textContent: 'Remove' });
    remove.setAttribute('aria-label', `Remove ${t.name}`);
    remove.addEventListener('click', () => { tastes.splice(i, 1); save(); render(); });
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
