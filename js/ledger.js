// Buchen mit Protokoll: schreibt die ops aus stock.js, legt sie im event_log ab (eine batch_id pro Aktion)
// und kann jede Aktion vollständig zurücknehmen.
import { sb } from './sb.js';
import { applyRow } from './store.js';
import { toast } from './ui.js';

const META = ['household_id', 'created_at', 'updated_at'];
const strip = row => Object.fromEntries(Object.entries(row).filter(([k]) => !META.includes(k)));
const changed = (before, after) => Object.fromEntries(Object.entries(strip(after)).filter(([k, v]) => k !== 'id' && JSON.stringify(v) !== JSON.stringify(before[k])));

export class OfflineError extends Error {}

async function write({ table, before, after }) {
  let res;
  if (!before) res = await sb.from(table).insert(strip(after)).select().single();
  else if (!after) res = await sb.from(table).delete().eq('id', before.id);
  else {
    const c = changed(before, after);
    if (!Object.keys(c).length) return;
    res = await sb.from(table).update(c).eq('id', before.id).select().single();
  }
  if (res.error) throw res.error;
  applyRow(table, after ? res.data ?? after : null, before?.id);
}

const done = new Map();   // batch_id → ops (für Rückgängig in dieser Sitzung)

export async function book(kind, ops) {
  if (!ops.length) return null;
  if (!navigator.onLine) throw new OfflineError('Kein Netz');
  const batch = crypto.randomUUID();
  for (const op of ops) await write(op);
  done.set(batch, ops);
  const { error } = await sb.from('event_log').insert({ batch_id: batch, kind, payload: { ops } });
  if (error) console.warn('Protokoll nicht gespeichert', error.message);
  return batch;
}

export async function undo(batch) {
  const ops = done.get(batch);
  if (!ops) return;
  if (!navigator.onLine) throw new OfflineError('Kein Netz');
  for (const op of [...ops].reverse()) await write({ table: op.table, before: op.after, after: op.before });
  done.delete(batch);
  await sb.from('event_log').update({ undone_at: new Date().toISOString() }).eq('batch_id', batch);
}

// Für die Ansichten: buchen, Meldung mit „Rückgängig“ zeigen, Fehler verständlich melden
export async function act(kind, ops, message) {
  try {
    const batch = await book(kind, ops);
    if (batch && message) toast(message, { label: 'Rückgängig', run: () => undoWithToast(batch) });
    return batch;
  } catch (e) {
    toast(e instanceof OfflineError ? 'Kein Netz – das geht nur online.' : 'Hat nicht geklappt: ' + (e.message || e));
    return null;
  }
}

async function undoWithToast(batch) {
  try { await undo(batch); toast('Rückgängig gemacht.'); }
  catch (e) { toast(e instanceof OfflineError ? 'Kein Netz – Rückgängig geht nur online.' : 'Rückgängig hat nicht geklappt: ' + (e.message || e)); }
}
