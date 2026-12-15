// Start: Service Worker, Netz-Hinweis, Anmeldung, dann die App.
import { $, showScreen, toast } from './ui.js';
import { sb, configured } from './sb.js';
import { resolveMember, login, logout } from './auth.js';
import { startNav } from './nav.js';
import { loadAll, subscribe, state } from './store.js';

function watchOnline() {
  const update = () => { $('#offline').hidden = navigator.onLine; };
  window.addEventListener('online', update);
  window.addEventListener('offline', update);
  update();
}

function registerWorker() {
  if ('serviceWorker' in navigator) navigator.serviceWorker.register('sw.js').catch(() => {});
}

function wireLogin() {
  $('#loginForm').addEventListener('submit', async e => {
    e.preventDefault();
    const status = $('#loginStatus');
    $('#loginBtn').disabled = true;
    status.className = 'hint';
    status.textContent = 'Melde an …';
    const err = await login($('#loginEmail').value, $('#loginPassword').value);
    $('#loginBtn').disabled = false;
    if (err) { status.className = 'hint error'; status.textContent = err; return; }
    status.textContent = '';
    await enter();
  });
  $('#noAccessLogout').addEventListener('click', async () => { await logout(); location.reload(); });
}

let started = false;
async function enter() {
  let res;
  try { res = await resolveMember(); } catch (e) {
    showScreen('login');
    $('#loginStatus').className = 'hint error';
    $('#loginStatus').textContent = navigator.onLine ? 'Verbindung zur Datenbank fehlgeschlagen.' : 'Kein Netz – Anmelden geht nur online.';
    return;
  }
  if (res.status === 'out') return showScreen('login');
  if (res.status === 'denied') {
    $('#noAccessText').textContent = `${res.email} gehört zu keinem Haushalt.`;
    return showScreen('noAccess');
  }
  showScreen('app');
  if (!started) {
    started = true;
    loadAll().catch(() => {});   // Fehler (z. B. kein Netz) zeigt die jeweilige Ansicht
    subscribe();
    window.addEventListener('online', () => { if (!state.loaded) loadAll().catch(() => {}); });
    startNav({ me: res.me });
  }
  if (res.offline && navigator.onLine) toast('Datenbank gerade nicht erreichbar.');
}

async function boot() {
  registerWorker();
  watchOnline();
  if (!configured) return showScreen('setup');
  wireLogin();
  sb.auth.onAuthStateChange(ev => { if (ev === 'SIGNED_OUT') showScreen('login'); });
  await enter();
}

boot();
