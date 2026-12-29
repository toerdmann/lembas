// Gemeinsamer Datenstand im Speicher: Kategorien, Katalog, Chargen, offene Einkaufszeilen, Rezepte, Planeinträge.
// Wird nach dem Login geladen und per Supabase Realtime aktuell gehalten (Änderungen vom anderen Handy).
import { sb } from './sb.js';

export const state = { loaded: false, error: null, categories: [], items: [], stock: [], shopping: [], recipes: [], steps: [], ingredients: [], options: [], variants: [], choices: [], members: [], fixed: [], plan: [] };
const KEYS = { category: 'categories', item: 'items', stock: 'stock', shopping_item: 'shopping',
  recipe: 'recipes', recipe_step: 'steps', recipe_ingredient: 'ingredients', ingredient_option: 'options', recipe_variant: 'variants', variant_choice: 'choices', fixed_slot: 'fixed', plan_entry: 'plan' };
const SORT = {
  item: (a, b) => a.name.localeCompare(b.name, 'de'),
  recipe: (a, b) => a.name.localeCompare(b.name, 'de'),
  category: (a, b) => a.sort - b.sort,
  recipe_step: (a, b) => a.pos - b.pos,
  recipe_ingredient: (a, b) => a.pos - b.pos,
  ingredient_option: (a, b) => a.pos - b.pos,
  recipe_variant: (a, b) => a.pos - b.pos
};

const listeners = new Set();
export const onChange = fn => { listeners.add(fn); return () => listeners.delete(fn); };
let queued = false;   // mehrere Änderungen hintereinander → nur einmal neu zeichnen
const emit = () => {
  if (queued) return;
  queued = true;
  queueMicrotask(() => { queued = false; listeners.forEach(f => f()); });
};

const fail = err => { state.error = err; emit(); throw err; };

export async function loadAll() {
  // Ohne Netz gar nicht erst fragen (supabase-js würde mehrfach wiederholen); sonst max. 10 s warten
  if (!navigator.onLine) fail(new Error('Kein Netz'));
  const timeout = new Promise(resolve => setTimeout(() => resolve([{ error: new Error('Zeitüberschreitung') }]), 10000));
  const res = await Promise.race([Promise.all([
    sb.from('category').select('*').order('sort'),
    sb.from('item').select('*').order('name'),
    sb.from('stock').select('*'),
    sb.from('shopping_item').select('*').is('confirmed_at', null),
    sb.from('recipe').select('*').order('name'),
    sb.from('recipe_step').select('*').order('pos'),
    sb.from('recipe_ingredient').select('*').order('pos'),
    sb.from('ingredient_option').select('*').order('pos'),
    sb.from('recipe_variant').select('*').order('pos'),
    sb.from('variant_choice').select('*'),
    sb.from('fixed_slot').select('*'),
    sb.from('member').select('id, name, role').order('role'),
    sb.from('plan_entry').select('*').order('date')
  ]), timeout]);
  const err = res.find(r => r.error)?.error;
  if (err) fail(err);
  [state.categories, state.items, state.stock, state.shopping, state.recipes, state.steps, state.ingredients, state.options, state.variants, state.choices, state.fixed, state.members, state.plan] = res.map(r => r.data);
  state.loaded = true;
  state.error = null;
  emit();
}

// Eine Zeile lokal übernehmen (nach eigenem Schreiben oder von Realtime). row = null + id → löschen.
export function applyRow(table, row, deletedId = null) {
  const key = KEYS[table];
  if (!key) return;
  const list = state[key];
  const id = row?.id ?? deletedId;
  const i = list.findIndex(r => r.id === id);
  if (!row || (table === 'shopping_item' && row.confirmed_at)) { if (i >= 0) list.splice(i, 1); }
  else if (i >= 0) list[i] = row;
  else list.push(row);
  if (SORT[table]) list.sort(SORT[table]);
  emit();
}

let channel = null;
export function subscribe() {
  if (channel) return;
  channel = sb.channel('lembas-db');
  for (const table of Object.keys(KEYS)) {
    channel.on('postgres_changes', { event: '*', schema: 'public', table }, p => {
      if (p.eventType === 'DELETE') applyRow(table, null, p.old?.id);
      else applyRow(table, p.new);
    });
  }
  // Nach Funkloch oder Standby: einmal komplett neu laden, damit nichts verpasst wird
  channel.subscribe(status => { if (status === 'SUBSCRIBED' && state.loaded) loadAll().catch(() => {}); });
  document.addEventListener('visibilitychange', () => { if (!document.hidden && navigator.onLine) loadAll().catch(() => {}); });
}

export const itemById = id => state.items.find(i => i.id === id);
export const categoryById = id => state.categories.find(c => c.id === id);
export const recipeById = id => state.recipes.find(r => r.id === id);
