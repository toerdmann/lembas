// Basics-Chips (ok / fast alle / leer) und Packungsanzeige – gemeinsam für Vorrat, Kochmodus und „Gekocht ✓“.
import { state, itemById } from './store.js';
import { act } from './ledger.js';
import * as S from './stock.js';

export const BASIC_LABEL = { ok: 'da', fast_alle: 'fast alle', leer: 'leer' };

// Zählwort pro Artikel; gerechnet wird immer in ganzen/halben Einheiten
export const UNITS = { packung: ['Packung', 'Packungen'], stueck: ['Stück', 'Stück'], bund: ['Bund', 'Bund'], glas: ['Glas', 'Gläser'], dose: ['Dose', 'Dosen'] };
export const countWord = (item, n = 1) => (UNITS[item?.count_unit] || UNITS.packung)[n > 1 ? 1 : 0];

// 1,5 → „1½“, 0,5 → „½“
export const fmtPacks = n => { const w = Math.floor(n), h = n - w >= 0.5; return h ? (w ? `${w}½` : '½') : String(w); };

// Schnelles Doppeltippen soll „leer“ ergeben, auch wenn der erste Tipp noch gespeichert wird:
// Zielstatus merken und Tipps pro Artikel nacheinander buchen.
const basicTarget = new Map(), basicQueue = new Map();
export function tapBasic(item) {
  const next = S.nextBasic(basicTarget.get(item.id) ?? itemById(item.id)?.basic_status);
  basicTarget.set(item.id, next);
  const run = (basicQueue.get(item.id) || Promise.resolve()).then(() => {
    const cur = itemById(item.id);
    const msg = next === 'ok' ? `${cur.name} wieder da` : `${cur.name}: ${BASIC_LABEL[next]} → Einkaufsliste`;
    return act('basic_' + next, S.planBasic(cur, next, state.shopping), msg);
  }).finally(() => { if (basicQueue.get(item.id) === run) { basicQueue.delete(item.id); basicTarget.delete(item.id); } });
  basicQueue.set(item.id, run);
  return run;
}
