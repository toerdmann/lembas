// Vorrat – „der digitale Kühlschrank“: Schnelleingabe oben, darunter was bald abläuft, dann Vorrat ohne Datum und die Basics.
import { el, load, save } from '../ui.js';
import { state, onChange, categoryById, loadAll } from '../store.js';
import { act } from '../ledger.js';
import * as S from '../stock.js';
import { search, suggestFor, norm } from '../search.js';
import { addDays, today, urgency, expiryLabel, fmt } from '../dates.js';
import { openItem } from '../itemsheet.js';
import { BASIC_LABEL, tapBasic, fmtPacks, countWord } from '../basics.js';
import { emptyState } from './empty.js';

const UI_KEY = 'lembas.ui.vorrat';
const saved = load(UI_KEY, {});
const ui = { query: '', loc: saved.loc || 'alle', cat: saved.cat || null, justAdded: null, creating: null };
const LOCS = [['alle', 'Alle'], ['kuehlschrank', 'Kühlschrank'], ['tk', 'TK'], ['vorrat', 'Vorratsschrank']];

let redraw = () => {};

export function render(root) {
  const input = el('input', { type: 'search', id: 'q', placeholder: 'Was habt ihr da? z. B. Paprika', enterkeyhint: 'done',
    autocomplete: 'off', autocapitalize: 'sentences', 'aria-label': 'Artikel suchen oder anlegen' });
  input.value = ui.query;
  const results = el('div', { id: 'results' });
  const list = el('div', { id: 'stockList', class: 'stack-lg' });
  // × löscht die ganze Zeile; Fokus bleibt im Feld, damit man gleich weitertippen kann
  const clearBtn = el('button', { type: 'button', class: 'clear-q', id: 'clearQ', 'aria-label': 'Suche löschen',
    onpointerdown: e => e.preventDefault(), onclick: () => { clear(); input.focus(); } }, '×');
  const clear = () => { input.value = ui.query = ''; ui.creating = null; redraw(); };
  input.addEventListener('input', () => { ui.query = input.value; ui.creating = null; redraw(); });
  input.addEventListener('keydown', e => { if (e.key === 'Escape') clear(); });
  root.append(el('div', { class: 'quick' }, input, clearBtn), results, list);

  redraw = () => { clearBtn.hidden = !ui.query; drawResults(results, clear); drawList(list); };
  redraw();
  const off = onChange(() => redraw());
  return () => { off(); redraw = () => {}; };
}

/* ---------- Eine Artikelzeile (Suche und Liste) ---------- */
function itemRow(item) {
  const n = S.countOf(item, state.stock);
  const batches = S.batchesOf(item, state.stock);
  const exp = S.soonest(item, state.stock);
  const sub = exp ? expiryLabel(exp)
    : batches.length && batches.every(b => b.frozen) ? '❄️ eingefroren'
    : item.tracking === 'basic' ? 'Basic' : item.tracking === 'nicht_tracken' ? 'nur Einkaufsliste'
    : n ? 'ohne Ablaufdatum' : categoryById(item.category_id)?.name || '';
  const row = el('li', { class: 'item-row', 'data-item': item.id },
    el('div', { class: 'item-line' },
      el('button', { type: 'button', class: 'item-main', onclick: () => openItem(item.id) },
        el('span', { class: 'emoji', 'aria-hidden': 'true' }, item.emoji || '·'),
        el('span', { class: 'item-text' },
          el('span', { class: 'item-name' }, item.name),
          el('span', { class: `item-sub ${exp ? urgency(exp) : ''}` }, sub))),
      controls(item, n)));
  if (ui.justAdded?.itemId === item.id) row.append(dateChips(item));
  return row;
}

function controls(item, n) {
  if (item.tracking === 'basic') {
    const s = item.basic_status || 'ok';
    return el('button', { type: 'button', class: `chip basic ${s}`, 'aria-label': `${item.name}: ${BASIC_LABEL[s]} – antippen zum Ändern`,
      onclick: () => tapBasic(item) }, BASIC_LABEL[s]);
  }
  if (item.tracking === 'nicht_tracken') {
    return state.shopping.some(s => s.item_id === item.id) ? el('span', { class: 'muted small' }, 'auf der Liste ✓')
      : el('button', { type: 'button', class: 'chip', onclick: () => act('einkauf_manuell', S.planShopping(item, state.shopping), `${item.name} auf die Liste`) }, 'Auf die Liste');
  }
  return el('span', { class: 'stepper' },
    el('button', { type: 'button', class: 'round', 'aria-label': `${item.name}: 1 ${countWord(item)} weniger`, disabled: !n, onclick: () => minus(item) }, '−'),
    el('span', { class: 'count' }, fmtPacks(n)),
    el('button', { type: 'button', class: 'round plus', 'aria-label': `${item.name}: 1 ${countWord(item)} mehr`, onclick: () => plus(item) }, '+'));
}

async function plus(item) {
  const r = S.planAdd(item, state.stock);
  const batch = await act('vorrat_plus', r.ops, `${item.name} +1`);
  ui.justAdded = batch && item.tracking === 'frisch' ? { itemId: item.id, batchId: r.batchId, merged: r.merged } : null;
  redraw();
}

async function minus(item) {
  ui.justAdded = null;
  await act('vorrat_minus', S.planRemove(item, state.stock), `${item.name} −1`);
}

// Nach + bei Frischem: Ablaufdatum per Chip anpassen (kein Pflichtfeld)
function dateChips(item) {
  const batch = state.stock.find(b => b.id === ui.justAdded.batchId);
  if (!batch) return null;
  const set = async date => {
    const { merged } = ui.justAdded;
    ui.justAdded = null;
    await act('ablauf_aendern', S.planExpiry(batch, date, { split: merged }), `${item.name}: läuft ${fmt(date)} ab`);
    redraw();
  };
  const picker = el('input', { type: 'date', class: 'chip date', 'aria-label': 'Datum wählen', value: batch.expires_on || today() });
  picker.addEventListener('change', () => picker.value && set(picker.value));
  return el('div', { class: 'date-chips', id: 'dateChips' },
    el('span', { class: 'muted small' }, 'Ablauf:'),
    ...[[3, '+3 T'], [7, '+1 W'], [14, '+2 W']].map(([d, label]) =>
      el('button', { type: 'button', class: 'chip', onclick: () => set(addDays(today(), d)) }, label)),
    picker);
}

/* ---------- Suche / Schnelleingabe ---------- */
function drawResults(root, clear) {
  const q = ui.query.trim();
  if (!q || !state.loaded) { root.replaceChildren(); return; }
  const hits = search(q, state.items);
  const rows = hits.map(itemRow);
  const exact = hits.some(h => [h.name, ...(h.aliases || [])].some(n => norm(n) === norm(q)));
  if (!exact) rows.push(createRow(q, clear));
  root.replaceChildren(el('ul', { class: 'card rows item-list', id: 'hits' }, rows));
}

function createRow(q, clear) {
  const name = q.charAt(0).toUpperCase() + q.slice(1);
  if (ui.creating?.name !== name) {
    return el('li', {}, el('button', { type: 'button', class: 'create-btn', id: 'createBtn',
      onclick: () => { ui.creating = { name, ...suggestFor(name, state.items, state.categories) }; redraw(); } },
      `+ „${name}“ neu anlegen`));
  }
  const c = ui.creating;
  const catSel = el('select', { id: 'newCat', 'aria-label': 'Kategorie' },
    state.categories.map(cat => el('option', { value: cat.id, selected: cat.id === c.category_id }, `${cat.emoji || ''} ${cat.name}`)));
  catSel.addEventListener('change', () => { c.category_id = catSel.value; c.emoji = categoryById(catSel.value)?.emoji ?? c.emoji; });
  const days = el('input', { type: 'number', id: 'newDays', min: '1', inputmode: 'numeric', value: c.shelf_life_days || 7, 'aria-label': 'Haltbarkeit in Tagen' });
  const daysRow = el('label', { class: 'row small', hidden: c.tracking !== 'frisch' }, 'Hält etwa ', days, ' Tage');
  const tracks = el('div', { class: 'row chips', role: 'radiogroup', 'aria-label': 'Tracking' },
    Object.entries({ frisch: 'Frisch', vorrat: 'Vorrat', basic: 'Basic', nicht_tracken: 'Nur Liste' }).map(([k, label]) =>
      el('button', { type: 'button', role: 'radio', 'aria-checked': String(k === c.tracking), class: 'chip' + (k === c.tracking ? ' on' : ''),
        onclick: e => {
          c.tracking = k;
          for (const b of tracks.children) { const on = b === e.currentTarget; b.classList.toggle('on', on); b.setAttribute('aria-checked', String(on)); }
          daysRow.hidden = k !== 'frisch';
        } }, label)));
  const go = el('button', { type: 'button', class: 'btn primary', id: 'createGo', onclick: async () => {
    const op = S.planNewItem({ name: c.name, category_id: c.category_id, tracking: c.tracking, location: c.location,
      emoji: c.emoji, shelf_life_days: c.tracking === 'frisch' ? Number(days.value) || 7 : null });
    const item = op.after;
    const ops = [op];
    const added = item.tracking === 'frisch' || item.tracking === 'vorrat' ? S.planAdd(item, []) : null;
    if (added) ops.push(...added.ops);
    if (item.tracking === 'nicht_tracken') ops.push(...S.planShopping(item, state.shopping));
    const msg = item.tracking === 'nicht_tracken' ? `${item.name} angelegt und auf die Liste`
      : item.tracking === 'basic' ? `${item.name} angelegt` : `${item.name} angelegt · 1 ${countWord(item)}`;
    if (!await act('artikel_neu', ops, msg)) return;
    ui.creating = null;
    ui.justAdded = added && item.tracking === 'frisch' ? { itemId: item.id, batchId: added.batchId, merged: false } : null;
    clear();
  } }, 'Anlegen');
  return el('li', { class: 'create-form stack' }, el('strong', {}, `„${c.name}“ neu anlegen`), catSel, tracks, daysRow, go);
}

/* ---------- Liste ---------- */
function drawList(root) {
  root.hidden = Boolean(ui.query.trim());
  if (root.hidden) return;
  if (!state.loaded) {
    root.replaceChildren(state.error
      ? el('section', { class: 'card empty' }, el('h2', {}, navigator.onLine ? 'Vorrat konnte nicht geladen werden' : 'Kein Netz'),
        el('p', { class: 'muted' }, 'Der Vorrat braucht eine Verbindung.'),
        el('button', { type: 'button', class: 'btn', onclick: () => loadAll().catch(() => {}) }, 'Nochmal versuchen'))
      : el('p', { class: 'muted' }, 'Lädt …'));
    return;
  }
  const tracked = state.items.filter(i => !i.archived && (i.tracking === 'frisch' || i.tracking === 'vorrat') && S.countOf(i, state.stock) > 0);
  const basics = state.items.filter(i => !i.archived && i.tracking === 'basic');
  if (!tracked.length) {
    root.replaceChildren(...[emptyState('🧺', 'Noch nichts im Vorrat', 'Nicht einmal ein Bissen Lembas. Tippt oben ein, was ihr da habt.'), basicsSection(basics)].filter(Boolean));
    return;
  }
  const inLoc = i => ui.loc === 'alle' ? true
    : ui.loc === 'tk' ? i.location === 'tk' || S.batchesOf(i, state.stock).some(b => b.frozen)
    : i.location === ui.loc;
  const match = i => inLoc(i) && (!ui.cat || i.category_id === ui.cat);
  const shown = tracked.filter(match);
  const soon = i => S.soonest(i, state.stock);
  const expiring = shown.filter(soon).sort((a, b) => soon(a).localeCompare(soon(b)) || a.name.localeCompare(b.name, 'de'));
  const catSort = i => categoryById(i.category_id)?.sort ?? 999;
  const rest = shown.filter(i => !soon(i)).sort((a, b) => catSort(a) - catSort(b) || a.name.localeCompare(b.name, 'de'));

  root.replaceChildren(...[
    filters(tracked),
    expiring.length ? section('Läuft ab', expiring, 'expiring') : null,
    rest.length ? section('Ohne Ablaufdatum', rest, 'rest') : null,
    shown.length ? null : el('p', { class: 'muted center' }, 'Hier ist gerade nichts.'),
    basicsSection(basics.filter(match))].filter(Boolean));
}

const section = (title, items, id) => el('section', { class: 'stack', id: 'sec-' + id },
  el('h2', { class: 'section-title' }, title), el('ul', { class: 'card rows item-list' }, items.map(itemRow)));

function filters(tracked) {
  const setUi = changes => { Object.assign(ui, changes); save(UI_KEY, { loc: ui.loc, cat: ui.cat }); redraw(); };
  const cats = state.categories.filter(c => tracked.some(i => i.category_id === c.id));
  if (ui.cat && !cats.some(c => c.id === ui.cat)) ui.cat = null;
  return el('div', { class: 'filters' },
    el('div', { class: 'row chips scroll', role: 'group', 'aria-label': 'Lagerort' },
      LOCS.map(([k, label]) => el('button', { type: 'button', class: 'chip' + (ui.loc === k ? ' on' : ''), 'aria-pressed': String(ui.loc === k),
        onclick: () => setUi({ loc: k }) }, label))),
    cats.length > 1 ? el('div', { class: 'row chips scroll', role: 'group', 'aria-label': 'Kategorie' },
      cats.map(c => el('button', { type: 'button', class: 'chip' + (ui.cat === c.id ? ' on' : ''), 'aria-pressed': String(ui.cat === c.id),
        onclick: () => setUi({ cat: ui.cat === c.id ? null : c.id }) }, `${c.emoji || ''} ${c.name}`))) : null);
}

function basicsSection(basics) {
  if (!basics.length) return null;
  const order = { leer: 0, fast_alle: 1, ok: 2 };
  const sorted = [...basics].sort((a, b) => order[a.basic_status || 'ok'] - order[b.basic_status || 'ok'] || a.name.localeCompare(b.name, 'de'));
  return el('section', { class: 'stack', id: 'sec-basics' },
    el('h2', { class: 'section-title' }, 'Basics'),
    el('p', { class: 'muted small' }, '1× tippen = fast alle, 2× = leer. Beides landet auf der Einkaufsliste.'),
    el('div', { class: 'basics' }, sorted.map(b => {
      const s = b.basic_status || 'ok';
      return el('button', { type: 'button', class: `basic-pill ${s}`, 'data-item': b.id, 'aria-label': `${b.name}: ${BASIC_LABEL[s]}`, onclick: () => tapBasic(b) },
        el('span', { 'aria-hidden': 'true' }, b.emoji || '·'), ` ${b.name}`, s !== 'ok' ? el('span', { class: 'pill-state' }, BASIC_LABEL[s]) : null);
    })));
}
