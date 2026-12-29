// Kochen: eure Gerichte mit Suche und Filtern (jetzt kochbar, lange nicht gegessen, ungeprüft, Tags).
// Tipp auf ein Gericht → Detail (#rezept/<id>); „+ Neues Gericht“ → Editor.
import { el, load, save, searchField } from '../ui.js';
import { state, onChange, loadAll } from '../store.js';
import { recipeList, eaten, eatenLabel, missingNames, LONG_AGO } from '../recipes.js';
import { emptyState } from './empty.js';

const UI_KEY = 'lembas.ui.kochen';
const ui = { query: '', cookable: false, longAgo: false, unreviewed: false, subs: false, tags: [], ...load(UI_KEY, {}) };
const keep = () => save(UI_KEY, { cookable: ui.cookable, longAgo: ui.longAgo, unreviewed: ui.unreviewed, subs: ui.subs, tags: ui.tags });

export function render(root) {
  const list = el('div', { id: 'recipeList', class: 'stack' });
  const filters = el('div', { class: 'row chips scroll', role: 'group', 'aria-label': 'Filter', id: 'recipeFilters' });
  const draw = () => { drawFilters(filters, draw); drawList(list); };
  const field = searchField({ id: 'rq', placeholder: 'Gericht suchen', label: 'Gericht suchen', value: ui.query, onInput: v => { ui.query = v; draw(); } });
  root.append(field.node, filters, list,
    el('a', { class: 'btn', href: '#bearbeiten/neu', id: 'newRecipe' }, '+ Neues Gericht'));
  draw();
  return onChange(draw);
}

function drawFilters(root, draw) {
  const chip = (label, on, toggle, id) => el('button', { type: 'button', class: 'chip' + (on ? ' on' : ''), 'aria-pressed': String(on), id,
    onclick: () => { toggle(); keep(); draw(); } }, label);
  // Tags nach Häufigkeit
  const count = new Map();
  for (const r of state.recipes) if (!r.archived) for (const t of r.tags || []) count.set(t, (count.get(t) || 0) + 1);
  const tags = [...count.keys()].sort((a, b) => count.get(b) - count.get(a) || a.localeCompare(b, 'de'));
  if (state.loaded) ui.tags = ui.tags.filter(t => count.has(t));
  root.replaceChildren(
    chip('Jetzt kochbar', ui.cookable, () => { ui.cookable = !ui.cookable; }, 'fCookable'),
    chip('Lange nicht gegessen', ui.longAgo, () => { ui.longAgo = !ui.longAgo; }, 'fLongAgo'),
    chip('Ungeprüft', ui.unreviewed, () => { ui.unreviewed = !ui.unreviewed; }, 'fUnreviewed'),
    ...(state.recipes.some(r => r.is_sub && !r.archived) || ui.subs ? [chip('Unterrezepte', ui.subs, () => { ui.subs = !ui.subs; }, 'fSubs')] : []),
    ...tags.map(t => chip(t, ui.tags.includes(t), () => { ui.tags = ui.tags.includes(t) ? ui.tags.filter(x => x !== t) : [...ui.tags, t]; })));
}

function drawList(root) {
  if (!state.loaded) {
    root.replaceChildren(state.error
      ? el('section', { class: 'card empty' }, el('h2', {}, 'Gerichte konnten nicht geladen werden'),
        el('p', { class: 'muted' }, 'Die Gerichte brauchen eine Verbindung.'),
        el('button', { type: 'button', class: 'btn', onclick: () => loadAll().catch(() => {}) }, 'Nochmal versuchen'))
      : el('p', { class: 'muted' }, 'Lädt …'));
    return;
  }
  if (!state.recipes.some(r => !r.archived)) {
    root.replaceChildren(emptyState('🍳', 'Noch keine Gerichte', 'Selbst die Elben leben nicht nur von Lembas. Legt euer erstes Gericht an.'));
    return;
  }
  const rows = recipeList(state, ui);
  const hint = ui.longAgo ? ` · seit mind. ${LONG_AGO / 7} Wochen nicht gegessen` : '';
  root.replaceChildren(
    el('p', { class: 'muted small' }, `${rows.length} Gerichte${hint}`),
    rows.length ? el('ul', { class: 'card rows item-list' }, rows.map(x => row(x, ui.longAgo))) : el('p', { class: 'muted center' }, 'Nichts passt zu diesen Filtern.'));
}

const few = names => names.slice(0, 2).join(', ') + (names.length > 2 ? ' …' : '');
function row({ r, e, last, long, a }, longAgo) {
  const names = a.variants.map(v => v.name);
  // Bei „Lange nicht gegessen“ zählt die Variante, die am längsten her ist
  const label = longAgo && long.variant ? `${long.variant.name}: ${eatenLabel(eaten(r, state.plan, long.variant))}` : eatenLabel(e, last);
  const status = !a.list.length ? null
    : a.cookable ? el('span', { class: 'badge ok' }, names.length ? `kochbar: ${few(names)}` : 'kochbar')
    : el('span', { class: 'badge miss' }, (names.length ? names[0] + ' – ' : '') + 'fehlt: ' + few(missingNames(a)));
  return el('li', { class: 'item-row', 'data-recipe': r.id },
    el('a', { class: 'item-main', href: '#rezept/' + r.id },
      el('span', { class: 'item-text' },
        el('span', { class: 'item-name' }, r.name),
        el('span', { class: 'item-sub' }, label),
        status || !r.reviewed ? el('span', { class: 'badges' }, status, r.reviewed ? null : el('span', { class: 'badge draft' }, 'ungeprüft')) : null)));
}
