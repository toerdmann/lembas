// Gericht im Detail: Portionswähler (skaliert die Mengen), Zutaten mit „da / knapp / fehlt“, Schritte, Kochmodus, Bearbeiten.
import { el } from '../ui.js';
import { state, onChange, recipeById } from '../store.js';
import { act } from '../ledger.js';
import { availability, stepsOf, eaten, eatenLabel, scale, fmtAmount, timeParts } from '../recipes.js';

// Gewählte Portionen pro Gericht (für Detail und Kochmodus, solange die App offen ist)
export const portions = new Map();
export const portionsOf = r => portions.get(r.id) || r.servings || 2;

const STATUS = { da: 'da', knapp: 'fast alle', fehlt: 'fehlt' };

export function render(root, { params, setTitle }) {
  const id = params[0];
  const draw = () => {
    const r = recipeById(id);
    if (!state.loaded) { root.replaceChildren(el('p', { class: 'muted' }, 'Lädt …')); return; }
    if (!r) { root.replaceChildren(el('a', { href: '#kochen', class: 'back' }, '‹ Gerichte'), el('p', { class: 'muted' }, 'Dieses Gericht gibt es nicht (mehr).')); return; }
    setTitle(r.name);
    root.replaceChildren(...view(r).filter(Boolean));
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

// Zutatenzeile (Detail und Kochmodus)
export function ingredientLine(s, servings, base) {
  const { ing, item, category, status, via } = s;
  const amount = [fmtAmount(scale(ing.amount, servings, base)), ing.unit].filter(Boolean).join(' ');
  const name = item ? item.name : `irgendein ${category?.name || '?'}`;
  return el('li', { class: `ing ${status}` },
    el('span', { class: 'emoji', 'aria-hidden': 'true' }, item?.emoji || category?.emoji || '·'),
    el('span', { class: 'ing-text' },
      el('span', { class: 'ing-name' }, name, ing.optional ? el('span', { class: 'muted small' }, ' · optional') : null),
      ing.note || via ? el('span', { class: 'muted small' }, [ing.note, via ? `da: ${via.name}` : null].filter(Boolean).join(' · ')) : null),
    el('span', { class: 'ing-amount' }, amount),
    el('span', { class: `dot ${status}`, title: STATUS[status], 'aria-label': STATUS[status] }));
}

function view(r) {
  const a = availability(r, state);
  const steps = stepsOf(r, state.steps);
  const n = portionsOf(r);
  const setN = v => { portions.set(r.id, Math.max(1, v)); redrawPortions(); };
  const countEl = el('span', { class: 'count', id: 'portions' }, String(n));
  const ingList = el('ul', { class: 'card rows ings', id: 'ingredients' });
  const redrawPortions = () => {
    countEl.textContent = String(portionsOf(r));
    ingList.replaceChildren(...a.list.map(s => ingredientLine(s, portionsOf(r), r.servings)));
  };
  redrawPortions();
  const meta = [r.minutes ? `⏱ ${r.minutes} Min` : null, r.cuisine, eatenLabel(eaten(r, state.plan))].filter(Boolean).join(' · ');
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
    el('section', { class: 'stack' },
      el('div', { class: 'row between' },
        el('h2', { class: 'section-title' }, 'Zutaten'),
        el('span', { class: 'stepper' },
          el('button', { type: 'button', class: 'round', 'aria-label': 'Eine Portion weniger', onclick: () => setN(portionsOf(r) - 1) }, '−'),
          countEl, el('span', { class: 'muted small' }, 'Portionen'),
          el('button', { type: 'button', class: 'round plus', 'aria-label': 'Eine Portion mehr', onclick: () => setN(portionsOf(r) + 1) }, '+'))),
      a.list.length ? ingList : el('p', { class: 'muted' }, 'Noch keine Zutaten – unter „Bearbeiten“ ergänzen.'),
      a.missing.length ? el('p', { class: 'small miss-text' }, `Es fehlt: ${a.missing.map(m => m.item?.name || 'ein ' + m.category?.name).join(', ')}`) : null),
    steps.length ? el('section', { class: 'stack' },
      el('h2', { class: 'section-title' }, 'Zubereitung'),
      el('ol', { class: 'steps' }, steps.map(s => el('li', {}, ...stepText(s.text))))) : null,
    el('div', { class: 'actions' },
      el('a', { class: 'btn primary', id: 'startCooking', href: `#kochmodus/${r.id}` }, steps.length ? 'Kochmodus starten' : 'Zutaten im Kochmodus'),
      el('a', { class: 'btn', id: 'editRecipe', href: '#bearbeiten/' + r.id }, 'Bearbeiten'))
  ];
}
