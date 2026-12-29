// Gericht im Detail: Variante und Portionen bzw. Personen wählen, Zutaten mit Ampel, Unterrezepte, Schritte, Kochmodus, Bearbeiten.
import { el } from '../ui.js';
import { state, onChange, recipeById } from '../store.js';
import { act } from '../ledger.js';
import { availability, missingNames, subRecipes, variantsOf, stepsOf, eaten, eatenLabel, lastVariant, fmtAmount, timeParts } from '../recipes.js';

// Auswahl pro Gericht (für Detail und Kochmodus, solange die App offen ist)
const portions = new Map(), variantOf = new Map(), personOf = new Map(), openSubs = new Set();

// { variant, people: [ids]|null, personal, n, factor, label, a: Verfügbarkeit, subs: Unterrezepte }
export function selection(r) {
  const variant = variantsOf(r, state.variants).find(v => v.id === variantOf.get(r.id)) || null;
  const personal = state.ingredients.some(i => i.recipe_id === r.id && i.per_person);
  const chosen = state.members.filter(m => !personOf.get(r.id) || m.id === personOf.get(r.id));
  const people = personal ? chosen.map(m => m.id) : null;
  const base = r.servings || 2;
  const n = personal ? chosen.length : portions.get(r.id) || base;
  const a = availability(r, state, { variant, people });
  return { variant, people, personal, n, factor: n / base, a, subs: subRecipes(a.list, state, n / base),
    label: personal ? chosen.map(m => m.name).join(' & ') : `${n} Portionen` };
}

// Ampel, immer mit Text
const STATUS = { da: 'da', ersatz: 'Ersatz', knapp: 'fast alle', fehlt: 'fehlt' };
export const STEP_KIND = { dranbleiben: '👀 Dranbleiben', nebenbei: '☕ Läuft nebenbei' };

export function render(root, { params, setTitle }) {
  const id = params[0];
  const draw = () => {
    const r = recipeById(id);
    if (!state.loaded) { root.replaceChildren(el('p', { class: 'muted' }, 'Lädt …')); return; }
    if (!r) { root.replaceChildren(el('a', { href: '#kochen', class: 'back' }, '‹ Gerichte'), el('p', { class: 'muted' }, 'Dieses Gericht gibt es nicht (mehr).')); return; }
    setTitle(r.name);
    root.replaceChildren(...view(r, draw).filter(Boolean));
  };
  draw();
  return onChange(draw);
}

// Ein Schritt mit fett gesetzten Zeiten; onTime(minuten) macht sie antippbar (Kochmodus)
export function stepText(text, onTime) {
  return timeParts(text).map(p => !p.minutes ? p.text
    : onTime ? el('button', { type: 'button', class: 'time', onclick: () => onTime(p.minutes, p.text), 'aria-label': `Timer ${p.text} starten` }, '⏱ ' + p.text)
    : el('strong', {}, p.text));
}

// Slot: was genommen wird, darunter die Alternativen
function slotText({ ing, options, want, used, status }) {
  const names = f => options.filter(f).map(o => o.name).join(', ');
  const main = status === 'ersatz' ? `${used.name} statt ${want.name}` : used?.via ? `${used.via.name} (${used.name})` : used?.name;
  const other = names(o => o !== used && !(status === 'ersatz' && o === want) && o.role !== 'extra' && o.name !== used?.name), extra = names(o => o.role === 'extra');
  return [[ing.name || status === 'ersatz' ? main : null, ing.note].filter(Boolean).join(' · '), [other && `oder ${other}`, extra && `extra: ${extra}`].filter(Boolean).join(' · ')].filter(Boolean);
}

// Zutatenzeile (Detail und Kochmodus). factor skaliert gemeinsame Mengen, pro-Person-Mengen gelten für eine Person.
export function ingredientLine(s, factor) {
  const { ing, status, used } = s;
  const { opt, item, category, recipe, via } = used || {};
  const amount = opt?.amount == null ? '' : [fmtAmount(Number(opt.amount) * (s.member ? 1 : factor)), opt.unit].filter(Boolean).join(' ');
  const name = s.simple && category ? `irgendein ${category.name}` : s.name;
  const sub = s.simple ? [[ing.note, via ? `da: ${via.name}` : null].filter(Boolean).join(' · ')].filter(Boolean) : slotText(s);
  return el('li', { class: `ing ${status}` },
    el('span', { class: 'emoji', 'aria-hidden': 'true' }, item?.emoji || via?.emoji || category?.emoji || (recipe ? '🥣' : '·')),
    el('span', { class: 'ing-text' },
      el('span', { class: 'ing-name' }, name, !ing.required ? el('span', { class: 'muted small' }, ' · optional') : null),
      sub.map(t => el('span', { class: 'muted small' }, t))),
    el('span', { class: 'ing-side' },
      amount ? el('span', { class: 'ing-amount' }, amount) : null,
      el('span', { class: 'ing-state' }, el('span', { class: `dot ${status}`, 'aria-hidden': 'true' }), STATUS[status])));
}

// Gemeinsame Zutaten oben, darunter ein Bereich je Person
export function ingredientLists(list, factor, big = false, id = 'ingredients') {
  const ul = (lines, id) => el('ul', { class: 'card rows ings' + (big ? ' big' : ''), id }, lines.map(s => ingredientLine(s, factor)));
  const common = list.filter(s => !s.member);
  return [common.length ? ul(common, id) : null,
    ...state.members.filter(m => list.some(s => s.member === m.id)).map(m => el('div', { class: 'stack person', 'data-member': m.id },
      el('h3', { class: 'person-title' }, m.name), ul(list.filter(s => s.member === m.id))))].filter(Boolean);
}

function chipRow(id, label, chips) {
  return el('div', { class: 'row chips', role: 'group', 'aria-label': label, id }, chips.map(([text, on, onclick]) =>
    el('button', { type: 'button', class: 'chip' + (on ? ' on' : ''), 'aria-pressed': String(on), onclick }, text)));
}

// Varianten als Chips; nochmal tippen = freie Kombination
function variantsSection(r, sel, draw) {
  const variants = variantsOf(r, state.variants);
  if (!variants.length) return null;
  return el('section', { class: 'stack', id: 'variants' },
    el('h2', { class: 'section-title' }, 'Variante'),
    chipRow('variantChips', 'Variante', variants.map(v => {
      const { times } = eaten(r, state.plan, v), on = sel.variant?.id === v.id;
      return [times ? `${v.name} ${times}×` : v.name, on, () => { variantOf.set(r.id, on ? null : v.id); draw(); }];
    })),
    sel.variant?.note ? el('p', { class: 'note' }, sel.variant.note) : null);
}

// Unterrezept zum Aufklappen, Mengen passend hochgerechnet
function subSection(s) {
  const d = el('details', { class: 'editor sub', open: openSubs.has(s.recipe.id) },
    el('summary', {}, `${s.recipe.name} · ${fmtAmount(s.amount)} ${s.unit || 'Portionen'}`),
    el('div', { class: 'stack' }, ...ingredientLists(s.list, s.factor, false, 'sub-' + s.recipe.id), el('a', { href: '#rezept/' + s.recipe.id }, 'Zum Rezept')));
  d.addEventListener('toggle', () => openSubs[d.open ? 'add' : 'delete'](s.recipe.id));
  return d;
}

function view(r, draw) {
  const sel = selection(r);
  const { a, n } = sel;
  const steps = stepsOf(r, state.steps);
  const setN = v => { portions.set(r.id, Math.max(1, v)); draw(); };
  const meta = [r.minutes ? `⏱ ${r.minutes} Min` : null, r.cuisine, eatenLabel(eaten(r, state.plan), lastVariant(r, state))].filter(Boolean).join(' · ');
  const hasVariants = variantsOf(r, state.variants).length > 0;
  const empty = !a.list.length && !steps.length && hasVariants && !sel.variant;
  return [
    el('a', { href: '#kochen', class: 'back' }, '‹ Gerichte'),
    r.reviewed ? null : el('section', { class: 'card draft-note', id: 'draftNote' },
      el('p', {}, el('strong', {}, 'Ungeprüft. '), 'Das ist ein Entwurf. Stimmt er mit eurer Version überein?'),
      el('div', { class: 'row' },
        el('a', { class: 'btn', href: '#bearbeiten/' + r.id }, 'Anpassen'),
        el('button', { type: 'button', class: 'btn primary', id: 'markReviewed',
          onclick: () => act('rezept_geprueft', [{ table: 'recipe', before: r, after: { ...r, reviewed: true } }], `${r.name} ist geprüft`) }, 'Passt so'))),
    el('p', { class: 'muted' }, meta),
    r.tags?.length ? el('div', { class: 'row chips' }, r.tags.map(t => el('span', { class: 'chip static' }, t))) : null,
    r.note ? el('p', { class: 'note' }, r.note) : null,
    variantsSection(r, sel, draw),
    el('section', { class: 'stack' },
      el('div', { class: 'row between' },
        el('h2', { class: 'section-title' }, 'Zutaten'),
        sel.personal ? null : el('span', { class: 'stepper' },
          el('button', { type: 'button', class: 'round', 'aria-label': 'Eine Portion weniger', onclick: () => setN(n - 1) }, '−'),
          el('span', { class: 'count', id: 'portions' }, String(n)), el('span', { class: 'muted small' }, 'Portionen'),
          el('button', { type: 'button', class: 'round plus', 'aria-label': 'Eine Portion mehr', onclick: () => setN(n + 1) }, '+'))),
      sel.personal ? chipRow('people', 'Für wen', [['Beide', !personOf.get(r.id), () => { personOf.delete(r.id); draw(); }],
        ...state.members.map(m => [m.name, personOf.get(r.id) === m.id, () => { personOf.set(r.id, m.id); draw(); }])]) : null,
      a.list.length ? ingredientLists(a.list, sel.factor)
        : el('p', { class: 'muted' }, empty ? 'Wählt oben eine Variante.' : 'Noch keine Zutaten – unter „Bearbeiten“ ergänzen.'),
      sel.subs.map(subSection),
      a.missing.length ? el('p', { class: 'small miss-text' }, `Es fehlt: ${missingNames(a).join(', ')}`) : null),
    steps.length ? el('section', { class: 'stack' },
      el('h2', { class: 'section-title' }, 'Zubereitung'),
      el('ol', { class: 'steps' }, steps.map(s => el('li', {},
        STEP_KIND[s.kind] ? el('span', { class: 'step-kind ' + s.kind }, STEP_KIND[s.kind]) : null,
        ...stepText(s.text),
        s.tip ? el('span', { class: 'step-tip' }, 'Tipp: ' + s.tip) : null)))) : null,
    el('div', { class: 'actions' },
      empty ? null : el('a', { class: 'btn primary', id: 'startCooking', href: `#kochmodus/${r.id}` },
        steps.length || sel.variant?.note ? `Kochmodus starten${sel.variant ? ': ' + sel.variant.name : ''}` : 'Zutaten im Kochmodus'),
      el('a', { class: 'btn', id: 'editRecipe', href: '#bearbeiten/' + r.id }, 'Bearbeiten'))
  ];
}
