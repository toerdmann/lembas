// Artikel-Sheet (von unten): Chargen mit Packungen, Ablaufdatum, Einfrieren/Auftauen – und die Katalogfelder.
import { el, toast } from './ui.js';
import { state, onChange, itemById, categoryById } from './store.js';
import { act } from './ledger.js';
import * as S from './stock.js';
import { BASIC_LABEL, tapBasic, fmtPacks, countWord, UNITS } from './basics.js';
import { expiryLabel, urgency } from './dates.js';

const LOCATION = { kuehlschrank: 'Kühlschrank', tk: 'TK', vorrat: 'Vorratsschrank' };
const TRACKING = { frisch: 'Frisch (mit Ablaufdatum)', vorrat: 'Vorrat (ohne Ablaufdruck)', basic: 'Basic (da / fast alle / leer)', nicht_tracken: 'Nur Einkaufsliste' };

let dialog = null;

export function openItem(id) {
  dialog?.close();
  const body = el('div', { class: 'sheet-body' });
  dialog = el('dialog', { class: 'sheet', id: 'itemSheet', 'aria-label': 'Artikel' }, body);
  document.body.append(dialog);
  // Kopf und Chargen immer neu zeichnen; das Formular nur, solange es zu ist (sonst verliert man Eingaben)
  let editing = false, form = null;
  const draw = () => {
    const item = itemById(id);
    if (!item) { dialog.close(); return; }
    if (!editing || !form) form = editor(item, v => { editing = v; });
    body.replaceChildren(header(item), content(item), form);
  };
  const off = onChange(draw);
  dialog.addEventListener('close', () => { off(); dialog.remove(); dialog = null; });
  // Tipp neben das Sheet schließt es
  dialog.addEventListener('click', e => { if (e.target === dialog) dialog.close(); });
  draw();
  dialog.showModal();
}

const header = item => el('div', { class: 'sheet-head' },
  el('span', { class: 'emoji big', 'aria-hidden': 'true' }, item.emoji || '·'),
  el('div', { class: 'item-text' }, el('h2', {}, item.name),
    el('span', { class: 'muted small' }, [categoryById(item.category_id)?.name, LOCATION[item.location]].filter(Boolean).join(' · '))),
  el('button', { type: 'button', class: 'round', 'aria-label': 'Schließen', onclick: () => dialog.close() }, '×'));

function content(item) {
  if (item.tracking === 'basic') {
    const s = item.basic_status || 'ok';
    return el('div', { class: 'stack' },
      el('p', { class: 'muted small' }, 'Basics gelten als da, bis jemand „fast alle“ oder „leer“ sagt.'),
      el('button', { type: 'button', class: `chip basic ${s} wide`, onclick: () => tapBasic(item) }, `Status: ${BASIC_LABEL[s]} – antippen zum Ändern`));
  }
  if (item.tracking === 'nicht_tracken') {
    const onList = state.shopping.some(s => s.item_id === item.id);
    return el('div', { class: 'stack' }, el('p', { class: 'muted small' }, 'Wird nicht im Vorrat gezählt, nur für die Einkaufsliste.'),
      onList ? el('p', {}, 'Steht auf der Einkaufsliste ✓')
        : el('button', { type: 'button', class: 'btn', onclick: () => act('einkauf_manuell', S.planShopping(item, state.shopping), `${item.name} auf die Liste`) }, 'Auf die Liste'));
  }
  const batches = S.batchesOf(item, state.stock).sort(S.byUseOrder);
  return el('div', { class: 'stack' },
    el('h3', { class: 'section-title' }, batches.length ? `Im Vorrat: ${fmtPacks(S.countOf(item, state.stock))} ${countWord(item, S.countOf(item, state.stock))}` : 'Nicht im Vorrat'),
    batches.length ? el('ul', { class: 'rows', id: 'batches' }, batches.map(b => batchRow(item, b))) : null,
    el('button', { type: 'button', class: 'btn', id: 'addBatch', onclick: () => act('vorrat_plus', S.planAdd(item, state.stock).ops, `${item.name} +1`) }, `+ ${countWord(item)}`));
}

function batchRow(item, b) {
  const packs = Number(b.packs);
  const date = el('input', { type: 'date', class: 'chip date', 'aria-label': 'Ablaufdatum', value: b.expires_on || '' });
  date.addEventListener('change', () => act('ablauf_aendern', S.planExpiry(b, date.value || null), date.value ? 'Ablaufdatum geändert' : 'Ablaufdatum entfernt'));
  const when = b.frozen
    ? el('span', { class: 'item-sub' }, `❄️ eingefroren${b.days_left_at_freeze != null ? ` · danach noch ${b.days_left_at_freeze} T` : ''}`)
    : b.expires_on ? el('span', { class: `item-sub ${urgency(b.expires_on)}` }, expiryLabel(b.expires_on)) : el('span', { class: 'item-sub' }, 'ohne Ablaufdatum');
  return el('li', { class: 'batch' },
    el('div', { class: 'item-line' },
      el('span', { class: 'stepper' },
        el('button', { type: 'button', class: 'round', 'aria-label': `½ ${countWord(item)} weniger`, onclick: () => act('charge_menge', S.planBatchPacks(b, packs - 0.5), `${item.name} −½`) }, '−'),
        el('span', { class: 'count' }, fmtPacks(packs)),
        el('button', { type: 'button', class: 'round plus', 'aria-label': `½ ${countWord(item)} mehr`, onclick: () => act('charge_menge', S.planBatchPacks(b, packs + 0.5), `${item.name} +½`) }, '+')),
      when),
    el('div', { class: 'row' },
      b.frozen ? null : date,
      b.frozen
        ? el('button', { type: 'button', class: 'chip', onclick: () => act('auftauen', S.planThaw(b), `${item.name} aufgetaut`) }, 'Auftauen')
        : el('button', { type: 'button', class: 'chip', onclick: () => act('einfrieren', S.planFreeze(b), `${item.name} eingefroren`) }, '❄️ Einfrieren'),
      el('button', { type: 'button', class: 'chip danger', 'aria-label': 'Charge entfernen', onclick: () => act('charge_weg', S.planBatchPacks(b, 0), `${item.name}: Charge entfernt`) }, 'Weg')));
}

// Katalogfelder bearbeiten (aufklappbar). setEditing(true) hält das Formular stabil, solange es offen ist.
function editor(item, setEditing) {
  const f = {
    name: el('input', { type: 'text', value: item.name, 'aria-label': 'Name' }),
    emoji: el('input', { type: 'text', value: item.emoji || '', maxlength: '4', class: 'short', 'aria-label': 'Emoji' }),
    aliases: el('input', { type: 'text', value: (item.aliases || []).join(', '), placeholder: 'andere Namen, mit Komma', 'aria-label': 'Aliase' }),
    category: el('select', { 'aria-label': 'Kategorie' }, state.categories.map(c => el('option', { value: c.id, selected: c.id === item.category_id }, `${c.emoji || ''} ${c.name}`))),
    location: el('select', { 'aria-label': 'Lagerort' }, Object.entries(LOCATION).map(([k, v]) => el('option', { value: k, selected: k === item.location }, v))),
    tracking: el('select', { 'aria-label': 'Tracking' }, Object.entries(TRACKING).map(([k, v]) => el('option', { value: k, selected: k === item.tracking }, v))),
    days: el('input', { type: 'number', min: '1', inputmode: 'numeric', value: item.shelf_life_days ?? '', class: 'short', 'aria-label': 'Haltbarkeit in Tagen' }),
    size: el('input', { type: 'number', min: '0', step: 'any', inputmode: 'decimal', value: item.pack_size ?? '', class: 'short', 'aria-label': 'Packungsgröße' }),
    count: el('select', { 'aria-label': 'Zählen in' }, Object.entries(UNITS).map(([k, [one]]) => el('option', { value: k, selected: k === (item.count_unit || 'packung') }, one))),
    unit: el('select', { 'aria-label': 'Einheit' }, ['', 'g', 'ml', 'stk'].map(u => el('option', { value: u, selected: u === (item.pack_unit || '') }, u || '–')))
  };
  const field = (label, ...inputs) => el('label', { class: 'field' }, el('span', { class: 'muted small' }, label), el('span', { class: 'row' }, ...inputs));
  const save = el('button', { type: 'submit', class: 'btn primary' }, 'Speichern');
  const form = el('form', { class: 'stack', onsubmit: async e => {
    e.preventDefault();
    const name = f.name.value.trim();
    if (!name) return;
    const changes = {
      name, emoji: f.emoji.value.trim() || null,
      aliases: f.aliases.value.split(',').map(s => s.trim()).filter(Boolean),
      category_id: f.category.value || null, location: f.location.value, tracking: f.tracking.value,
      shelf_life_days: Number(f.days.value) || null, count_unit: f.count.value, pack_size: Number(f.size.value) || null, pack_unit: f.unit.value || null
    };
    setEditing(false);
    await act('artikel_aendern', S.planItemEdit(itemById(item.id), changes), `${name} gespeichert`);
    details.open = false;
  } },
    field('Name', f.name), field('Emoji', f.emoji), field('Andere Namen (für die Suche)', f.aliases),
    field('Kategorie', f.category), field('Lagerort', f.location), field('Tracking', f.tracking), field('Zählen in', f.count),
    field('Haltbarkeit (Tage, bei Frischem)', f.days), field('Inhalt pro Packung (optional)', f.size, f.unit),
    save,
    el('button', { type: 'button', class: 'btn danger', onclick: async () => {
      // Formular kann länger offen sein → Stand erst beim Tippen prüfen
      const cur = itemById(item.id);
      if (S.countOf(cur, state.stock)) return toast(`Erst den Vorrat von ${cur.name} auf 0 setzen.`);
      setEditing(false);
      if (await act('artikel_archiv', S.planItemEdit(cur, { archived: true }), `${cur.name} aus dem Katalog entfernt`)) dialog.close();
    } }, 'Aus dem Katalog entfernen'));
  const details = el('details', { class: 'editor' }, el('summary', {}, 'Artikel bearbeiten'), form);
  details.addEventListener('toggle', () => setEditing(details.open));
  return details;
}
