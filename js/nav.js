// Bottom-Navigation: Vorrat · Plan · Kochen · Einkaufen · Mehr. Der aktive Bereich steht im Hash (#plan).
import { $, el } from './ui.js';
import * as vorrat from './views/vorrat.js';
import * as plan from './views/plan.js';
import * as kochen from './views/kochen.js';
import * as einkaufen from './views/einkaufen.js';
import * as mehr from './views/mehr.js';
import * as katalog from './views/katalog.js';
import * as rezept from './views/rezept.js';
import * as rezepteditor from './views/rezepteditor.js';
import * as kochmodus from './views/kochmodus.js';

const svg = d => `<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.7" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">${d}</svg>`;

export const TABS = [
  { id: 'vorrat', label: 'Vorrat', view: vorrat, icon: svg('<rect x="5" y="2.5" width="14" height="19" rx="2.5"/><path d="M5 9.5h14M8.5 5.5v1.5M8.5 12.5v3"/>') },
  { id: 'plan', label: 'Plan', view: plan, icon: svg('<rect x="3.5" y="4.5" width="17" height="16" rx="2.5"/><path d="M3.5 9.5h17M8 2.5v4M16 2.5v4"/>') },
  { id: 'kochen', label: 'Kochen', view: kochen, icon: svg('<path d="M4 11h16v3a6 6 0 0 1-6 6h-4a6 6 0 0 1-6-6z"/><path d="M2 11h2M20 11h2M9 7.5c0-1.5 1-1.5 1-3M14 7.5c0-1.5 1-1.5 1-3"/>') },
  { id: 'einkaufen', label: 'Einkaufen', view: einkaufen, icon: svg('<path d="M3 4h2.5l2.2 11h10.6l2.2-8H6.6"/><circle cx="9.5" cy="19" r="1.4"/><circle cx="17" cy="19" r="1.4"/>') },
  { id: 'mehr', label: 'Mehr', view: mehr, icon: svg('<circle cx="5.5" cy="12" r="1.3"/><circle cx="12" cy="12" r="1.3"/><circle cx="18.5" cy="12" r="1.3"/>') }
];

// Unterseiten ohne eigenen Tab: der Eltern-Tab bleibt markiert. Adresse: #id/param1/param2 (z. B. #rezept/<uuid>).
// full: Vollbild ohne Titel und Tab-Leiste (Kochmodus).
const SUBPAGES = [
  { id: 'katalog', label: 'Katalog', parent: 'mehr', view: katalog },
  { id: 'rezept', label: 'Gericht', parent: 'kochen', view: rezept },
  { id: 'bearbeiten', label: 'Gericht bearbeiten', parent: 'kochen', view: rezepteditor },
  { id: 'kochmodus', label: 'Kochmodus', parent: 'kochen', view: kochmodus, full: true }
];

let ctx = null;
let cleanup = null;   // render() einer Ansicht darf eine Aufräum-Funktion zurückgeben (z. B. Listener abmelden)

export function startNav(context) {
  ctx = context;
  const bar = $('#tabbar');
  bar.replaceChildren(...TABS.map(t => el('button', { type: 'button', 'data-tab': t.id, html: t.icon + `<span>${t.label}</span>`,
    onclick: () => { location.hash = t.id; } })));
  window.addEventListener('hashchange', render);
  render();
}

function render() {
  const [route, ...params] = location.hash.slice(1).split('/').map(decodeURIComponent);
  const sub = SUBPAGES.find(p => p.id === route);
  const tab = TABS.find(t => t.id === (sub ? sub.parent : route)) || TABS[0];
  const page = sub || tab;
  for (const b of $('#tabbar').children) {
    if (b.dataset.tab === tab.id) b.setAttribute('aria-current', 'page'); else b.removeAttribute('aria-current');
  }
  $('#viewTitle').textContent = page.label;
  document.body.classList.toggle('fullscreen', !!page.full);
  const main = $('#view');
  if (cleanup) cleanup();
  main.replaceChildren();
  const setTitle = t => { $('#viewTitle').textContent = t; };
  cleanup = page.view.render(main, { ...ctx, params, setTitle }) || null;
  window.scrollTo(0, 0);
}
