// Kochmodus (#kochmodus/<id>): Vollbild, ein Schritt pro Screen, darunter nur die Zutaten dieses Schritts.
// Zeiten im Text sind antippbar → Timer. In jedem Schritt: Basics/Vorrat als „fast alle“ markieren.
// Screen 0 = alle Zutaten („Alles bereit?“), dann Schritte der Unterrezepte, eigene Schritte, am Ende „Guten Appetit“.
// Zeigt die im Detail gewählte Variante und Personen.
import { el, toast } from '../ui.js';
import { state, onChange, recipeById, itemById } from '../store.js';
import { act } from '../ledger.js';
import { missingNames, stepsOf } from '../recipes.js';
import { planShopping } from '../stock.js';
import { BASIC_LABEL, tapBasic } from '../basics.js';
import { selection, ingredientLists, stepText, STEP_KIND } from './rezept.js';

const position = new Map();   // Gericht + Auswahl → aktueller Screen (bleibt beim Hin- und Herwechseln erhalten)

/* ---------- Timer (laufen weiter, auch wenn man den Schritt wechselt) ---------- */
const timers = [];
let tick = null, audio = null;
const mmss = s => `${Math.floor(s / 60)}:${String(s % 60).padStart(2, '0')}`;
function beep() {
  try {
    const t = audio.currentTime;
    for (let i = 0; i < 3; i++) {
      const o = audio.createOscillator(), g = audio.createGain();
      o.frequency.value = 880; o.connect(g); g.connect(audio.destination);
      g.gain.setValueAtTime(0.25, t + i * 0.4); g.gain.exponentialRampToValueAtTime(0.001, t + i * 0.4 + 0.3);
      o.start(t + i * 0.4); o.stop(t + i * 0.4 + 0.32);
    }
  } catch { /* ohne Ton */ }
}
function startTimer(minutes, label) {
  // Ton muss durch einen Tipp „freigeschaltet“ werden (iOS) – der Tipp auf die Zeit ist dieser Tipp
  try { audio = audio || new AudioContext(); audio.resume(); } catch { audio = null; }
  timers.push({ id: crypto.randomUUID(), label, end: Date.now() + minutes * 60000, done: false });
  if (!tick) tick = setInterval(runTimers, 1000);
  runTimers();
}
function runTimers() {
  for (const t of timers) if (!t.done && Date.now() >= t.end) {
    t.done = true;
    toast(`⏰ ${t.label} sind um!`);
    if (audio) beep();
    navigator.vibrate?.([300, 150, 300]);
  }
  if (!timers.some(t => !t.done) && tick) { clearInterval(tick); tick = null; }
  drawTimers();
}
let timerBox = null;
function drawTimers() {
  if (!timerBox?.isConnected) return;
  timerBox.replaceChildren(...timers.map(t => el('div', { class: 'timer' + (t.done ? ' done' : '') },
    el('span', {}, '⏱ ', t.label),
    el('strong', { class: 'timer-left' }, t.done ? 'fertig' : mmss(Math.max(0, Math.ceil((t.end - Date.now()) / 1000)))),
    el('button', { type: 'button', class: 'round small', 'aria-label': `Timer ${t.label} beenden`,
      onclick: () => { timers.splice(timers.indexOf(t), 1); runTimers(); } }, '×'))));
  timerBox.hidden = !timers.length;
}

/* ---------- Display anlassen ---------- */
let wake = null;
const keepAwake = async () => { try { if (!document.hidden) wake = await navigator.wakeLock?.request('screen'); } catch { wake = null; } };

export function render(root, { params }) {
  const id = params[0];
  timerBox = el('div', { class: 'timers', id: 'timers', hidden: true });
  const screen = el('div', { class: 'cook-screen', id: 'cookScreen' });
  const nav = el('div', { class: 'cook-nav' });
  root.append(timerBox, screen, nav);
  const draw = () => {
    const r = recipeById(id);
    if (!state.loaded || !r) { screen.replaceChildren(el('p', { class: 'muted' }, state.loaded ? 'Dieses Gericht gibt es nicht (mehr).' : 'Lädt …')); nav.replaceChildren(closeBtn(id)); return; }
    drawScreen(r, screen, nav, draw);
    drawTimers();
  };
  // Wischen nach links/rechts blättert
  let x0 = null;
  screen.addEventListener('touchstart', e => { x0 = e.touches[0].clientX; }, { passive: true });
  screen.addEventListener('touchend', e => {
    if (x0 == null) return;
    const dx = e.changedTouches[0].clientX - x0;
    x0 = null;
    if (Math.abs(dx) > 60) go(id, dx < 0 ? 1 : -1, draw);
  });
  const onKey = e => { if (e.key === 'ArrowRight') go(id, 1, draw); if (e.key === 'ArrowLeft') go(id, -1, draw); };
  const onVisible = () => { if (!document.hidden) keepAwake(); };
  document.addEventListener('keydown', onKey);
  document.addEventListener('visibilitychange', onVisible);
  keepAwake();
  draw();
  const off = onChange(draw);
  return () => { off(); document.removeEventListener('keydown', onKey); document.removeEventListener('visibilitychange', onVisible); wake?.release?.(); wake = null; };
}

const closeBtn = id => el('a', { class: 'btn', href: '#rezept/' + id, id: 'closeCooking' }, '× Schließen');
// Was man in der Zeit tun kann bzw. worauf man achten muss
const KIND_HINT = { dranbleiben: 'Nicht weggehen, hier kommt es auf den Moment an.', nebenbei: 'Zeit für Beilagen, Aufräumen oder eine Pause. Ab und zu nachsehen.' };

// Alle Schritt-Screens: erst Unterrezepte (wer damit fertig ist, wischt weiter), dann das Gericht.
// Varianten haben keine eigenen Schritte: Fehlen sie auch am Gericht, wird die Notiz der Variante zum Screen.
function stepScreens(r, sel) {
  const of = (recipe, list, factor, title) => {
    const steps = stepsOf(recipe, state.steps);
    return steps.map((step, i) => ({ title: `${title}Schritt ${i + 1} von ${steps.length}`, step, factor, list: list.filter(s => s.ing.step_id === step.id) }));
  };
  const own = of(r, sel.a.list, sel.factor, '');
  if (!own.length && sel.variant?.note) own.push({ title: `Anleitung ${sel.variant.name}`, step: { text: sel.variant.note, long: true }, factor: sel.factor, list: sel.a.list });
  return [...sel.subs.flatMap(s => of(s.recipe, s.list, s.factor, s.recipe.name + ' · ')), ...own];
}
const placeOf = (r, sel) => [r.id, sel.variant?.id, sel.people].join();
function go(id, dir, draw) {
  const r = recipeById(id);
  if (!r) return;
  const sel = selection(r), key = placeOf(r, sel), cur = position.get(key) || 0;
  const n = Math.min(Math.max(0, cur + dir), stepScreens(r, sel).length + 1);
  if (n === cur) return;
  position.set(key, n);
  draw();
  window.scrollTo(0, 0);
}

// Zubereitungshinweise der Optionen, die da sind („Brokkoli: 4 Min dämpfen“)
const hints = list => [...new Map(list.flatMap(s => s.options).filter(o => o.opt.hint && o.status !== 'fehlt').map(o => [o.name, o.opt.hint]))];

function drawScreen(r, screen, nav, draw) {
  const sel = selection(r), { a } = sel;
  const steps = stepScreens(r, sel);
  const last = steps.length + 1;
  const pos = Math.min(position.get(placeOf(r, sel)) || 0, last);
  const all = [...a.list, ...sel.subs.flatMap(s => s.list)];
  let body;
  if (pos === 0) {
    body = [
      el('p', { class: 'muted small' }, [r.name, sel.variant?.name, sel.label].filter(Boolean).join(' · ')),
      el('h2', { class: 'cook-title' }, 'Alles bereit?'),
      ...(a.list.length ? ingredientLists(a.list, sel.factor, true) : [el('p', { class: 'muted' }, 'Keine Zutaten hinterlegt.')]),
      ...sel.subs.flatMap(s => [el('h3', { class: 'person-title' }, `Für ${s.recipe.name}`), ...ingredientLists(s.list, s.factor, true, 'sub-' + s.recipe.id)]),
      a.missing.length ? el('p', { class: 'small miss-text' }, `Es fehlt: ${missingNames(a).join(', ')}`) : null
    ];
  } else if (pos < last) {
    const { title, step, list, factor } = steps[pos - 1];
    body = [
      el('p', { class: 'muted small' }, title),
      KIND_HINT[step.kind] ? el('p', { class: 'kind-note ' + step.kind, id: 'stepKind' }, el('strong', {}, STEP_KIND[step.kind] + '. '), KIND_HINT[step.kind]) : null,
      el('p', { class: 'cook-step' + (step.long ? ' long' : ''), id: 'stepText' }, ...stepText(step.text, startTimer)),
      step.tip ? el('p', { class: 'step-tip', id: 'stepTip' }, 'Tipp: ' + step.tip) : null,
      ...hints(list).map(([name, hint]) => el('p', { class: 'cook-hint' }, el('strong', {}, name + ': '), ...stepText(hint, startTimer))),
      list.length ? el('div', { class: 'stack', id: 'stepIngredients' }, ...ingredientLists(list, factor, true, 'stepList')) : null,
      lowChips(list)
    ];
  } else {
    body = [
      el('h2', { class: 'cook-title' }, 'Guten Appetit! 🍽️'),
      el('p', { class: 'muted' }, 'Ist etwas knapp geworden? 1× tippen = fast alle, 2× = leer. Kein Tipp = alles gut.'),
      lowChips(all)
    ];
  }
  screen.replaceChildren(...body.filter(Boolean));
  const dots = el('span', { class: 'muted small', id: 'cookPos' }, `${pos + 1} / ${last + 1}`);
  nav.replaceChildren(
    el('button', { type: 'button', class: 'round big', id: 'prevStep', 'aria-label': 'Zurück', disabled: pos === 0, onclick: () => go(r.id, -1, draw) }, '‹'),
    pos === last ? closeBtn(r.id) : dots,
    el('button', { type: 'button', class: 'round big plus', id: 'nextStep', 'aria-label': 'Weiter', disabled: pos === last, onclick: () => go(r.id, 1, draw) }, '›'));
}

// Chips: Basics wie im Vorrat (fast alle / leer), Vorrat & Frisches → „fast alle“ auf die Einkaufsliste
function lowChips(list) {
  const seen = new Set();
  const items = list.flatMap(s => s.items).filter(i => !seen.has(i.id) && seen.add(i.id) && i.tracking !== 'nicht_tracken');
  if (!items.length) return null;
  return el('div', { class: 'basics low-chips', id: 'lowChips' }, items.map(i => {
    const cur = itemById(i.id);
    if (cur.tracking === 'basic') {
      const s = cur.basic_status || 'ok';
      return el('button', { type: 'button', class: `basic-pill ${s}`, 'data-item': cur.id, 'aria-label': `${cur.name}: ${BASIC_LABEL[s]}`, onclick: () => tapBasic(cur) },
        el('span', { 'aria-hidden': 'true' }, cur.emoji || '·'), ` ${cur.name}`, s !== 'ok' ? el('span', { class: 'pill-state' }, BASIC_LABEL[s]) : null);
    }
    const listed = state.shopping.some(x => x.item_id === cur.id);
    return el('button', { type: 'button', class: 'basic-pill' + (listed ? ' fast_alle' : ''), 'data-item': cur.id, disabled: listed,
      'aria-label': listed ? `${cur.name} steht auf der Einkaufsliste` : `${cur.name}: fast alle`,
      onclick: () => act('fast_alle', planShopping(cur, state.shopping, 'fast_alle'), `${cur.name} → Einkaufsliste`) },
      el('span', { 'aria-hidden': 'true' }, cur.emoji || '·'), ` ${cur.name}`, listed ? el('span', { class: 'pill-state' }, 'auf der Liste') : null);
  }));
}
