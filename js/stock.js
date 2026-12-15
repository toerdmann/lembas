// Vorrats-Logik ohne Datenbank: berechnet aus dem aktuellen Stand die Änderungen („ops“),
// die ledger.js dann schreibt und protokolliert. op = { table, before: Zeile|null, after: Zeile|null }.
import { addDays, daysUntil, today } from './dates.js';

const uuid = () => crypto.randomUUID();
const upd = (table, row, changes) => ({ table, before: row, after: { ...row, ...changes } });
const ins = (table, row) => ({ table, before: null, after: { id: uuid(), ...row } });
const del = (table, row) => ({ table, before: row, after: null });

export const batchesOf = (item, stock) => stock.filter(s => s.item_id === item.id);
export const countOf = (item, stock) => batchesOf(item, stock).reduce((n, s) => n + Number(s.packs), 0);

// Reihenfolge zum Verbrauchen: zuerst, was am frühesten abläuft; Eingefrorenes zuletzt
export const byUseOrder = (a, b) =>
  (a.frozen - b.frozen) || ((a.expires_on || '9999') < (b.expires_on || '9999') ? -1 : (a.expires_on || '9999') > (b.expires_on || '9999') ? 1 : 0);

export function soonest(item, stock) {
  return batchesOf(item, stock).filter(s => !s.frozen && s.expires_on).sort(byUseOrder)[0]?.expires_on ?? null;
}

export const defaultExpiry = (item, day = today()) =>
  item.tracking === 'frisch' && item.shelf_life_days ? addDays(day, item.shelf_life_days) : null;

// +1 Packung. Gleiches Ablaufdatum → bestehende Charge erhöhen, sonst neue Charge.
// Rückgabe: { ops, batchId, merged }
export function planAdd(item, stock, { expires = defaultExpiry(item), packs = 1 } = {}) {
  const same = batchesOf(item, stock).find(s => !s.frozen && (s.expires_on || null) === (expires || null));
  if (same) return { ops: [upd('stock', same, { packs: Number(same.packs) + packs })], batchId: same.id, merged: true };
  const op = ins('stock', { item_id: item.id, packs, expires_on: expires, frozen: false, days_left_at_freeze: null });
  return { ops: [op], batchId: op.after.id, merged: false };
}

// −1 Packung (bzw. der Rest, wenn nur eine halbe da ist) von der Charge, die zuerst weg muss
export function planRemove(item, stock, packs = 1) {
  const b = batchesOf(item, stock).sort(byUseOrder)[0];
  if (!b) return [];
  const left = Number(b.packs) - Math.min(packs, Number(b.packs));
  return [left > 0 ? upd('stock', b, { packs: left }) : del('stock', b)];
}

export function planBatchPacks(batch, packs) {
  return [packs > 0 ? upd('stock', batch, { packs }) : del('stock', batch)];
}

// Ablaufdatum ändern. Wurde das +1 in eine bestehende Charge einsortiert (merged), wird die eine Packung abgespalten.
export function planExpiry(batch, expires, { split = false } = {}) {
  if (split && Number(batch.packs) > 1) {
    return [upd('stock', batch, { packs: Number(batch.packs) - 1 }),
      ins('stock', { item_id: batch.item_id, packs: 1, expires_on: expires, frozen: false, days_left_at_freeze: null })];
  }
  return [upd('stock', batch, { expires_on: expires })];
}

// Einfrieren pausiert die Haltbarkeit: Resttage merken. Auftauen: heute + Resttage.
export function planFreeze(batch) {
  const left = batch.expires_on ? Math.max(0, daysUntil(batch.expires_on)) : null;
  return [upd('stock', batch, { frozen: true, days_left_at_freeze: left, expires_on: null })];
}
export function planThaw(batch) {
  const expires = batch.days_left_at_freeze != null ? addDays(today(), batch.days_left_at_freeze) : null;
  return [upd('stock', batch, { frozen: false, days_left_at_freeze: null, expires_on: expires })];
}

// Basics: ok / fast_alle / leer. fast_alle und leer setzen den Artikel auf die Einkaufsliste, ok nimmt ihn wieder runter.
export const nextBasic = s => ({ ok: 'fast_alle', fast_alle: 'leer', leer: 'ok' })[s || 'ok'];

export function planBasic(item, status, shopping) {
  const ops = [upd('item', item, { basic_status: status })];
  const open = shopping.filter(s => s.item_id === item.id && !s.checked_at && !s.confirmed_at);
  if (status === 'ok') {
    for (const s of open.filter(s => s.source === 'fast_alle' || s.source === 'leer')) ops.push(del('shopping_item', s));
  } else if (open.length) {
    const s = open[0];
    if (s.source !== status && (s.source === 'fast_alle' || s.source === 'leer')) ops.push(upd('shopping_item', s, { source: status }));
  } else {
    ops.push(ins('shopping_item', { item_id: item.id, text: null, packs: 1, source: status }));
  }
  return ops;
}

// Artikel ohne Vorrat (nicht_tracken) oder auf Wunsch: auf die Einkaufsliste (z. B. „fast alle“ aus dem Kochmodus)
export function planShopping(item, shopping, source = 'manuell') {
  if (shopping.some(s => s.item_id === item.id && !s.checked_at && !s.confirmed_at)) return [];
  return [ins('shopping_item', { item_id: item.id, text: null, packs: 1, source })];
}

export function planNewItem(fields) {
  const row = { aliases: [], archived: false, pack_size: null, pack_unit: null, ...fields };
  row.basic_status = row.tracking === 'basic' ? 'ok' : null;
  if (row.tracking !== 'frisch') row.shelf_life_days = row.shelf_life_days || null;
  return ins('item', row);
}

export function planItemEdit(item, changes) {
  const c = { ...changes };
  if ('tracking' in c) c.basic_status = c.tracking === 'basic' ? (item.basic_status || 'ok') : null;
  return [upd('item', item, c)];
}
