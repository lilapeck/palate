const STORAGE_KEY = 'palate.tastes';
const form = document.getElementById('add-form');
const nameInput = document.getElementById('name');
const categorySelect = document.getElementById('category');
const message = document.getElementById('message');
const list = document.getElementById('list');
const count = document.getElementById('count');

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

function render() {
  count.textContent = tastes.length;
  list.replaceChildren(...tastes.map((t, i) => {
    const li = document.createElement('li');
    const label = document.createElement('span');
    label.textContent = t.name;
    const tag = document.createElement('span');
    tag.className = 'tag';
    tag.textContent = t.category;
    label.append(tag);
    const remove = document.createElement('button');
    remove.type = 'button';
    remove.textContent = 'Remove';
    remove.setAttribute('aria-label', `Remove ${t.name}`);
    remove.addEventListener('click', () => { tastes.splice(i, 1); save(); render(); });
    li.append(label, remove);
    return li;
  }));
}

async function init() {
  try {
    const { categories } = await (await fetch('/api/categories')).json();
    categorySelect.replaceChildren(...categories.map(c => new Option(c, c)));
  } catch {
    message.textContent = 'Could not reach the Palate server.';
  }
  render();
}

form.addEventListener('submit', async (e) => {
  e.preventDefault();
  message.textContent = '';
  try {
    const res = await fetch('/api/items/validate', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ name: nameInput.value, category: categorySelect.value }),
    });
    const data = await res.json();
    if (!res.ok) { message.textContent = data.error; return; }
    tastes.push(data.item);
    save();
    render();
    nameInput.value = '';
    nameInput.focus();
  } catch {
    message.textContent = 'Could not reach the Palate server.';
  }
});

init();
