// Gericht bearbeiten oder neu anlegen (#bearbeiten/<id> bzw. #bearbeiten/neu).
// Arbeitet auf einer lokalen Kopie (draft); erst „Speichern“ bucht alles in einem Schritt (mit Rückgängig).
import { el, toast } from '../ui.js';
import { state, onChange, recipeById, itemById, categoryById } from '../store.js';
import { act } from '../ledger.js';
import { search, suggestFor, norm } from '../search.js';
import { stepsOf, ingredientsOf, optionsOf, isSimple, planNewRecipe, planRecipeSave } from '../recipes.js';
import { planNewItem } from '../stock.js';

const PRESET_TAGS = ['vegan', 'vegetarisch', '≤30 Min', 'resteauglich', 'Plan B', 'Lunch'];
const UNITS = ['g', 'ml', 'Stk', 'EL', 'TL', 'Prise', 'Zehe', 'Bund', 'Packung', 'Dose', 'Glas', 'Scheiben'];
const num = v => { const n = parseFloat(String(v).replace(',', '.')); return Number.isFinite(n) && n > 0 ? n : null; };
const show = n => n == null ? '' : String(n).replace('.', ',');

export function render(root, { params, setTitle }) {
  const id = params[0];
  let draft = null;
  const start = () => {
    if (draft || !state.loaded) return;
    const r = id === 'neu' ? null : recipeById(id);
    if (id !== 'neu' && !r) { root.replaceChildren(el('a', { href: '#kochen', class: 'back' }, '‹ Gerichte'), el('p', { class: 'muted' }, 'Dieses Gericht gibt es nicht (mehr).')); return; }
    draft = fromRecipe(r);
    setTitle(r ? 'Bearbeiten' : 'Neues Gericht');
    draw();
  };
  const draw = () => root.replaceChildren(...form(id === 'neu' ? null : recipeById(id), draft, draw));
  if (!state.loaded) root.append(el('p', { class: 'muted' }, 'Lädt …'));
  start();
  // Nur einmal aufbauen, sobald die Daten da sind – danach nicht unter den Fingern neu zeichnen
  return onChange(start);
}

function fromRecipe(r) {
  if (!r) return { fields: { name: '', servings: 2, minutes: null, cuisine: null, note: null, tags: [], reviewed: true }, steps: [], ingredients: [], newItems: [] };
  const steps = stepsOf(r, state.steps);
  return {
    fields: { name: r.name, servings: r.servings, minutes: r.minutes, cuisine: r.cuisine, note: r.note, tags: [...(r.tags || [])], reviewed: r.reviewed },
    steps: steps.map(s => ({ id: s.id, text: s.text })),
    ingredients: ingredientsOf(r, state.ingredients).map(i => {
      const opts = optionsOf(i, state.options), o = opts[0];
      const step = i.step_id ? steps.findIndex(s => s.id === i.step_id) : null;
      if (!isSimple(i, opts)) return { id: i.id, locked: true, name: i.name || 'Slot', step };
      return { id: i.id, item_id: o.item_id, category_id: o.category_id, amount: o.amount == null ? null : Number(o.amount), unit: o.unit, required: i.required, note: i.note, step };
    }).map(g => ({ ...g, step: g.step >= 0 ? g.step : null })),
    newItems: []
  };
}

const field = (label, input, hint) => el('label', { class: 'field' }, el('span', { class: 'muted small' }, label), input, hint ? el('span', { class: 'muted small' }, hint) : null);

function form(recipe, d, draw) {
  const f = d.fields;
  const bind = (key, input, parse = v => v.trim() || null) => { input.addEventListener('input', () => { f[key] = parse(input.value); }); return input; };
  const name = bind('name', el('input', { type: 'text', value: f.name, id: 'rName', 'aria-label': 'Name', required: true }), v => v.trim());
  const servings = bind('servings', el('input', { type: 'text', inputmode: 'numeric', value: f.servings, class: 'short', id: 'rServings' }), v => Math.max(1, Math.round(num(v) || 2)));
  const minutes = bind('minutes', el('input', { type: 'text', inputmode: 'numeric', value: f.minutes ?? '', class: 'short', id: 'rMinutes' }), v => num(v) ? Math.round(num(v)) : null);
  const cuisine = bind('cuisine', el('input', { type: 'text', value: f.cuisine ?? '', id: 'rCuisine', placeholder: 'z. B. Mediterran' }));
  const note = bind('note', el('textarea', { rows: '2', id: 'rNote' }, f.note ?? ''));
  const reviewed = el('input', { type: 'checkbox', id: 'rReviewed', checked: f.reviewed, onchange: e => { f.reviewed = e.target.checked; } });

  const allTags = [...new Set([...PRESET_TAGS, ...state.recipes.flatMap(r => r.tags || []), ...f.tags])];
  const newTag = el('input', { type: 'text', placeholder: 'eigener Tag', class: 'short-wide', 'aria-label': 'Neuer Tag' });
  const tags = el('div', { class: 'row chips', id: 'rTags' },
    allTags.map(t => el('button', { type: 'button', class: 'chip' + (f.tags.includes(t) ? ' on' : ''), 'aria-pressed': String(f.tags.includes(t)),
      onclick: () => { f.tags = f.tags.includes(t) ? f.tags.filter(x => x !== t) : [...f.tags, t]; draw(); } }, t)),
    newTag, el('button', { type: 'button', class: 'chip', onclick: () => { const t = newTag.value.trim(); if (t && !f.tags.includes(t)) f.tags.push(t); draw(); } }, '+'));

  return [
    el('a', { href: recipe ? '#rezept/' + recipe.id : '#kochen', class: 'back' }, recipe ? '‹ Zurück ohne Speichern' : '‹ Gerichte'),
    el('section', { class: 'card stack' },
      field('Name', name),
      el('div', { class: 'row' }, field('Portionen', servings), field('Minuten', minutes)),
      field('Küche', cuisine),
      field('Tags', tags),
      field('Notiz', note),
      el('label', { class: 'row check' }, reviewed, el('span', {}, 'Geprüft – das ist unsere Version'))),
    stepsSection(d, draw),
    ingredientsSection(d, draw),
    el('datalist', { id: 'units' }, UNITS.map(u => el('option', { value: u }))),
    el('div', { class: 'actions' },
      el('button', { type: 'button', class: 'btn primary', id: 'saveRecipe', onclick: () => saveRecipe(recipe, d) }, 'Speichern'),
      recipe ? el('button', { type: 'button', class: 'btn danger', id: 'archiveRecipe', onclick: () => archive(recipe) }, 'Gericht archivieren') : null)
  ];
}

function stepsSection(d, draw) {
  const move = (i, dir) => {
    const j = i + dir;
    if (j < 0 || j >= d.steps.length) return;
    [d.steps[i], d.steps[j]] = [d.steps[j], d.steps[i]];
    for (const g of d.ingredients) g.step = g.step === i ? j : g.step === j ? i : g.step;
    draw();
  };
  const remove = i => {
    d.steps.splice(i, 1);
    for (const g of d.ingredients) g.step = g.step === i ? null : g.step > i ? g.step - 1 : g.step;
    draw();
  };
  return el('section', { class: 'stack', id: 'rSteps' },
    el('h2', { class: 'section-title' }, 'Schritte'),
    el('p', { class: 'muted small' }, 'Zeiten wie „8 Min“ werden im Kochmodus zum Timer.'),
    el('ol', { class: 'edit-steps' }, d.steps.map((s, i) => {
      const ta = el('textarea', { rows: '3', 'aria-label': `Schritt ${i + 1}` }, s.text);
      ta.addEventListener('input', () => { s.text = ta.value; });
      return el('li', { class: 'card stack' }, ta,
        el('div', { class: 'row' },
          el('button', { type: 'button', class: 'chip', disabled: i === 0, 'aria-label': `Schritt ${i + 1} nach oben`, onclick: () => move(i, -1) }, '↑'),
          el('button', { type: 'button', class: 'chip', disabled: i === d.steps.length - 1, 'aria-label': `Schritt ${i + 1} nach unten`, onclick: () => move(i, 1) }, '↓'),
          el('button', { type: 'button', class: 'chip danger', 'aria-label': `Schritt ${i + 1} löschen`, onclick: () => remove(i) }, 'Löschen')));
    })),
    el('button', { type: 'button', class: 'btn', id: 'addStep', onclick: () => { d.steps.push({ text: '' }); draw(); } }, '+ Schritt'));
}

const labelOf = (g, d) => {
  if (g.item_id) {
    const it = itemById(g.item_id) || d.newItems.find(o => o.after.id === g.item_id)?.after;
    return `${it?.emoji || '·'} ${it?.name || '?'}`;
  }
  const c = categoryById(g.category_id);
  return `${c?.emoji || '·'} irgendein ${c?.name || '?'}`;
};

function ingredientsSection(d, draw) {
  const rows = d.ingredients.map((g, i) => {
    if (g.locked) return el('li', { class: 'card stack ing-edit' }, el('strong', {}, g.name), el('span', { class: 'muted small' }, 'Auswahl aus mehreren Zutaten – lässt sich hier noch nicht bearbeiten.'));
    const amount = el('input', { type: 'text', inputmode: 'decimal', value: show(g.amount), class: 'short', 'aria-label': 'Menge', placeholder: 'Menge' });
    amount.addEventListener('input', () => { g.amount = num(amount.value); });
    const unit = el('input', { type: 'text', value: g.unit || '', list: 'units', class: 'short', 'aria-label': 'Einheit', placeholder: 'Einheit' });
    unit.addEventListener('input', () => { g.unit = unit.value.trim() || null; });
    const step = el('select', { 'aria-label': 'Schritt', onchange: e => { g.step = e.target.value === '' ? null : Number(e.target.value); } },
      el('option', { value: '', selected: g.step == null }, 'kein Schritt'),
      d.steps.map((s, k) => el('option', { value: String(k), selected: g.step === k }, `Schritt ${k + 1}`)));
    const opt = el('input', { type: 'checkbox', checked: !g.required, onchange: e => { g.required = !e.target.checked; } });
    const noteIn = el('input', { type: 'text', value: g.note || '', placeholder: 'Notiz (z. B. „für Tobi“)', 'aria-label': 'Notiz' });
    noteIn.addEventListener('input', () => { g.note = noteIn.value.trim() || null; });
    return el('li', { class: 'card stack ing-edit' },
      el('div', { class: 'row between' }, el('strong', {}, labelOf(g, d)),
        el('button', { type: 'button', class: 'chip danger', 'aria-label': 'Zutat entfernen', onclick: () => { d.ingredients.splice(i, 1); draw(); } }, 'Entfernen')),
      el('div', { class: 'row' }, amount, unit, step),
      el('div', { class: 'row' }, el('label', { class: 'row check' }, opt, el('span', {}, 'optional')), noteIn));
  });
  return el('section', { class: 'stack', id: 'rIngredients' },
    el('h2', { class: 'section-title' }, 'Zutaten'),
    el('ul', { class: 'stack plain' }, rows),
    ingredientAdder(d, draw));
}

// Zutat hinzufügen: Artikel aus dem Katalog, eine Kategorie („irgendein Protein“) oder ein neuer Artikel
function ingredientAdder(d, draw) {
  const input = el('input', { type: 'search', id: 'ingQ', placeholder: '+ Zutat, z. B. Paprika', autocomplete: 'off', 'aria-label': 'Zutat hinzufügen' });
  const hits = el('ul', { class: 'card rows item-list', id: 'ingHits', hidden: true });
  const add = g => { d.ingredients.push({ amount: null, unit: null, required: true, note: null, step: null, ...g }); draw(); document.querySelector('#ingQ')?.focus(); };
  input.addEventListener('input', () => {
    const q = input.value.trim();
    hits.hidden = !q;
    if (!q) return;
    const items = search(q, [...state.items, ...d.newItems.map(o => o.after)], 6);
    const cats = state.categories.filter(c => norm(c.name).includes(norm(q)));
    const exact = items.some(i => [i.name, ...(i.aliases || [])].some(n => norm(n) === norm(q)));
    const name = q.charAt(0).toUpperCase() + q.slice(1);
    hits.replaceChildren(
      ...items.map(i => el('li', {}, el('button', { type: 'button', class: 'item-main', onclick: () => add({ item_id: i.id }) },
        el('span', { class: 'emoji' }, i.emoji || '·'), el('span', { class: 'item-name' }, i.name)))),
      ...cats.map(c => el('li', {}, el('button', { type: 'button', class: 'item-main', onclick: () => add({ category_id: c.id }) },
        el('span', { class: 'emoji' }, c.emoji || '·'), el('span', { class: 'item-name' }, `irgendein ${c.name}`), el('span', { class: 'muted small' }, ' Kategorie')))),
      exact ? null : el('li', {}, el('button', { type: 'button', class: 'create-btn', id: 'ingCreate', onclick: () => {
        const s = suggestFor(name, state.items, state.categories);
        const op = planNewItem({ name, category_id: s.category_id, tracking: s.tracking, location: s.location, emoji: s.emoji,
          shelf_life_days: s.tracking === 'frisch' ? s.shelf_life_days || 7 : null });
        d.newItems.push(op);
        add({ item_id: op.after.id });
      } }, `+ „${name}“ neu im Katalog anlegen`)));
  });
  return el('div', { class: 'stack' }, input, hits);
}

async function saveRecipe(recipe, d) {
  const f = d.fields;
  if (!f.name) return toast('Das Gericht braucht einen Namen.');
  if (state.recipes.some(r => r.id !== recipe?.id && norm(r.name) === norm(f.name))) return toast(`„${f.name}“ gibt es schon.`);
  const cleanSteps = { ...d, steps: d.steps.filter(s => s.text.trim()) };
  // Leere Schritte fallen weg; Zutaten, die darauf zeigten, verlieren nur die Zuordnung
  const keepIdx = d.steps.map((s, i) => s.text.trim() ? i : null).filter(i => i != null);
  cleanSteps.ingredients = d.ingredients.map(g => ({ ...g, step: g.step != null && keepIdx.includes(g.step) ? keepIdx.indexOf(g.step) : null }));
  let target = recipe, ops = [...d.newItems];
  if (!recipe) {
    const created = planNewRecipe(f);
    target = created[0].after;
    ops.push(...created, ...planRecipeSave(target, cleanSteps, { steps: [], ingredients: [], options: [] }));
  } else ops.push(...planRecipeSave(recipe, cleanSteps, state));
  if (!ops.length) { location.hash = '#rezept/' + target.id; return; }
  if (await act(recipe ? 'rezept_aendern' : 'rezept_neu', ops, `${f.name} gespeichert`)) location.hash = '#rezept/' + target.id;
}

async function archive(recipe) {
  if (await act('rezept_archiv', [{ table: 'recipe', before: recipe, after: { ...recipe, archived: true } }], `${recipe.name} archiviert`)) location.hash = '#kochen';
}
