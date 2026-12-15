// Kleine DOM-Helfer, gemeinsam für alle Ansichten.

export const $ = (sel, root = document) => root.querySelector(sel);

// el('p', { class: 'muted' }, 'Text', el('b', {}, 'fett'))
export function el(tag, attrs = {}, ...children) {
  const node = document.createElement(tag);
  for (const [k, v] of Object.entries(attrs)) {
    if (v === false || v == null) continue;
    if (k.startsWith('on')) node.addEventListener(k.slice(2), v);
    else if (k === 'html') node.innerHTML = v;
    else node.setAttribute(k, v === true ? '' : v);
  }
  node.append(...children.flat().filter(c => c != null && c !== false));
  return node;
}

// Kurze Meldung unten; optional mit Knopf, z. B. { label: 'Rückgängig', run: () => … }
let toastTimer;
export function toast(text, action = null) {
  const t = $('#toast');
  t.replaceChildren(el('span', {}, text));
  if (action) {
    t.append(el('button', { type: 'button', class: 'toast-action', onclick: () => { t.hidden = true; action.run(); } }, action.label));
  }
  t.hidden = false;
  clearTimeout(toastTimer);
  toastTimer = setTimeout(() => { t.hidden = true; }, action ? 6000 : 2600);
}

// Genau eine der Einstiegsseiten bzw. die App zeigen
const SCREENS = ['boot', 'setup', 'login', 'noAccess', 'app'];
export function showScreen(id) {
  for (const s of SCREENS) $('#' + s).hidden = s !== id;
}

export const load = (key, fallback = null) => {
  try { return JSON.parse(localStorage.getItem(key)) ?? fallback; } catch { return fallback; }
};
export const save = (key, val) => localStorage.setItem(key, JSON.stringify(val));
