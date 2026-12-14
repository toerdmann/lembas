// Login mit Mail + Passwort (kein Magic Link: der würde Safari öffnen statt der Homescreen-App).
// Wer eingeloggt ist, wird über claim_member() mit dem Gästelisten-Eintrag verknüpft.
// Der letzte bekannte Eintrag liegt im Gerät, damit die App auch im Funkloch startet.
import { sb } from './sb.js';
import { load, save } from './ui.js';

const ME_KEY = 'lembas.me';

// → { status: 'out' } | { status: 'denied', email } | { status: 'in', me, offline }
export async function resolveMember() {
  const { data: { session } } = await sb.auth.getSession();
  if (!session) return { status: 'out' };
  const cached = load(ME_KEY);
  const { data, error } = await sb.rpc('claim_member');
  if (error) {
    if (cached && cached.user_id === session.user.id) return { status: 'in', me: cached, offline: true };
    throw error;
  }
  if (!data) return { status: 'denied', email: session.user.email };
  const me = { ...data, user_id: session.user.id, email: session.user.email };
  save(ME_KEY, me);
  return { status: 'in', me, offline: false };
}

export async function login(email, password) {
  const { error } = await sb.auth.signInWithPassword({ email: email.trim(), password });
  if (!error) return null;
  if (/invalid login credentials/i.test(error.message)) return 'Mail oder Passwort stimmt nicht.';
  if (!navigator.onLine || /fetch/i.test(error.message)) return 'Kein Netz – Anmelden geht nur online.';
  return error.message;
}

export async function logout() {
  localStorage.removeItem(ME_KEY);
  await sb.auth.signOut();
}

export async function changePassword(password) {
  const { error } = await sb.auth.updateUser({ password });
  return error ? error.message : null;
}
