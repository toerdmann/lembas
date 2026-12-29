// LEMBAS – Test für den Rezepte-Umbau (M3.5): Datenbank im alten Schema mit erfundenen Daten, dann das Skript aus scripts/umbau.mjs.
// Prüft: Zutaten ziehen 1:1 um, Familien + Varianten, Historie, Pizza/Pizzateig, Abbruch ohne Änderung, zweiter Lauf ändert nichts.
import { supabaseLike, SQL, makeCheck } from './pg.mjs';
import { splitSchema, umbauSql } from '../scripts/umbau.mjs';

const t = makeCheck();
const { ok } = t;
const H = '00000000-0000-0000-0000-000000000001';
const sql = umbauSql();
ok(!/[^\x00-\x7f]/.test(sql), 'Skript besteht nur aus einfachen Zeichen');

const NAMES = ['Greek Bowl', 'Burritos', 'Halloumi-Wraps', 'Couscous-Bowl', 'Chicken Wraps', 'Cauliflower Wraps', 'Cig Kôfte Wrap', 'Fajitas', 'Green Bowl', 'Leftover Bowl', 'Bowl', 'Wraps',
  'Burger', 'Burger & Wedges', 'Kidney Burger', 'Hot Dogs', 'Philly Cheesesteak', 'Schnitzel', 'Kohlrabischnitzel', 'Sellerieschnitzel', 'Curry', 'Kichererbsencurry',
  'Teriyaki-Tofu mit Brokkoli & Reis', 'Brokkoli mit Satay-Soße', 'Ofenkartoffel', 'Pizza', 'Feta-Nudeln'];
async function oldDb() {
  const db = await supabaseLike();
  await db.exec(splitSchema(SQL.schema).base);
  await db.exec(SQL.katalog);
  await db.query(`insert into recipe (household_id, name) select $1, unnest($2::text[])`, [H, NAMES]);
  await db.exec(`
    create function r(n text) returns uuid language sql as $$ select id from recipe where name = n $$;
    create function a(n text) returns uuid language sql as $$ select id from item where name = n $$;
    update recipe set reviewed = true, minutes = 40, note = 'Unsere Fassung', aliases = '{Fetanudeln}' where name = 'Feta-Nudeln';
    update recipe set minutes = 30, reviewed = true, aliases = '{Griechische Bowl}', tags = '{vegetarisch,"≤30 Min"}', note = 'Mit extra Feta' where name = 'Greek Bowl';
    insert into recipe_step (household_id, recipe_id, pos, text) values ('${H}', r('Feta-Nudeln'), 1, 'Backen.'), ('${H}', r('Greek Bowl'), 1, 'Reis kochen.'), ('${H}', r('Greek Bowl'), 2, 'Anrichten.'),
      ('${H}', r('Pizza'), 1, 'Teig: Mehl, Wasser, Hefe und eine Prise Salz verkneten.'), ('${H}', r('Pizza'), 2, 'Teig halbieren, dünn ausrollen.'), ('${H}', r('Pizza'), 3, 'Passierte Tomaten verteilen.'), ('${H}', r('Pizza'), 4, 'Belag verteilen.');
    insert into recipe_ingredient (household_id, recipe_id, item_id, category_id, amount, unit, optional, step_id, pos, note) values
      ('${H}', r('Feta-Nudeln'), a('Feta'), null, 200, 'g', false, (select id from recipe_step where text = 'Backen.'), 0, null),
      ('${H}', r('Feta-Nudeln'), null, (select id from category where name = 'Gemüse'), null, null, true, null, 1, 'nach Lust'),
      ('${H}', r('Greek Bowl'), a('Feta'), null, 100, 'g', false, (select id from recipe_step where text = 'Anrichten.'), 0, null),
      ('${H}', r('Pizza'), a('Salami'), null, 40, 'g', true, null, 0, null);
    insert into plan_entry (household_id, date, kind, recipe_id, status, source, raw_text) values
      ('${H}', '2026-01-01', 'kochen', r('Greek Bowl'), 'gegessen', 'historie', 'Greek Bowl'), ('${H}', '2026-01-02', 'kochen', r('Bowl'), 'gegessen', 'historie', 'Bowl'),
      ('${H}', '2026-01-03', 'kochen', r('Ofenkartoffel'), 'gegessen', 'historie', 'Ofenkartoffel Curry'), ('${H}', '2026-01-04', 'kochen', r('Ofenkartoffel'), 'gegessen', 'historie', 'Ofenkartoffel'),
      ('${H}', '2026-01-05', 'kochen', r('Kidney Burger'), 'gegessen', 'app', null);
    insert into plan_entry (household_id, date, kind, recipe_id, status, source, raw_text, leftover_of)
      select '${H}', '2026-01-04', 'reste', recipe_id, 'gegessen', 'historie', 'Reste', id from plan_entry where raw_text = 'Ofenkartoffel Curry';
  `);
  return db;
}
const db = await oldDb();
const rows = async (q, p) => (await db.query(q, p)).rows;
const snap = async d => JSON.stringify(await Promise.all(['recipe', 'recipe_step', 'recipe_ingredient', 'plan_entry', 'item'].map(async x => (await d.query(`select to_jsonb(x) - 'updated_at' as j from ${x} x order by id`)).rows)));

/* ---------- Abbruch: nichts darf sich ändern ---------- */
async function aborts(change, undo, word, msg) {
  await db.exec(change);
  const before = await snap(db);
  let error = null;
  try { await db.exec(sql); } catch (e) { error = e; await db.exec('rollback'); }
  ok(error?.message.includes(word) && await snap(db) === before, msg);
  await db.exec(undo);
}
await aborts(`update recipe set name = 'Fahitas' where name = 'Fajitas'`, `update recipe set name = 'Fajitas' where name = 'Fahitas'`, 'Fajitas', 'Umbenanntes Gericht → Abbruch, Datenbank unverändert (auch das Schema)');
await aborts(`insert into recipe_step (household_id, recipe_id, pos, text) values ('${H}', r('Wraps'), 1, 'Neu')`, `delete from recipe_step where text = 'Neu'`, 'Wraps', 'Leer eingeplantes Gericht hat inzwischen Schritte → Abbruch');

/* ---------- Umbau ---------- */
const check = (await db.exec(sql)).at(-1).rows;
const count = (g, v) => Number(check.find(x => x.gericht === g && x.variante === v)?.eintraege);
ok(count('Wrap & Bowl', 'Greek') === 1 && count('Wrap & Bowl', '(ohne)') === 1 && count('Burger & Sandwiches', 'Kidneybohnen-Burger') === 1, 'Historie hängt an Familie und Variante, auch Einträge aus der App');
ok(count('Ofenkartoffel', 'Curry') === 2 && count('Ofenkartoffel', '(ohne)') === 1, 'Ofenkartoffel: Variante aus dem Rohtext, Reste erben sie');
const feta = await rows(`select i.pos, i.name, i.required, i.note, s.text, it.name as item, c.name as cat, o.amount::float, o.unit, o.role from recipe_ingredient i join ingredient_option o on o.ingredient_id = i.id
  left join recipe_step s on s.id = i.step_id left join item it on it.id = o.item_id left join category c on c.id = o.category_id where i.recipe_id = r('Feta-Nudeln') order by i.pos`);
ok(feta.length === 2 && JSON.stringify(Object.values(feta[0])) === JSON.stringify([0, null, true, null, 'Backen.', 'Feta', null, 200, 'g', 'bevorzugt'])
  && feta[1].required === false && feta[1].cat === 'Gemüse' && feta[1].note === 'nach Lust', 'Normales Gericht: Zutaten ziehen 1:1 um, „optional“ wird „nicht Pflicht“');
ok((await rows(`select note, minutes, reviewed from recipe where name = 'Feta-Nudeln'`)).every(r => r.reviewed && r.minutes === 40 && r.note === 'Unsere Fassung'), 'Eure Fassungen bleiben unverändert');
const fam = (await rows(`select * from recipe where name = 'Wrap & Bowl'`))[0];
ok(fam.aliases.includes('Greek Bowl') && fam.aliases.includes('Griechische Bowl') && fam.tags.join() === 'vegetarisch', 'Familie: alte Namen als Alias, „≤30 Min“ gilt nicht für alle');
const greek = (await rows(`select v.*, (select count(*)::int from recipe_ingredient i where i.variant_id = v.id and i.step_id is null) n from recipe_variant v where name = 'Greek'`))[0];
ok(greek.n === 1 && greek.reviewed && greek.note === 'Mit extra Feta\n\n30 Min\n\n1. Reis kochen.\n2. Anrichten.', 'Variante: Zutaten hängen dran, Notiz enthält Zeit und Schritte');
ok((await rows(`select 1 from recipe where name = any($1)`, [['Greek Bowl', 'Burger', 'Brokkoli mit Satay-Soße', 'Kidney Burger']])).length === 0, 'Zusammengelegte Gerichte sind weg');
ok((await rows(`select aliases, note from recipe where name = 'Teriyaki-Tofu'`))[0]?.aliases.includes('Brokkoli mit Satay-Soße'), 'Teriyaki-Tofu ohne Variante, Satay nur Alias');
const pizza = await rows(`select i.name, i.required, m.role as wer, o.role, coalesce(it.name, c.name, u.name) as was, o.amount::float, s.pos as schritt from recipe_ingredient i join ingredient_option o on o.ingredient_id = i.id
  left join member m on m.id = o.member_id left join item it on it.id = o.item_id left join category c on c.id = o.category_id left join recipe u on u.id = o.recipe_id left join recipe_step s on s.id = i.step_id
  where i.recipe_id = r('Pizza') order by i.pos, m.role, o.pos`);
const of = (n, wer) => pizza.filter(p => p.name === n && p.wer === wer).map(p => p.was + ({ bevorzugt: '*', extra: '+' }[p.role] || '')).join();
ok(of('Käse', 'owner') === 'Mozzarella*,Gouda*,Picantje,Mittelalter Gouda,Parmesan+' && of('Käse', 'partner') === 'Veganer Streukäse*,Mozzarella', 'Pizza: Käse je Person mit Rollen');
ok(pizza.filter(p => p.name === 'Teigling' && p.role === 'bevorzugt').map(p => p.amount).join() === '300,180' && pizza.every(p => p.schritt) && pizza.some(p => p.was === 'Gemüse'), 'Pizza: Teiglinge 300/180 g, alles an einem Schritt, Kategorie Gemüse bei Sarah');
const dough = await rows(`select it.name, o.amount::float, o.unit from recipe_ingredient i join ingredient_option o on o.ingredient_id = i.id join item it on it.id = o.item_id where i.recipe_id = r('Pizzateig') order by i.pos`);
ok(dough.map(d => `${d.amount} ${d.unit} ${d.name}`).join() === '300 g Mehl Tipo 00,180 ml Wasser,1.2 TL Salz,0.25 Würfel Hefe', 'Pizzateig: 480 g Teig aus 300 g Mehl, 180 ml Wasser, 1,2 TL Salz, ¼ Würfel Hefe');
ok((await rows(`select string_agg(pos || text, '|' order by pos) t from recipe_step where recipe_id = r('Pizza')`))[0].t === '1Teiglinge abwiegen, dünn ausrollen.|2Passierte Tomaten verteilen.|3Belag verteilen.', 'Teig-Schritt ist zum Pizzateig gewandert');
ok((await rows(`select weekday from fixed_slot where recipe_id = r('Pizza')`)).map(f => f.weekday).join() === '5', 'Fixtermin Freitag → Pizza');
ok((await rows(`select bool_and(kind = 'aktiv') k from recipe_step`))[0].k, 'Alle Schritte starten als „aktiv“');

ok((await rows(`select (select count(*)::int from sicherung_m35.recipe) r, (select count(item_id)::int from sicherung_m35.recipe_ingredient) z`)).every(s => s.r === NAMES.length && s.z === 3), 'Sicherung enthält den Stand vor dem Umbau');

const after = await snap(db);
await db.exec(sql);
ok(await snap(db) === after, 'Zweiter Lauf ändert nichts');

t.done('Umbau-Test');
