// Gericht bearbeiten oder neu anlegen (#bearbeiten/<id> bzw. #bearbeiten/neu).
// Arbeitet auf einer lokalen Kopie (draft); erst „Speichern“ bucht alles in einem Schritt (mit Rückgängig).
import { el, toast } from '../ui.js';
import { state, onChange, recipeById, itemById, categoryById } from '../store.js';
import { act } from '../ledger.js';
import { search, suggestFor, ruleFor, norm } from '../search.js';
import { stepsOf, optionsOf, variantsOf, planNewRecipe, planRecipeSave, tidyOptions, splitByPerson } from '../recipes.js';
import { planNewItem } from '../stock.js';

const PRESET_TAGS = ['vegan', 'vegetarisch', '≤30 Min', 'resteauglich', 'Plan B', 'Lunch'];
const UNITS = ['g', 'ml', 'Stk', 'EL', 'TL', 'Prise', 'Zehe', 'Bund', 'Packung', 'Dose', 'Glas', 'Scheiben'];
const ROLE = [['bevorzugt', '★ bevorzugt'], ['geht_auch', 'geht auch'], ['extra', 'nur extra']];
const KIND = [['aktiv', 'aktiv'], ['dranbleiben', '👀 dranbleiben'], ['nebenbei', '☕ läuft nebenbei']];
const uuid = () => crypto.randomUUID();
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
  if (!r) return { fields: { name: '', servings: 2, minutes: null, cuisine: null, note: null, tags: [], reviewed: true, is_sub: false, base_amount: null, base_unit: null }, steps: [], variants: [], ingredients: [], newItems: [] };
  return {
    fields: { name: r.name, servings: r.servings, minutes: r.minutes, cuisine: r.cuisine, note: r.note, tags: [...(r.tags || [])], reviewed: r.reviewed,
      is_sub: !!r.is_sub, base_amount: r.base_amount == null ? null : Number(r.base_amount), base_unit: r.base_unit },
    steps: stepsOf(r, state.steps).map(s => ({ ...s })),
    variants: variantsOf(r, state.variants).map(v => ({ ...v, choices: state.choices.filter(c => c.variant_id === v.id).map(c => c.option_id) })),
    ingredients: state.ingredients.filter(i => i.recipe_id === r.id).sort((x, y) => x.pos - y.pos)
      .map(i => ({ ...i, options: optionsOf(i, state.options).map(o => ({ ...o, amount: o.amount == null ? null : Number(o.amount) })) })),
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
  const isSub = el('input', { type: 'checkbox', id: 'rIsSub', checked: f.is_sub, onchange: e => { f.is_sub = e.target.checked; draw(); } });
  const baseAmount = bind('base_amount', el('input', { type: 'text', inputmode: 'decimal', value: show(f.base_amount), class: 'short', id: 'rBaseAmount', placeholder: 'z. B. 480' }), num);
  const baseUnit = bind('base_unit', el('input', { type: 'text', value: f.base_unit ?? '', class: 'short', id: 'rBaseUnit', list: 'units', placeholder: 'g' }));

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
      el('label', { class: 'row check' }, reviewed, el('span', {}, 'Geprüft – das ist unsere Version')),
      el('label', { class: 'row check' }, isSub, el('span', {}, 'Unterrezept (z. B. Pizzateig)')),
      f.is_sub ? el('div', { class: 'stack' }, el('div', { class: 'row' }, field('Ergibt', baseAmount), field('Einheit', baseUnit)),
        el('span', { class: 'muted small' }, 'Die Zutaten gelten für diese Menge. Leer = für die Portionen oben.')) : null),
    stepsSection(d, draw),
    ingredientsSection(recipe, d, draw),
    variantsSection(recipe, d, draw),
    el('datalist', { id: 'units' }, UNITS.map(u => el('option', { value: u }))),
    el('div', { class: 'actions' },
      el('button', { type: 'button', class: 'btn primary', id: 'saveRecipe', onclick: () => saveRecipe(recipe, d) }, 'Speichern'),
      recipe ? el('button', { type: 'button', class: 'btn danger', id: 'archiveRecipe', onclick: () => archive(recipe) }, 'Gericht archivieren') : null)
  ];
}

// Zeile i um dir verschieben, aber nur innerhalb gleicher Nachbarn (same = gleiche Variante / Person / Rolle)
function swap(list, i, dir, same = () => true) {
  let j = i + dir;
  while (j >= 0 && j < list.length && !same(list[j], list[i])) j += dir;
  if (j < 0 || j >= list.length) return false;
  [list[i], list[j]] = [list[j], list[i]];
  return true;
}
const arrows = (what, move) => [[-1, '↑', 'nach oben'], [1, '↓', 'nach unten']].map(([dir, sign, text]) =>
  el('button', { type: 'button', class: 'chip', 'aria-label': `${what} ${text}`, onclick: () => move(dir) }, sign));
const textIn = (obj, key, attrs, parse = v => v.trim() || null) => {
  const input = el('input', { type: 'text', value: typeof obj[key] === 'number' ? show(obj[key]) : obj[key] || '', ...attrs });
  input.addEventListener('input', () => { obj[key] = parse(input.value); });
  return input;
};
const select = (label, list, value, onchange) => el('select', { 'aria-label': label, onchange: e => onchange(e.target.value) },
  list.map(([v, text]) => el('option', { value: v, selected: v === value }, text)));
const checkbox = (text, checked, onchange) => el('label', { class: 'row check' }, el('input', { type: 'checkbox', checked, onchange: e => onchange(e.target.checked) }), el('span', {}, text));
// Aufklappbare Karte; ob sie offen ist, merkt sich der Entwurf (obj.open)
function foldCard(obj, title, sub, body) {
  const subEl = el('span', { class: 'muted small' }, sub());
  const box = el('details', { class: 'card fold', open: !!obj.open }, el('summary', {}, el('strong', {}, title), subEl), el('div', { class: 'stack' }, body));
  box.addEventListener('toggle', () => { obj.open = box.open; subEl.textContent = sub(); });
  return box;
}

function stepsSection(d, draw) {
  return el('section', { class: 'stack', id: 'rSteps' },
    el('h2', { class: 'section-title' }, 'Schritte'),
    el('p', { class: 'muted small' }, 'Zeiten wie „8 Min“ werden im Kochmodus zum Timer.'),
    el('ol', { class: 'edit-steps' }, d.steps.map((s, i) => {
      const ta = el('textarea', { rows: '3', 'aria-label': `Schritt ${i + 1}` }, s.text);
      ta.addEventListener('input', () => { s.text = ta.value; });
      return el('li', { class: 'card stack ing-edit' }, ta,
        el('div', { class: 'row' }, textIn(s, 'tip', { placeholder: 'Tipp (optional)', 'aria-label': `Tipp zu Schritt ${i + 1}` })),
        el('div', { class: 'row' }, select(`Art von Schritt ${i + 1}`, KIND, s.kind || 'aktiv', v => { s.kind = v; }),
          arrows(`Schritt ${i + 1}`, dir => { if (swap(d.steps, i, dir)) draw(); }),
          el('button', { type: 'button', class: 'chip danger', 'aria-label': `Schritt ${i + 1} löschen`, onclick: () => {
            d.steps.splice(i, 1);
            for (const g of d.ingredients) if (g.step_id === s.id) g.step_id = null;
            draw();
          } }, 'Löschen')));
    })),
    el('button', { type: 'button', class: 'btn', id: 'addStep', onclick: () => { d.steps.push({ id: uuid(), text: '', kind: 'aktiv', tip: null }); draw(); } }, '+ Schritt'));
}

/* ---------- Zutaten: einfache Zeile oder Slot mit mehreren Optionen ---------- */
const newItemOf = (o, d) => d.newItems.find(n => n.after.id === o.item_id);
const targetOf = (o, d) => o.item_id ? itemById(o.item_id) || newItemOf(o, d)?.after : o.recipe_id ? recipeById(o.recipe_id) : categoryById(o.category_id);
const nameOf = (o, d) => (o.category_id ? 'irgendein ' : '') + (targetOf(o, d)?.name || '?');
const labelOf = (o, d) => `${targetOf(o, d)?.emoji || (o.recipe_id ? '🥣' : '·')} ${nameOf(o, d)}`;
const amountOf = o => o.amount == null ? '' : ` ${show(o.amount)} ${o.unit || ''}`.trimEnd();
const memberName = id => state.members.find(m => m.id === id)?.name;

function rowSummary(g, d) {
  const single = g.options.length === 1 && !g.name;
  const people = [...new Set(g.options.map(o => o.member_id ?? null))].map(m => {
    const list = g.options.filter(o => (o.member_id ?? null) === m).map(o => nameOf(o, d) + amountOf(o)).join(', ');
    return m ? `${memberName(m)}: ${list}` : single ? amountOf(g.options[0]).trim() : list;
  });
  const step = d.steps.findIndex(s => s.id === g.step_id);
  return [...people, step >= 0 ? `Schritt ${step + 1}` : null, g.required === false ? 'optional' : null, g.note].filter(Boolean).join(' · ');
}

const newRow = (option, variant_id) => ({ id: uuid(), variant_id, name: null, required: true, per_person: false, note: null, step_id: null, open: true, options: [newOption(option)] });
const newOption = o => ({ id: uuid(), item_id: null, category_id: null, recipe_id: null, amount: null, unit: null, role: 'bevorzugt', member_id: null, hint: null, ...o });

function ingredientRow(recipe, g, d, draw) {
  const step = select('Schritt', [['', 'kein Schritt'], ...d.steps.map((s, k) => [s.id, `Schritt ${k + 1}`])], g.step_id || '', v => { g.step_id = v || null; });
  const people = g.per_person ? [...new Set([...state.members.map(m => m.id), ...g.options.map(o => o.member_id ?? null)])] : [null];
  const slot = g.options.length > 1 || g.name || g.per_person;
  const alternatives = m => adder(recipe, d, { label: g.per_person ? `Option für ${memberName(m) || 'alle'}` : 'Alternative', placeholder: g.per_person ? `+ Option für ${memberName(m) || 'alle'}` : '+ Alternative, z. B. Gouda',
    onAdd: o => { g.options = tidyOptions([...g.options, newOption({ role: 'geht_auch', member_id: m, ...o })]); draw(); } });
  const body = [
    ...people.flatMap(m => [g.per_person ? el('h3', { class: 'person-title' }, memberName(m) || 'Alle') : null,
      ...g.options.filter(o => (o.member_id ?? null) === m).map(o => optionBox(g, o, d, draw)), slot ? alternatives(m) : null]).filter(Boolean),
    el('div', { class: 'row' }, step, checkbox('optional', g.required === false, v => { g.required = !v; })),
    el('div', { class: 'row' }, textIn(g, 'note', { placeholder: 'Notiz', 'aria-label': 'Notiz' })),
    slot ? el('div', { class: 'row' }, textIn(g, 'name', { placeholder: 'Name der Auswahl, z. B. Käse', 'aria-label': 'Name der Auswahl' })) : alternatives(null),
    state.members.length > 1 ? checkbox('Pro Person unterschiedlich', g.per_person, v => {
      g.per_person = v;
      g.options = splitByPerson(g.options, v ? state.members.map(m => m.id) : null);
      draw();
    }) : null,
    el('div', { class: 'row' },
      arrows('Zutat', dir => { if (swap(d.ingredients, d.ingredients.indexOf(g), dir, (a, b) => (a.variant_id || null) === (b.variant_id || null))) draw(); }),
      el('button', { type: 'button', class: 'chip danger', 'aria-label': 'Zutat entfernen', onclick: () => { d.ingredients.splice(d.ingredients.indexOf(g), 1); draw(); } }, 'Entfernen'))
  ];
  return el('li', { class: 'ing-edit', 'data-row': g.id }, foldCard(g, g.name || (g.options.length ? labelOf(g.options[0], d) : 'Auswahl ohne Zutat'), () => rowSummary(g, d), body));
}

function optionBox(g, o, d, draw) {
  const mates = g.options.filter(x => (x.member_id ?? null) === (o.member_id ?? null));
  const many = mates.length > 1, slot = g.options.length > 1 || g.name;
  const created = newItemOf(o, d);
  return el('div', { class: 'opt-edit stack', 'data-option': o.id },
    slot || g.per_person ? el('div', { class: 'row between' }, el('strong', {}, labelOf(o, d)),
      el('button', { type: 'button', class: 'chip danger', 'aria-label': `${nameOf(o, d)} entfernen`, onclick: () => { g.options = tidyOptions(g.options.filter(x => x !== o)); draw(); } }, '×')) : null,
    created ? newItemFields(created.after, draw) : null,
    el('div', { class: 'row' },
      textIn(o, 'amount', { inputmode: 'decimal', class: 'short', 'aria-label': 'Menge', placeholder: 'Menge' }, num),
      textIn(o, 'unit', { list: 'units', class: 'short', 'aria-label': 'Einheit', placeholder: 'Einheit' })),
    many ? el('div', { class: 'row' }, select(`Rolle von ${nameOf(o, d)}`, ROLE, o.role, v => { o.role = v; g.options = tidyOptions(g.options); draw(); }),
      arrows(nameOf(o, d), dir => { if (swap(g.options, g.options.indexOf(o), dir, (a, b) => (a.member_id ?? null) === (b.member_id ?? null) && a.role === b.role)) draw(); })) : null,
    slot || o.hint ? el('div', { class: 'row' }, textIn(o, 'hint', { placeholder: 'Hinweis, z. B. „4 Min dämpfen“', 'aria-label': `Hinweis zu ${nameOf(o, d)}` })) : null);
}

// Neuer Artikel: Vorschlag direkt korrigieren
function newItemFields(item, draw) {
  const setBasic = basic => {
    const rule = ruleFor(item.name), fallback = rule.tracking === 'basic' ? { tracking: 'vorrat', location: 'vorrat' } : rule;
    Object.assign(item, basic ? { tracking: 'basic', location: 'vorrat', basic_status: 'ok', shelf_life_days: null }
      : { tracking: fallback.tracking, location: fallback.location, basic_status: null, shelf_life_days: fallback.tracking === 'frisch' ? fallback.days || 7 : null });
  };
  return el('div', { class: 'stack new-item' },
    el('span', { class: 'muted small' }, 'Neu im Katalog'),
    el('div', { class: 'row' },
      textIn(item, 'emoji', { class: 'short emoji-in', 'aria-label': 'Emoji', placeholder: 'Emoji' }),
      select('Kategorie', state.categories.map(c => [c.id, `${c.emoji || ''} ${c.name}`]), item.category_id, v => {
        // Emoji der alten Kategorie wandert mit, ein eigenes bleibt
        if (!item.emoji || item.emoji === categoryById(item.category_id)?.emoji) item.emoji = categoryById(v)?.emoji ?? null;
        item.category_id = v;
        draw();
      })),
    checkbox('Basic (immer im Haus, ohne Zählen)', item.tracking === 'basic', setBasic));
}

function ingredientsSection(recipe, d, draw) {
  return el('section', { class: 'stack', id: 'rIngredients' },
    el('h2', { class: 'section-title' }, 'Zutaten'),
    el('p', { class: 'muted small' }, 'Antippen zum Bearbeiten. Mit „Alternative“ wird aus einer Zutat eine Auswahl.'),
    el('ul', { class: 'stack plain' }, d.ingredients.filter(g => !g.variant_id).map(g => ingredientRow(recipe, g, d, draw))),
    adder(recipe, d, { id: 'ing', label: 'Zutat hinzufügen', placeholder: '+ Zutat, z. B. Paprika', onAdd: o => { d.ingredients.push(newRow(o, null)); draw(); document.querySelector('#ingQ')?.focus(); } }));
}

/* ---------- Varianten: Name, Anleitung, Zusatzzutaten, Vorauswahl ---------- */
function variantsSection(recipe, d, draw) {
  // Vorauswahl nur, wo es (je Person) wirklich etwas zu wählen gibt
  const choosable = g => g.options.filter(o => g.options.some(x => x !== o && (x.member_id ?? null) === (o.member_id ?? null)));
  const slots = d.ingredients.filter(g => !g.variant_id && choosable(g).length);
  return el('section', { class: 'stack', id: 'rVariants' },
    el('h2', { class: 'section-title' }, 'Varianten'),
    d.variants.length ? null : el('p', { class: 'muted small' }, 'Für Gerichte mit mehreren Spielarten, z. B. Greek und Halloumi bei Wrap & Bowl.'),
    el('ul', { class: 'stack plain' }, d.variants.map((v, i) => {
      const note = el('textarea', { rows: '4', 'aria-label': 'Anleitung oder Notiz' }, v.note || '');
      note.addEventListener('input', () => { v.note = note.value.trim() || null; });
      const rows = d.ingredients.filter(g => g.variant_id === v.id);
      const used = state.plan.filter(p => p.variant_id === v.id).length;
      return el('li', { 'data-variant': v.id }, foldCard(v, v.name || 'Neue Variante', () => rows.map(g => g.name || nameOf(g.options[0], d)).join(', '), [
        field('Name', textIn(v, 'name', { 'aria-label': 'Name der Variante' }, x => x.trim())),
        field('Anleitung oder Notiz', note),
        slots.length ? el('p', { class: 'muted small' }, 'Vorauswahl: Was gehört zu dieser Variante?') : null,
        slots.map(g => el('div', { class: 'stack' }, el('strong', { class: 'small' }, g.name || nameOf(g.options[0], d)),
          el('div', { class: 'row chips' }, choosable(g).map(o => {
            const on = v.choices.includes(o.id);
            return el('button', { type: 'button', class: 'chip' + (on ? ' on' : ''), 'aria-pressed': String(on),
              onclick: () => { v.choices = on ? v.choices.filter(x => x !== o.id) : [...v.choices, o.id]; draw(); } }, (o.member_id ? memberName(o.member_id) + ': ' : '') + nameOf(o, d) + amountOf(o));
          })))),
        el('strong', { class: 'small' }, 'Zusätzliche Zutaten'),
        el('ul', { class: 'stack plain' }, rows.map(g => ingredientRow(recipe, g, d, draw))),
        adder(recipe, d, { label: 'Zutat der Variante', placeholder: '+ Zutat nur für diese Variante', onAdd: o => { d.ingredients.push(newRow(o, v.id)); draw(); } }),
        el('div', { class: 'row' }, arrows('Variante', dir => { if (swap(d.variants, i, dir)) draw(); }),
          el('button', { type: 'button', class: 'chip danger', 'aria-label': 'Variante löschen', onclick: () => {
            d.variants.splice(i, 1);
            d.ingredients = d.ingredients.filter(g => g.variant_id !== v.id);
            draw();
          } }, 'Löschen')),
        used ? el('span', { class: 'muted small' }, `Beim Löschen bleiben ${used} Planeinträge beim Gericht, nur ohne Variante.`) : null
      ].flat().filter(Boolean)));
    })),
    el('button', { type: 'button', class: 'btn', id: 'addVariant', onclick: () => { d.variants.push({ id: uuid(), name: '', note: null, choices: [], open: true }); draw(); } }, '+ Variante'));
}

// Suchfeld: Artikel aus dem Katalog, Kategorie („irgendein Protein“), Unterrezept oder neuer Artikel → onAdd(Option)
function adder(recipe, d, { id, label, placeholder, onAdd }) {
  const input = el('input', { type: 'search', id: id && id + 'Q', placeholder, autocomplete: 'off', 'aria-label': label });
  const hits = el('ul', { class: 'card rows item-list hits', id: id && id + 'Hits', hidden: true });
  const hit = (option, emoji, name, kind) => el('li', {}, el('button', { type: 'button', class: 'item-main', onclick: () => onAdd(option) },
    el('span', { class: 'emoji' }, emoji || '·'), el('span', { class: 'item-name' }, name), kind ? el('span', { class: 'muted small' }, ' ' + kind) : null));
  input.addEventListener('input', () => {
    const q = input.value.trim();
    hits.hidden = !q;
    if (!q) return;
    const items = search(q, [...state.items, ...d.newItems.map(o => o.after)], 6);
    const cats = state.categories.filter(c => norm(c.name).includes(norm(q)));
    const subs = search(q, state.recipes.filter(r => r.is_sub && !r.archived && r.id !== recipe?.id), 3);
    const exact = items.some(i => [i.name, ...(i.aliases || [])].some(n => norm(n) === norm(q)));
    const name = q.charAt(0).toUpperCase() + q.slice(1);
    hits.replaceChildren(...[
      ...subs.map(r => hit({ recipe_id: r.id, amount: r.base_amount == null ? r.servings : Number(r.base_amount), unit: r.base_amount == null ? 'Portionen' : r.base_unit }, '🥣', r.name, 'Unterrezept')),
      ...items.map(i => hit({ item_id: i.id }, i.emoji, i.name)),
      ...cats.map(c => hit({ category_id: c.id }, c.emoji, `irgendein ${c.name}`, 'Kategorie')),
      exact ? null : el('li', {}, el('button', { type: 'button', class: 'create-btn', id: id && id + 'Create', onclick: () => {
        const s = suggestFor(name, state.items, state.categories);
        const op = planNewItem({ name, category_id: s.category_id, tracking: s.tracking, location: s.location, emoji: s.emoji,
          shelf_life_days: s.tracking === 'frisch' ? s.shelf_life_days || 7 : null });
        d.newItems.push(op);
        onAdd({ item_id: op.after.id });
      } }, `+ „${name}“ neu im Katalog anlegen`))
    ].filter(Boolean));
  });
  return el('div', { class: 'stack' }, input, hits);
}

// Freier Name für ein archiviertes Gericht, das den gewünschten Namen noch belegt
function oldName(name) {
  for (let i = 1; ; i++) {
    const n = `${name} (alt${i > 1 ? ' ' + i : ''})`;
    if (!state.recipes.some(r => norm(r.name) === norm(n))) return n;
  }
}

async function saveRecipe(recipe, d, rename = null) {
  const f = d.fields;
  if (!f.name) return toast('Das Gericht braucht einen Namen.');
  const taken = state.recipes.find(r => r.id !== recipe?.id && norm(r.name) === norm(f.name));
  if (taken && !taken.archived) return toast(`„${taken.name}“ gibt es schon.`);
  if (taken && rename !== taken) return toast(`„${taken.name}“ heißt schon ein archiviertes Gericht.`, { label: 'Altes umbenennen', run: () => saveRecipe(recipe, d, taken) });
  const names = d.variants.map(v => norm(v.name));
  if (names.some(n => !n)) return toast('Jede Variante braucht einen Namen.');
  if (new Set(names).size < names.length) return toast('Zwei Varianten heißen gleich.');
  // Leere Schritte und Zeilen ohne Option fallen weg; Zutaten verlieren dann nur die Zuordnung zum Schritt
  const steps = d.steps.filter(s => s.text.trim());
  const ingredients = d.ingredients.filter(g => g.options.length).map(g => ({ ...g, step_id: steps.some(s => s.id === g.step_id) ? g.step_id : null }));
  const clean = { ...d, fields: f.is_sub ? f : { ...f, base_amount: null, base_unit: null }, steps, ingredients };
  const ops = [
    ...(taken ? [{ table: 'recipe', before: taken, after: { ...taken, name: oldName(taken.name) } }] : []),
    ...d.newItems.filter(n => ingredients.some(g => g.options.some(o => o.item_id === n.after.id)))
  ];
  let target = recipe;
  if (!recipe) {
    const created = planNewRecipe(clean.fields);
    target = created[0].after;
    ops.push(...created, ...planRecipeSave(target, clean, { steps: [], ingredients: [], options: [] }));
  } else ops.push(...planRecipeSave(recipe, clean, state));
  if (!ops.length) { location.hash = '#rezept/' + target.id; return; }
  if (await act(recipe ? 'rezept_aendern' : 'rezept_neu', ops, `${f.name} gespeichert`)) location.hash = '#rezept/' + target.id;
}

async function archive(recipe) {
  if (await act('rezept_archiv', [{ table: 'recipe', before: recipe, after: { ...recipe, archived: true } }], `${recipe.name} archiviert`)) location.hash = '#kochen';
}
