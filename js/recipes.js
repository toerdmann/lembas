// Rezept-Logik ohne DOM/Netz: Zutaten & Schritte, „jetzt kochbar“, zuletzt gegessen, Mengen skalieren,
// Zeiten in Schritten erkennen (→ Timer) und Änderungen am Rezept als ops planen (für ledger.act).
import { countOf } from './stock.js';
import { daysUntil } from './dates.js';
import { scoreItem } from './search.js';

const uuid = () => crypto.randomUUID();

export const stepsOf = (recipe, steps) => steps.filter(s => s.recipe_id === recipe.id).sort((a, b) => a.pos - b.pos);
// Zeilen des Basisgerichts bzw. die Zusatzzutaten einer Variante
export const ingredientsOf = (recipe, ingredients, variant = null) => ingredients.filter(i => i.recipe_id === recipe.id && (i.variant_id ?? null) === (variant?.id ?? null)).sort((a, b) => a.pos - b.pos);
export const optionsOf = (ing, options) => options.filter(o => o.ingredient_id === ing.id).sort((a, b) => a.pos - b.pos);
export const variantsOf = (recipe, variants) => variants.filter(v => v.recipe_id === recipe.id).sort((a, b) => a.pos - b.pos);
// Einfache Zutat: ohne Namen, eine Option mit Artikel oder Kategorie. Alles andere ist ein Slot.
export const isSimple = (ing, opts) => !ing.name && !ing.per_person && opts.length === 1 && !opts[0].recipe_id;

// Ist ein Artikel „da“? Basics zählen, außer sie sind leer; „nur Einkaufsliste“ wird nicht geprüft.
export function itemStatus(item, stock) {
  if (!item || item.archived) return 'fehlt';
  if (item.tracking === 'basic') return item.basic_status === 'leer' ? 'fehlt' : item.basic_status === 'fast_alle' ? 'knapp' : 'da';
  if (item.tracking === 'nicht_tracken') return 'da';
  return countOf(item, stock) > 0 ? 'da' : 'fehlt';
}

const RANK = { da: 0, knapp: 1, fehlt: 2 };
const best = list => list.reduce((m, s) => (RANK[s] < RANK[m] ? s : m), 'fehlt');
const worst = list => list.reduce((m, s) => (RANK[s] > RANK[m] ? s : m), 'da');

// Eine Option: Artikel, Kategorie (via = Artikel, der sie füllt) oder Unterrezept (da, wenn dessen Zutaten da sind)
function optionStatus(opt, data, seen) {
  if (opt.item_id) {
    const item = data.items.find(i => i.id === opt.item_id) || null;
    return { opt, item, name: item?.name || '?', status: itemStatus(item, data.stock), via: null };
  }
  if (opt.recipe_id) {
    const recipe = data.recipes.find(r => r.id === opt.recipe_id) || null;
    const ok = recipe && !seen.includes(recipe.id) && availability(recipe, data, seen).cookable;
    return { opt, recipe, name: recipe?.name || '?', status: ok ? 'da' : 'fehlt', via: null };
  }
  const category = data.categories.find(c => c.id === opt.category_id) || null;
  const via = data.items.find(i => i.category_id === opt.category_id && !i.archived && itemStatus(i, data.stock) === 'da' && i.tracking !== 'nicht_tracken') || null;
  return { opt, category, name: category?.name || '?', status: via ? 'da' : 'fehlt', via };
}

// Status einer Zeile: { ing, simple, name, options, status: da|knapp|fehlt, items: Artikel für die „fast alle“-Chips }
// Eine passende Option reicht („nur Extra“ zählt nie). Bei pro-Person-Zeilen muss es für jede Person passen, für die es Optionen gibt.
export function ingredientStatus(ing, data, seen = []) {
  const opts = optionsOf(ing, data.options);
  const options = opts.map(o => optionStatus(o, data, seen));
  const simple = isSimple(ing, opts);
  const groups = [...new Set(opts.map(o => o.member_id ?? null))].map(m => options.filter(o => (o.opt.member_id ?? null) === m && o.opt.role !== 'extra').map(o => o.status));
  const items = options.filter(o => simple || o.status !== 'fehlt').map(o => o.item || o.via).filter(Boolean);
  return { ing, simple, options, items, name: ing.name || options[0]?.name || '?', status: groups.length ? worst(groups.map(best)) : 'fehlt' };
}

// Pflichtzutaten, die fehlen (der Rest zählt nicht)
export function availability(recipe, data, seen = []) {
  const list = ingredientsOf(recipe, data.ingredients).map(i => ingredientStatus(i, data, [...seen, recipe.id]));
  const missing = list.filter(s => s.ing.required && s.status === 'fehlt');
  return { list, missing, cookable: list.length > 0 && missing.length === 0 };
}

// Gegessen laut Plan (Historie + App): letztes Datum und Anzahl. Reste zählen nicht als eigenes Essen.
export function eaten(recipe, plan) {
  const done = plan.filter(p => p.recipe_id === recipe.id && p.status === 'gegessen' && p.kind === 'kochen');
  const last = done.reduce((m, p) => (p.date > m ? p.date : m), '');
  return { times: done.length, last: last || null, daysAgo: last ? -daysUntil(last) : null };
}

export function eatenLabel({ times, daysAgo }) {
  if (daysAgo == null) return 'noch nie gegessen';
  const ago = daysAgo === 0 ? 'heute' : daysAgo === 1 ? 'gestern' : daysAgo < 14 ? `vor ${daysAgo} Tagen`
    : daysAgo < 61 ? `vor ${Math.round(daysAgo / 7)} Wochen` : `vor ${Math.round(daysAgo / 30)} Monaten`;
  return `${times}× · zuletzt ${ago}`;
}

// Menge für andere Portionen; Darstellung mit ¼ ½ ¾ bei kleinen Zahlen
export const scale = (amount, servings, base) => amount == null ? null : amount * servings / (base || 2);
export function fmtAmount(n) {
  if (n == null) return '';
  if (n >= 10) return String(Math.round(n));
  const q = Math.round(n * 4) / 4, w = Math.floor(q), f = q - w;
  const frac = { 0.25: '¼', 0.5: '½', 0.75: '¾' }[f] || '';
  if (!w && !frac) return String(Math.round(n * 100) / 100).replace('.', ',');
  return (w ? String(w) : '') + frac;
}

// „ca. 8 Min“, „20–25 Minuten“, „1 Std“ → Teile mit Minuten (für fett + Timer). Bei Spannen gilt die längere Zeit.
const TIME = /(\d+(?:[.,]\d+)?)(?:\s*[–-]\s*(\d+(?:[.,]\d+)?))?\s*(Min(?:\.|uten)?|Std(?:\.|unden?)?)(?![a-zäöü])/gi;
export function timeParts(text) {
  const out = [];
  let last = 0;
  for (const m of text.matchAll(TIME)) {
    if (m.index > last) out.push({ text: text.slice(last, m.index) });
    const n = parseFloat((m[2] || m[1]).replace(',', '.'));
    out.push({ text: m[0], minutes: /^s/i.test(m[3]) ? n * 60 : n });
    last = m.index + m[0].length;
  }
  if (last < text.length) out.push({ text: text.slice(last) });
  return out;
}

// Liste filtern/sortieren für die Gerichte-Ansicht
export const LONG_AGO = 28;   // Tage: ab dann gilt ein Gericht als „lange nicht gegessen“
// Suche wie im Vorrat: unscharf über Name und Aliase („mousaka“ findet Moussaka)
export function recipeList(data, { query = '', tags = [], cookable = false, longAgo = false, unreviewed = false } = {}) {
  const q = query.trim();
  // Unterrezepte (Pizzateig) nur über die Suche
  const rows = data.recipes.filter(r => !r.archived && (q || !r.is_sub)).map(r => ({ r, e: eaten(r, data.plan), a: availability(r, data) }))
    .filter(({ r }) => !q || scoreItem(q, r) > 0)
    .filter(({ r }) => tags.every(t => (r.tags || []).includes(t)))
    .filter(({ a }) => !cookable || a.cookable)
    .filter(({ e }) => !longAgo || e.daysAgo == null || e.daysAgo >= LONG_AGO)
    .filter(({ r }) => !unreviewed || !r.reviewed);
  return longAgo
    // Lange nicht gegessen: das am längsten Vergessene zuerst, nie Gegessenes (Wunschliste) danach
    ? rows.sort((x, y) => (y.e.daysAgo ?? -1) - (x.e.daysAgo ?? -1) || x.r.name.localeCompare(y.r.name, 'de'))
    : rows.sort((x, y) => y.e.times - x.e.times || x.r.name.localeCompare(y.r.name, 'de'));
}

/* ---------- Änderungen planen ---------- */
const upd = (table, row, changes) => ({ table, before: row, after: { ...row, ...changes } });
const ins = (table, row) => ({ table, before: null, after: { id: uuid(), ...row } });
const del = (table, row) => ({ table, before: row, after: null });

// Neues Rezept (leer) – Name muss eindeutig sein
export const planNewRecipe = fields => [ins('recipe', { aliases: [], tags: [], cuisine: null, servings: 2, minutes: null, note: null, reviewed: true, archived: false, ...fields })];

// Rezept speichern: Felder + Schritte + Zutaten aus dem Formular gegen den aktuellen Stand abgleichen.
// draft = { fields, steps: [{ id?, text }], ingredients: [{ id?, item_id|category_id, amount, unit, required, step (Index|null), note }] }
// Slots kann der Editor noch nicht ändern: { id, locked: true, step } behält alles außer Schritt und Reihenfolge.
export function planRecipeSave(recipe, draft, { steps, ingredients, options }) {
  const ops = [];
  const sameFields = Object.entries(draft.fields).every(([k, v]) => JSON.stringify(recipe[k] ?? null) === JSON.stringify(v ?? null));
  if (!sameFields) ops.push(upd('recipe', recipe, draft.fields));
  const oldSteps = stepsOf(recipe, steps), oldIngs = ingredientsOf(recipe, ingredients);
  // Schritte: vorhandene anpassen, neue anlegen; Ids merken, damit Zutaten darauf zeigen können
  const stepIds = draft.steps.map((s, i) => {
    const old = s.id && oldSteps.find(o => o.id === s.id);
    if (old) { if (old.text !== s.text || old.pos !== i + 1) ops.push(upd('recipe_step', old, { text: s.text, pos: i + 1 })); return old.id; }
    const op = ins('recipe_step', { recipe_id: recipe.id, pos: i + 1, text: s.text, kind: 'aktiv', tip: null });
    ops.push(op);
    return op.after.id;
  });
  // Zeile und ihre Option einzeln abgleichen; beide Seiten in dieselbe Form bringen, damit fehlende Felder nicht als Änderung zählen
  const rowShape = (o, pos, step_id) => ({ required: o.required !== false, step_id: step_id ?? null, pos, note: o.note || null });
  const optShape = o => ({ item_id: o.item_id || null, category_id: o.item_id ? null : o.category_id || null, amount: o.amount == null ? null : Number(o.amount), unit: o.unit || null });
  const differs = (a, b) => JSON.stringify(a) !== JSON.stringify(b);
  const ingOps = [];
  draft.ingredients.forEach((g, i) => {
    const step_id = g.step != null ? stepIds[g.step] : null;
    const old = g.id && oldIngs.find(o => o.id === g.id);
    if (!old) {
      const op = ins('recipe_ingredient', { recipe_id: recipe.id, variant_id: null, name: null, per_person: false, ...rowShape(g, i, step_id) });
      ingOps.push(op, ins('ingredient_option', { ingredient_id: op.after.id, recipe_id: null, member_id: null, role: 'bevorzugt', hint: null, pos: 0, ...optShape(g) }));
      return;
    }
    const row = rowShape(g.locked ? old : g, i, step_id);
    if (differs(rowShape(old, old.pos, old.step_id), row)) ingOps.push(upd('recipe_ingredient', old, row));
    const opt = !g.locked && optionsOf(old, options)[0];
    if (opt && differs(optShape(opt), optShape(g))) ingOps.push(upd('ingredient_option', opt, optShape(g)));
  });
  // Reihenfolge: erst gelöschte Zutaten, dann Schritte (neu/geändert sind schon drin), dann Zutaten, zuletzt gelöschte Schritte
  const goneIngs = oldIngs.filter(o => !draft.ingredients.some(g => g.id === o.id)).flatMap(o => [...optionsOf(o, options).map(x => del('ingredient_option', x)), del('recipe_ingredient', o)]);
  const goneSteps = oldSteps.filter(o => !draft.steps.some(s => s.id === o.id)).map(o => del('recipe_step', o));
  return [...goneIngs, ...ops, ...ingOps, ...goneSteps];
}
