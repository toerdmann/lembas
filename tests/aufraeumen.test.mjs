// LEMBAS – Test für supabase/aufraeumen_gerichte.sql an erfundener Historie: Ergebnis, Abbruch ohne Änderung, zweiter Lauf ändert nichts.
import { readFileSync } from 'node:fs';
import { supabaseLike, SQL, makeCheck } from './pg.mjs';

const t = makeCheck(), { ok } = t;
const H = '00000000-0000-0000-0000-000000000001';
const sql = readFileSync(new URL('../supabase/aufraeumen_gerichte.sql', import.meta.url), 'utf8');
const db = await supabaseLike();
await db.exec(SQL.schema);
const rows = async (q, p) => (await db.query(q, p)).rows;

// Alle Namen, die das Skript erwartet, stehen im Prüfteil: einmal ausführen lassen und die Meldung auswerten
let missing = '';
try { await db.exec(sql); } catch (e) { missing = e.message.split('?): ')[1]; await db.exec('rollback'); }
const names = missing.split(' | ');
ok(names.length > 45, `Leere Datenbank → Abbruch mit Liste der fehlenden Gerichte (${names.length})`);
await db.query(`insert into recipe (household_id, name, tags, note) select $1, n, '{Wunschliste}', 'Aus der alten Wunschliste.' from unnest($2::text[]) n`, [H, names]);
await db.exec(`
  create function r(n text) returns uuid language sql as $$ select id from recipe where name = n $$;
  insert into recipe_variant (household_id, recipe_id, name, pos) values ('${H}', r('Wrap & Bowl'), 'Cauliflower', 6);
  update recipe set aliases = '{Börek}' where name = 'Börek mit Salat';
  update recipe set note = 'Mit Zaziki' where name = 'Gyros';
  insert into recipe_step (household_id, recipe_id, pos, text) values ('${H}', r('Feta-Nudeln'), 1, 'Backen.'), ('${H}', r('Waffeln'), 1, 'Waffeleisen vorheizen.');
  insert into plan_entry (household_id, date, kind, recipe_id, status) select '${H}', '2026-01-01', 'kochen', r(n), 'gegessen'
    from unnest(array['Nudeln', 'Selfmade Döner', 'Kürbis-Feta-Nudeln', 'Amaranth Pancakes mit Himbeersorbet']) n;`);
const TABLES = ['recipe', 'recipe_step', 'recipe_ingredient', 'ingredient_option', 'recipe_variant', 'variant_choice', 'plan_entry'];
const snap = async () => JSON.stringify(await Promise.all(TABLES.map(x => rows(`select * from ${x} order by id`))));

async function aborts(change, undo, word, msg) {
  await db.exec(change);
  const before = await snap();
  let error = null;
  try { await db.exec(sql); } catch (e) { error = e; await db.exec('rollback'); }
  ok(error?.message.startsWith('Abbruch') && error.message.includes(word) && await snap() === before, msg);
  await db.exec(undo);
}
await aborts(`insert into recipe_step (household_id, recipe_id, pos, text) values ('${H}', r('Falafel'), 1, 'Neu')`, `delete from recipe_step where text = 'Neu'`, 'Falafel', 'Leer eingeplantes Gericht hat Schritte → Abbruch, nichts geändert');
await aborts(`insert into recipe (household_id, name) values ('${H}', 'Pilzsoße')`, `delete from recipe where name = 'Pilzsoße'`, 'Pilzsoße', 'Neuer Name schon vergeben → Abbruch');
await aborts(`insert into recipe_variant (household_id, recipe_id, name) values ('${H}', r('Wrap & Bowl'), 'Döner')`, `delete from recipe_variant where name = 'Döner'`, 'Döner', 'Variante gibt es schon → Abbruch');

await db.exec(`insert into recipe (household_id, name) values ('${H}', 'Eigenes Gericht')`);
const check = (await db.exec(sql)).at(-1).rows[0];
ok(Number(check.unterrezepte) === 10 && Number(check.archiviert) === 1 && check.zusaetzlich === 'Eigenes Gericht' && Number(check.planeintraege) === 4, 'Unterrezepte, Archiv und Planeinträge stimmen, eigenes Gericht bleibt (Pizzateig fehlt hier)');
const hist = await rows(`select r.name || '/' || coalesce(v.name, '-') as x from plan_entry p join recipe r on r.id = p.recipe_id left join recipe_variant v on v.id = p.variant_id order by 1`);
ok(hist.map(h => h.x).join() === 'Feta-Nudeln/Kürbis,Nudeln/-,Pancakes & Co./Amaranth,Wrap & Bowl/Döner', 'Historie hängt an Gericht und Variante');
const one = async n => (await rows(`select r.*, (select count(*)::int from recipe_step s where s.recipe_id = r.id) as steps from recipe r where name = $1`, [n]))[0];
ok((await one('Feta-Nudeln')).steps === 1 && (await one('Waffeln')).is_sub && (await one('Waffeln')).steps === 1, 'Bestehende Schritte bleiben, Waffeln ist Unterrezept');
ok((await one('Börek')).aliases.join() === 'Börek mit Salat,Blätterteigschnecke mit Salat', 'Börek: alte Namen als Alias, eigener Name nicht doppelt');
ok((await one('Gemüsesuppe')).tags.join() === 'Suppe' && (await rows(`select 1 from recipe where 'Wunschliste' = any(tags) or note like '%Wunschliste%'`)).length === 0, 'Tag „Suppe“ gesetzt, „Wunschliste“ überall weg');
ok((await rows(`select note from recipe_variant where name = 'Gyros'`))[0].note === 'Mit Zaziki', 'Eigene Notiz wandert zur Variante');
const picks = await rows(`select v.name || '=' || s.name as x from variant_choice c join recipe_variant v on v.id = c.variant_id join ingredient_option o on o.id = c.option_id join recipe s on s.id = o.recipe_id order by v.pos`);
ok(picks.map(p => p.x).join() === 'Pancakes klassisch=Pancakes klassisch,Amaranth=Amaranth-Pancakes,Crêpes=Crêpes,Kaiserschmarrn=Kaiserschmarrn,Waffeln=Waffeln', 'Pancakes & Co.: jede Variante wählt ihren Teig vor');
ok((await rows(`select 1 from ingredient_option o join recipe s on s.id = o.recipe_id where s.name = 'Cauliflower (Zubereitung)'`)).length === 2, 'Cauliflower (Zubereitung) hängt an Wings und Wrap & Bowl');
const after = await snap();
await db.exec(sql);
ok(await snap() === after, 'Zweiter Lauf ändert nichts');
t.done('Aufräum-Test');
