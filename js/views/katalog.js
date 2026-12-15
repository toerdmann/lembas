// Katalog (unter Mehr): alle Artikel nach Kategorie, mit Filterfeld. Tipp öffnet das Artikel-Sheet zum Bearbeiten.
import { el } from '../ui.js';
import { state, onChange, loadAll } from '../store.js';
import { norm } from '../search.js';
import { openItem } from '../itemsheet.js';
import { countWord } from '../basics.js';

const TRACK = { frisch: 'frisch', vorrat: 'Vorrat', basic: 'Basic', nicht_tracken: 'nur Liste' };
const LOC = { kuehlschrank: 'Kühlschrank', tk: 'TK', vorrat: 'Vorratsschrank' };
let query = '';

export function render(root) {
  const input = el('input', { type: 'search', id: 'katQ', placeholder: 'Im Katalog filtern', autocomplete: 'off', 'aria-label': 'Katalog filtern' });
  input.value = query;
  const list = el('div', { id: 'katList', class: 'stack-lg' });
  const draw = () => drawList(list);
  input.addEventListener('input', () => { query = input.value; draw(); });
  root.append(
    el('a', { href: '#mehr', class: 'back' }, '‹ Mehr'),
    el('div', { class: 'quick' }, input),
    list);
  draw();
  return onChange(draw);
}

function drawList(root) {
  if (!state.loaded) {
    root.replaceChildren(state.error
      ? el('section', { class: 'card empty' }, el('h2', {}, 'Katalog konnte nicht geladen werden'),
        el('p', { class: 'muted' }, 'Der Katalog braucht eine Verbindung.'),
        el('button', { type: 'button', class: 'btn', onclick: () => loadAll().catch(() => {}) }, 'Nochmal versuchen'))
      : el('p', { class: 'muted' }, 'Lädt …'));
    return;
  }
  const q = norm(query.trim());
  const hit = i => !q || [i.name, ...(i.aliases || [])].some(n => norm(n).includes(q));
  const items = state.items.filter(i => !i.archived && hit(i));
  const groups = [...state.categories.map(c => ({ id: c.id, title: `${c.emoji || ''} ${c.name}`.trim() })), { id: null, title: 'Ohne Kategorie' }]
    .map(g => ({ ...g, items: items.filter(i => (i.category_id ?? null) === g.id).sort((a, b) => a.name.localeCompare(b.name, 'de')) }))
    .filter(g => g.items.length);
  root.replaceChildren(...(groups.length
    ? [el('p', { class: 'muted small' }, `${items.length} Artikel`), ...groups.map(group)]
    : [el('p', { class: 'muted center' }, q ? 'Nichts gefunden.' : 'Der Katalog ist leer.')]));
}

function subline(i) {
  const counted = i.tracking === 'frisch' || i.tracking === 'vorrat';
  return [TRACK[i.tracking], counted ? `in ${countWord(i, 2)}` : null, LOC[i.location],
    i.tracking === 'frisch' && i.shelf_life_days ? `${i.shelf_life_days} T haltbar` : null].filter(Boolean).join(' · ');
}

const row = i => el('li', { class: 'item-row', 'data-item': i.id },
  el('button', { type: 'button', class: 'item-main', onclick: () => openItem(i.id) },
    el('span', { class: 'emoji', 'aria-hidden': 'true' }, i.emoji || '·'),
    el('span', { class: 'item-text' }, el('span', { class: 'item-name' }, i.name), el('span', { class: 'item-sub' }, subline(i)))));

const group = g => el('section', { class: 'stack', 'data-cat': g.id ?? 'none' },
  el('h2', { class: 'section-title' }, `${g.title} · ${g.items.length}`),
  el('ul', { class: 'card rows item-list' }, g.items.map(row)));
