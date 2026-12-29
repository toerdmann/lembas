// LEMBAS – Speichern von Gerichten gegen echtes Postgres: planRecipeSave → ops wie in ledger.js ausführen → zurücknehmen.
// Prüft vor allem die Reihenfolge (Verweise zwischen Zeilen, Optionen, Varianten, Vorauswahl, Historie).
import { supabaseLike, SQL, makeCheck } from './pg.mjs';
import { planNewRecipe, planRecipeSave } from '../js/recipes.js';
import { planNewItem } from '../js/stock.js';

const t = makeCheck(), { ok } = t;
const db = await supabaseLike();
await db.exec(SQL.schema);
const H = '00000000-0000-0000-0000-000000000001', id = () => crypto.randomUUID();
const TABLES = { recipe: 'recipes', recipe_step: 'steps', recipe_ingredient: 'ingredients', ingredient_option: 'options', recipe_variant: 'variants', variant_choice: 'choices', plan_entry: 'plan', item: 'items' };
const all = async table => (await db.query(`select to_jsonb(t) - '{household_id,created_at,updated_at}'::text[] as r from ${table} t order by id`)).rows.map(x => x.r);
const load = async () => { const s = {}; for (const [table, key] of Object.entries(TABLES)) s[key] = await all(table); return s; };
async function write({ table, before, after }) {
  if (!after) return db.query(`delete from ${table} where id = $1`, [before.id]);
  const row = before ? Object.fromEntries(Object.entries(after).filter(([k, v]) => k !== 'id' && JSON.stringify(v) !== JSON.stringify(before[k]))) : { ...after, household_id: H };
  const keys = Object.keys(row);
  if (!keys.length) return;
  const cols = keys.join(), src = `select ${cols} from jsonb_populate_record(null::${table}, $1::jsonb)`;
  return before ? db.query(`update ${table} set (${cols}) = row(${keys.map(k => 'r.' + k).join()}) from jsonb_populate_record(null::${table}, $1::jsonb) r where ${table}.id = $2`, [JSON.stringify(row), before.id])
    : db.query(`insert into ${table} (${cols}) ${src}`, [JSON.stringify(row)]);
}
const run = async ops => { for (const o of ops) await write(o); };
const undo = async ops => { for (const o of [...ops].reverse()) await write({ table: o.table, before: o.after, after: o.before }); };
const draftOf = (r, s) => ({ fields: { name: r.name }, steps: s.steps.sort((a, b) => a.pos - b.pos).map(x => ({ ...x })),
  variants: s.variants.sort((a, b) => a.pos - b.pos).map(v => ({ ...v, choices: s.choices.filter(c => c.variant_id === v.id).map(c => c.option_id) })),
  ingredients: s.ingredients.sort((a, b) => a.pos - b.pos).map(i => ({ ...i, options: s.options.filter(o => o.ingredient_id === i.id).sort((a, b) => a.pos - b.pos).map(o => ({ ...o })) })) });

const [m1, m2] = (await db.query('select id from member order by role')).rows.map(r => r.id);
const items = ['Mozzarella', 'Gouda', 'Mais'].map(name => planNewItem({ name, tracking: 'frisch', location: 'kuehlschrank', shelf_life_days: 7, emoji: null, category_id: null }));
const [moz, gouda, mais] = items.map(o => o.after.id);
const made = planNewRecipe({ name: 'Pizza' }), r = made[0].after;
const s1 = id(), s2 = id(), v1 = id(), v2 = id(), o1 = id(), o2 = id();
const first = { fields: { name: 'Pizza' }, steps: [{ id: s1, text: 'Belegen', kind: 'dranbleiben', tip: 'Dünn' }, { id: s2, text: 'Backen' }],
  variants: [{ id: v1, name: 'Hell', choices: [o2] }, { id: v2, name: 'Dunkel', note: 'Länger', choices: [] }],
  ingredients: [
    { id: id(), name: 'Käse', per_person: true, step_id: s1, options: [{ id: o1, item_id: moz, member_id: m1 }, { id: o2, item_id: gouda, member_id: m2, role: 'geht_auch', amount: 1.5, unit: 'EL' }] },
    { id: id(), variant_id: v1, options: [{ id: id(), item_id: mais, amount: 50, unit: 'g' }] }] };
const empty = { steps: [], ingredients: [], options: [] };
await run([...items, ...made, ...planRecipeSave(r, first, empty)]);
await db.query(`insert into plan_entry (household_id, date, meal, kind, recipe_id, variant_id, status) values ($1, '2026-12-01', 'abend', 'kochen', $2, $3, 'gegessen')`, [H, r.id, v1]);
const a = await load();
ok(a.options.length === 3 && a.variants.length === 2 && a.choices.length === 1 && a.steps[0] && a.steps.find(s => s.id === s1).kind === 'dranbleiben', 'Neues Gericht mit Slot, Varianten, Vorauswahl und Schritt-Art gespeichert');
ok(planRecipeSave(a.recipes[0], draftOf(r, await load()), a).length === 0, 'Laden und unverändert speichern → keine Buchung');

// Alles auf einmal ändern: Variante mit Historie, Schritt und Option weg, Reihenfolge und Inhalte neu
const d = draftOf(r, await load());
d.variants = d.variants.filter(v => v.id !== v1);
d.ingredients = d.ingredients.filter(g => !g.variant_id);
d.steps = d.steps.filter(s => s.id !== s1);
Object.assign(d.ingredients[0], { step_id: s2, options: [{ ...d.ingredients[0].options.find(o => o.id === o2), role: 'bevorzugt' }, { id: id(), item_id: mais, member_id: m2, role: 'geht_auch' }] });
d.variants[0].choices = [o2];
const ops = planRecipeSave(a.recipes[0], d, a);
await run(ops);
const b = await load();
ok(b.variants.length === 1 && b.steps.length === 1 && b.options.length === 2 && b.choices[0].variant_id === v2 && b.plan[0].variant_id === null && b.plan[0].recipe_id === r.id, 'Große Änderung läuft durch; Gegessenes der gelöschten Variante bleibt beim Gericht');
await undo(ops);
ok(JSON.stringify(await load()) === JSON.stringify(a), 'Rückgängig stellt alles wieder her, auch Variante und Historie');
t.done('Speichern-Test');
