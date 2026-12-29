// LEMBAS – Schema- und Zugriffsregel-Test
// Führt supabase/schema.sql (zweimal, muss wiederholbar sein) in einem echten Postgres aus (PGlite, läuft in Node)
// und prüft RLS, Grants und die Trennung nach Haushalt. Supabase-Bausteine (Rollen, auth.uid(), auth.jwt(),
// Realtime-Publication) werden nachgebaut.
import { supabaseLike, SQL, makeCheck } from './pg.mjs';

const { schema, check, katalog, zaehlwort, gewuerze } = SQL;
const TOBI = { sub: '11111111-1111-1111-1111-111111111111', email: 'Tobi@Example.com' };
const SARAH = { sub: '22222222-2222-2222-2222-222222222222', email: 'sarah@example.com' };
const FREMD = { sub: '33333333-3333-3333-3333-333333333333', email: 'fremd@example.com' };
const ANDERS = { sub: '44444444-4444-4444-4444-444444444444', email: 'anders@example.com' };

const db = await supabaseLike();
const t = makeCheck();
const { ok, rejects } = t;

await db.exec(schema);
await db.exec(schema);
ok(true, 'Schema läuft (auch zweimal)');

// Grants und RLS laut check.sql
const rows = (await db.query(check)).rows;
for (const r of rows) ok(r.ok === true, `check.sql: ${r.tabelle}`);
const tables = rows.filter(r => r.rls_an !== null).map(r => r.tabelle);
ok(tables.length === 16, `16 Tabellen in public (gefunden: ${tables.length})`);

// Zweiter Haushalt nur für den Test: darf für Tobi und Sarah unsichtbar sein
await db.exec(`
  insert into household (id, name) values ('00000000-0000-0000-0000-000000000002', 'Anderer Haushalt');
  insert into member (email, household_id, name, role) values ('anders@example.com', '00000000-0000-0000-0000-000000000002', 'Anders', 'owner');
`);

// Als eingeloggte Person (oder anonym) eine Transaktion ausführen
async function as(user, fn, role = 'authenticated') {
  return db.transaction(async tx => {
    await tx.query(`select set_config('role', $1, true)`, [role]);
    await tx.query(`select set_config('request.jwt.claims', $1, true)`, [user ? JSON.stringify(user) : '']);
    return fn({ q: async (sql, p) => (await tx.query(sql, p)).rows, one: async (sql, p) => (await tx.query(sql, p)).rows[0] });
  });
}
const tryAs = async (user, fn, role) => { try { await as(user, fn, role); return true; } catch { return false; } };

// Anonym: nichts
for (const t of tables) ok(!(await tryAs(null, x => x.q(`select * from ${t}`), 'anon')), `anonym kann ${t} nicht lesen`);
ok(!(await tryAs(null, x => x.q(`select claim_member()`), 'anon')), 'anonym kann claim_member nicht aufrufen');

// Vor dem Verknüpfen sieht Tobi nichts
ok((await as(TOBI, x => x.q('select * from household'))).length === 0, 'unverknüpft: kein Haushalt sichtbar');

// Tobi verknüpft sich (Groß-/Kleinschreibung egal) und legt Daten an
const claimT = await as(TOBI, x => x.one('select claim_member() as m'));
ok(claimT.m?.role === 'owner' && claimT.m?.name === 'Tobi', 'Tobi wird als owner erkannt');
await as(TOBI, async x => {
  const cat = await x.one(`insert into category (name, emoji, sort) values ('Protein', '🫘', 1) returning id, household_id`);
  ok(cat.household_id === '00000000-0000-0000-0000-000000000001', 'household_id wird automatisch gesetzt');
  const it = await x.one(`insert into item (name, aliases, category_id, tracking, shelf_life_days) values ('Räuchertofu', '{Tofu geräuchert}', $1, 'frisch', 21) returning id`, [cat.id]);
  await x.q(`insert into stock (item_id, packs, expires_on) values ($1, 1.5, current_date + 5)`, [it.id]);
  await x.q(`insert into shopping_item (text, source) values ('Küchentücher', 'manuell')`);
  const r = await x.one(`insert into recipe (name, tags) values ('Pizza', '{vegan}') returning id`);
  await x.q(`insert into fixed_slot (weekday, recipe_id) values (5, $1)`, [r.id]);
  await x.q(`insert into plan_entry (date, recipe_id) values (current_date, $1)`, [r.id]);
  await x.q(`insert into event_log (batch_id, kind, payload) values (gen_random_uuid(), 'test', '{}')`);
});
ok(true, 'Tobi legt Kategorie, Artikel, Charge, Einkauf, Rezept, Fixtermin, Plan und Protokoll an');

// Prüfregeln der Tabellen
await rejects(() => as(TOBI, x => x.q(`insert into stock (item_id, packs) select id, 0.3 from item limit 1`)), 'Charge mit 0,3 Packungen');
await rejects(() => as(TOBI, x => x.q(`insert into item (name, tracking, basic_status) values ('Salz', 'vorrat', 'leer')`)), 'basic_status bei Nicht-Basic');
await rejects(() => as(TOBI, x => x.q(`insert into shopping_item (source) values ('manuell')`)), 'Einkaufszeile ohne Artikel und ohne Text');
await rejects(() => as(TOBI, x => x.q(`with z as (insert into recipe_ingredient (recipe_id) select id from recipe limit 1 returning id) insert into ingredient_option (ingredient_id) select id from z`)), 'Option ohne Artikel, Kategorie und Unterrezept');
await rejects(() => as(TOBI, x => x.q(`update recipe_step set kind = 'egal'; insert into recipe_step (recipe_id, pos, text, kind) select id, 1, 'x', 'egal' from recipe limit 1`)), 'unbekannte Schritt-Art');
await rejects(() => as(TOBI, x => x.q(`insert into plan_entry (date, kind) values (current_date, 'quatsch')`)), 'unbekannter Planeintrag-Typ');
await rejects(() => as(TOBI, x => x.q(`insert into category (household_id, name) values ('00000000-0000-0000-0000-000000000002', 'Fremd')`)), 'Daten in fremden Haushalt schreiben');
await rejects(() => as(TOBI, x => x.q(`update member set role = 'owner' where name = 'Sarah'`)), 'Mitglieder ändern');

// Sarah sieht alles Gemeinsame
const claimS = await as(SARAH, x => x.one('select claim_member() as m'));
ok(claimS.m?.role === 'partner', 'Sarah wird als partner erkannt');
await as(SARAH, async x => {
  ok((await x.q('select * from item')).length === 1, 'Sarah sieht Tobis Artikel');
  ok((await x.q('select * from shopping_item')).length === 1, 'Sarah sieht die Einkaufsliste');
  await x.q(`update shopping_item set checked_by = $1, checked_at = now()`, [SARAH.sub]);
  ok((await x.one('select updated_at > created_at as t from shopping_item')).t, 'Trigger setzt updated_at');
  ok((await x.q('select * from member')).length === 2, 'Sarah sieht genau 2 Mitglieder');
});

// Fremde Adresse: kein Zugang
const claimX = await as(FREMD, x => x.one('select claim_member() as m'));
ok(claimX.m === null, 'fremde Adresse wird nicht verknüpft');
ok((await as(FREMD, x => x.q('select * from item'))).length === 0, 'fremde Adresse sieht keine Artikel');

// Anderer Haushalt: getrennt
await as(ANDERS, x => x.one('select claim_member() as m'));
await as(ANDERS, async x => {
  ok((await x.q('select * from item')).length === 0, 'anderer Haushalt sieht unsere Artikel nicht');
  ok((await x.q('select * from member')).length === 1, 'anderer Haushalt sieht nur sein Mitglied');
  await x.q(`delete from shopping_item`);
});
ok((await as(TOBI, x => x.q('select * from shopping_item'))).length === 1, 'anderer Haushalt kann unsere Einkaufsliste nicht löschen');

// Einen schon verknüpften Eintrag kann niemand mit anderer user_id übernehmen
const hijack = await as({ sub: '55555555-5555-5555-5555-555555555555', email: 'tobi@example.com' }, x => x.one('select claim_member() as m'));
ok(hijack.m === null, 'verknüpfter Eintrag wird nicht von einem zweiten Konto übernommen');

// Startkatalog: zweimal ausführbar, überschreibt nichts, jeder Artikel hat eine Kategorie
await db.exec(katalog);
await db.exec(katalog);
const H1 = '00000000-0000-0000-0000-000000000001';
const cats = (await db.query(`select count(*)::int n from category where household_id = $1`, [H1])).rows[0].n;
ok(cats === 14, `Startkatalog: 14 Kategorien (gefunden: ${cats})`);
const items = (await db.query(`select count(*)::int n, count(category_id)::int c, count(*) filter (where tracking = 'basic' and basic_status = 'ok')::int b,
  count(*) filter (where tracking = 'basic')::int bt from item where household_id = $1`, [H1])).rows[0];
ok(items.n > 100 && items.n === items.c, `Startkatalog: ${items.n} Artikel, alle mit Kategorie`);
ok(items.b === items.bt, 'Startkatalog: alle Basics starten mit Status ok');
ok((await db.query(`select aliases from item where name = 'Räuchertofu'`)).rows[0].aliases.length === 1, 'Startkatalog überschreibt vorhandene Artikel nicht');
ok((await db.query(`select count(*)::int n from item where tracking = 'frisch' and shelf_life_days is null`)).rows[0].n === 0, 'Startkatalog: jeder Frischartikel hat eine Haltbarkeit');
const unitOf = async n => (await db.query(`select count_unit from item where name = $1`, [n])).rows[0]?.count_unit;
ok(await unitOf('Paprika') === 'stueck' && await unitOf('Frühlingszwiebeln') === 'bund' && await unitOf('Kokosmilch') === 'dose' && await unitOf('Nudeln') === 'packung',
  'Startkatalog: Zählwörter (Paprika Stück, Frühlingszwiebeln Bund, Kokosmilch Dose, Nudeln Packung)');
// Nachtrag Gewürze: falsch einsortierte Artikel umstellen (zweimal), selbst gewähltes Emoji und Status bleiben
await db.exec(`insert into item (household_id, name, category_id, emoji, location, tracking)
  select household_id, v.name, id, v.emoji, 'vorrat', 'vorrat' from category, (values ('Nelken', '🥫'), ('Kurkuma', '🟡')) as v(name, emoji)
  where category.name = 'Konserven & Vorrat' and household_id = '00000000-0000-0000-0000-000000000001'`);
await db.exec(gewuerze);
await db.exec(`update item set basic_status = 'fast_alle' where name = 'Nelken'`);
await db.exec(gewuerze);
const spices = (await db.query(`select i.name, i.emoji, i.tracking, i.basic_status, c.name as kat from item i join category c on c.id = i.category_id where i.name in ('Nelken', 'Kurkuma') order by i.name`)).rows;
ok(spices.map(s => Object.values(s).join('|')).join() === 'Kurkuma|🟡|basic|ok|Gewürze & Basics,Nelken|🌿|basic|fast_alle|Gewürze & Basics', 'update_gewuerze.sql: Nelken und Kurkuma sind Basics (wiederholbar)');
await db.exec(`delete from item where name in ('Nelken', 'Kurkuma')`);

// Nachtrag für schon eingespielte Kataloge: alles auf Packung zurück, dann update_zaehlwort.sql (zweimal)
await db.exec(`update item set count_unit = 'packung'`);
await db.exec(zaehlwort);
await db.exec(zaehlwort);
const names = [...zaehlwort.matchAll(/\('([^']+)', '(stueck|bund|glas|dose)'\)/g)];
const set = (await db.query(`select count(*)::int n from item where count_unit <> 'packung'`)).rows[0].n;
ok(names.length > 20 && set === names.length, `Nachtrag Zählwort: alle ${names.length} Namen gibt es im Katalog und sie sind gesetzt (${set})`);
await rejects(() => db.exec(`update item set count_unit = 'kilo' where name = 'Paprika'`), 'Zählwort: nur Packung/Stück/Bund/Glas/Dose erlaubt');

t.done('Schema-Test');
