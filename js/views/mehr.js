// Mehr: Katalog, Konto, Verbindungsprüfung, Version. (Export und Fixtermine folgen in späteren Meilensteinen.)
import { el, toast } from '../ui.js';
import { checkConnection } from '../sb.js';
import { logout, changePassword } from '../auth.js';
import { VERSION } from '../version.js';
import { state } from '../store.js';

export function render(root, ctx) {
  root.append(catalogCard(), accountCard(ctx), connectionCard(), el('p', { class: 'muted', style: 'text-align:center;font-size:.85rem' }, 'Version ' + VERSION));
}

function catalogCard() {
  const n = state.items.filter(i => !i.archived).length;
  return el('section', { class: 'card' },
    el('h2', {}, 'Katalog'),
    el('p', { class: 'muted' }, state.loaded ? `${n} Artikel in ${state.categories.length} Kategorien – ansehen und bearbeiten.` : 'Alle Artikel nach Kategorie – ansehen und bearbeiten.'),
    el('a', { class: 'btn', href: '#katalog', id: 'catalogBtn' }, 'Katalog öffnen'));
}

function accountCard(ctx) {
  const pw = el('input', { type: 'password', autocomplete: 'new-password', placeholder: 'Neues Passwort (mind. 8 Zeichen)', minlength: '8' });
  const save = el('button', { class: 'btn', type: 'submit' }, 'Passwort ändern');
  const form = el('form', { class: 'stack', onsubmit: async e => {
    e.preventDefault();
    if (pw.value.length < 8) return toast('Mindestens 8 Zeichen.');
    save.disabled = true;
    const err = await changePassword(pw.value);
    save.disabled = false;
    if (err) return toast(err);
    pw.value = '';
    toast('Passwort geändert.');
  } }, pw, save);
  return el('section', { class: 'card' },
    el('h2', {}, 'Konto'),
    el('p', {}, `Angemeldet als ${ctx.me.name}`, el('br'), el('span', { class: 'muted' }, ctx.me.email)),
    form,
    el('button', { class: 'btn', type: 'button', onclick: async () => { await logout(); location.reload(); } }, 'Abmelden'));
}

function connectionCard() {
  const out = el('ul', { class: 'rows', id: 'checkResult' });
  const btn = el('button', { class: 'btn', type: 'button', id: 'checkBtn', onclick: async () => {
    btn.disabled = true;
    out.replaceChildren(el('li', {}, 'Prüfe …'));
    try {
      const { results, linked, members } = await checkConnection();
      const allOk = results.every(r => r.ok) && linked && members === 2;
      out.replaceChildren(
        el('li', {}, el('strong', {}, allOk ? 'Alles in Ordnung' : 'Da stimmt etwas nicht'), el('span', { class: allOk ? 'ok' : 'bad' }, allOk ? '✓' : '✗')),
        el('li', {}, 'Haushalt verknüpft', el('span', { class: linked ? 'ok' : 'bad' }, linked ? '✓' : '✗')),
        el('li', {}, 'Mitglieder', el('span', { class: members === 2 ? 'ok' : 'bad' }, members ?? '–')),
        ...results.map(r => el('li', {}, el('code', {}, r.table), el('span', { class: r.ok ? 'ok' : 'bad' }, r.ok ? `✓ ${r.count}` : r.msg))));
    } catch (e) {
      out.replaceChildren(el('li', {}, 'Keine Verbindung', el('span', { class: 'bad' }, e.message || '✗')));
    }
    btn.disabled = false;
  } }, 'Datenbank prüfen');
  return el('section', { class: 'card' },
    el('h2', {}, 'Verbindung'),
    el('p', { class: 'muted' }, 'Prüft Rechte und Zugriffsregeln aller Tabellen.'),
    btn, out);
}
