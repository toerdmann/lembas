// LEMBAS – Seed-Import-Test mit erfundenen Daten (die echten liegen privat außerhalb des Repos).
// Prüft: Zuordnung, „A | B“ = zwei Gerichte, Reste-Erkennung, Tobi-Abweichung, Datenschutz (keine Namen),
// Wunschliste, Entwürfe, mehrfach ausführbar ohne eure Korrekturen zu überschreiben.
import { supabaseLike, SQL, makeCheck } from './pg.mjs';
import { buildSeed, parseCsv } from '../scripts/seed/build.mjs';
import { DRAFTS, EXTRA_ITEMS } from '../scripts/seed/entwuerfe.mjs';

const t = makeCheck();
const { ok } = t;

const merge = parseCsv(`kanonisch,typ,roh,anzahl,davon_abend_gemeinsam,davon_mittag,davon_tobi_abweichung,frage
Pizza,kochen,Pizza,2,2,0,0,
Pizza,kochen,Pizza 🍕,1,1,0,0,
Pizza|Nuggets & Pommes,kochen|kochen,Pizza | Nuggets & Pommes,1,1,0,0,
Feta-Nudeln,kochen,Feta Nudeln,2,1,1,0,
Besuch / unterwegs,nicht_kochen,bei Gandalf,1,0,0,1,
Take-away|Flammkuchen,nicht_kochen|kochen,Take Away | Flammkuchen,1,1,0,0,
Reste,reste,Reste,1,0,1,0,
TK-Pizza,fertig,TK Pizza,1,1,0,0,
Frühstück (Oats/Porridge),kochen,Oats,1,0,1,0,
(leer),leer,-,1,1,0,0,
Käsespätzle,kochen,Spätzle,1,1,0,0,
Ofenkartoffel,kochen,Ofenkartoffel,1,0,1,0,
`);
const history = parseCsv(`datum,wochentag,slot,eintrag_roh
2026-01-02,Fr,dinner_sarah,Pizza
2026-01-02,Fr,dinner_tobi,bei Gandalf
2026-01-02,Fr,notiz,Geburtstag Frodo
2026-01-03,Sa,dinner_sarah,Feta Nudeln
2026-01-04,So,lunch_sarah,Feta Nudeln
2026-01-04,So,dinner_sarah,Take Away | Flammkuchen
2026-01-05,Mo,lunch_sarah,Reste
2026-01-05,Mo,dinner_sarah,-
2026-01-06,Di,lunch_sarah,Oats
2026-01-06,Di,dinner_sarah,TK Pizza
2026-01-09,Fr,dinner_sarah,Pizza | Nuggets & Pommes
2026-01-10,Sa,dinner_sarah,Spätzle
2026-01-12,Mo,lunch_sarah,Feta Nudeln
2026-01-12,Mo,lunch_tobi,Ofenkartoffel
`);
const wishes = parseCsv(`gericht,kueche
Pizza,Mediterran
Moussaka,Mediterran
Kaiserschmarn,Brunch
`);

const { sql, stats, entries } = buildSeed({ history, merge, wishes, drafts: DRAFTS, extraItems: EXTRA_ITEMS });
ok(stats.unmapped.length === 0, 'Jeder Rohtext hat eine Zuordnung');
ok(!/Gandalf|Frodo|Geburtstag/.test(sql), 'Datenschutz: keine Namen aus Nicht-Mahlzeiten oder Notizen im SQL');
ok(stats.skipped === 1, 'Leerer Eintrag („-“) wird übersprungen');

const db = await supabaseLike();
await db.exec(SQL.schema);
await db.exec(SQL.katalog);
// Wie bei Tobi: ein Artikel aus dem Startkatalog fehlt (umbenannt/gelöscht), ein anderer existiert schon in eigener Fassung
await db.exec(`delete from item where name in ('Rapsöl', 'Olivenöl'); update item set location = 'kuehlschrank' where name = 'Tomatenmark'`);
await db.exec(sql);
const rows = async s => (await db.query(s)).rows;
const oil = (await rows(`select i.*, c.name as cat from item i left join category c on c.id = i.category_id where i.name = 'Rapsöl'`))[0];
ok(oil?.tracking === 'basic' && oil.cat === 'Gewürze & Basics' && oil.basic_status === 'ok', 'Fehlender Zutaten-Artikel (Rapsöl) wird angelegt: Basic in „Gewürze & Basics“');
ok((await rows(`select location from item where name = 'Tomatenmark'`))[0].location === 'kuehlschrank', 'Vorhandene Artikel bleiben, wie sie sind');
const plan = async (date, meal = 'abend') => rows(`select p.*, r.name as recipe, i.name as item from plan_entry p left join recipe r on r.id = p.recipe_id left join item i on i.id = p.item_id where date = '${date}' and meal = '${meal}' order by r.name nulls first`);

ok((await rows(`select count(*)::int n from plan_entry`))[0].n === entries.length && entries.length === 12, `Alle ${entries.length} Planeinträge importiert`);
const fr = await plan('2026-01-02');
ok(fr.length === 1 && fr[0].recipe === 'Pizza' && fr[0].status === 'gegessen' && fr[0].source === 'historie', 'Pizza als gegessener Historien-Eintrag');
ok(fr[0].deviations.Tobi === 'Besuch / unterwegs', 'dinner_tobi → Abweichung „Tobi: Besuch / unterwegs“ (ohne Namen)');
const ab = (await plan('2026-01-09')).map(e => e.recipe).sort().join(' + ');
ok(ab === 'Nuggets & Pommes + Pizza', '„Pizza | Nuggets & Pommes“ → zwei Gerichte am selben Abend');
const ta = await plan('2026-01-04');
ok(ta.length === 2 && ta.some(e => e.kind === 'nicht_kochen' && e.note === 'Take-away' && e.raw_text === null) && ta.some(e => e.recipe === 'Flammkuchen'),
  '„Take Away | Flammkuchen“ → Take-away (ohne Rohtext) und Flammkuchen');
const lunch = (await plan('2026-01-04', 'mittag'))[0];
const sat = (await plan('2026-01-03'))[0];
ok(lunch.kind === 'reste' && lunch.leftover_of === sat.id && lunch.recipe === 'Feta-Nudeln', 'Mittag = Abendessen vom Vortag → Reste, verknüpft');
const rest = (await plan('2026-01-05', 'mittag'))[0];
const so = ta.find(e => e.recipe === 'Flammkuchen');
ok(rest.kind === 'reste' && rest.leftover_of === so.id && rest.recipe === 'Flammkuchen', '„Reste“ → Reste vom letzten gekochten Abendessen');
const late = (await plan('2026-01-12', 'mittag'))[0];
ok(late.kind === 'kochen' && late.leftover_of === null, 'Mehr als 3 Tage später ist es keine Reste mehr');
ok(late.deviations.Tobi === 'Ofenkartoffel', 'lunch_tobi → Abweichung am Mittag');
const oats = (await plan('2026-01-06', 'mittag'))[0];
ok(oats.recipe === null && oats.note === 'Frühstück (Oats/Porridge)', 'Oats: Planeintrag ohne Rezept');
const tk = (await plan('2026-01-06'))[0];
ok(tk.kind === 'fertig' && tk.item === 'TK-Pizza', 'TK Pizza → „fertig“ mit Artikel TK-Pizza');
ok((await plan('2026-01-10'))[0].recipe === 'Käsespätzle', 'Spätzle → Käsespätzle');

const recipe = async n => (await rows(`select * from recipe where name = '${n}'`))[0];
ok((await recipe('Pizza')).cuisine === 'Mediterran' && (await recipe('Pizza')).aliases.length === 0, 'Wunschliste ergänzt die Küche, „Pizza 🍕“ wird kein Alias');
ok((await recipe('Moussaka'))?.tags.includes('Wunschliste') && (await recipe('Kaiserschmarrn'))?.aliases[0] === 'Kaiserschmarn', 'Wunschliste: neue Gerichte (Schreibweise korrigiert)');
ok((await recipe('Ofenkartoffel')).tags.includes('Lunch'), 'Vor allem mittags gegessen → Tag „Lunch“');
ok((await rows(`select count(*)::int n from recipe where reviewed`))[0].n === 0, 'Alle importierten Rezepte sind „ungeprüft“');
const drafted = (await rows(`select count(distinct recipe_id)::int n from recipe_step`))[0].n;
ok(drafted === DRAFTS.length, `Entwürfe: ${drafted} Rezepte mit Schritten`);
const broken = await rows(`select r.name, i.pos from recipe_ingredient i join recipe r on r.id = i.recipe_id where (i.item_id is null and i.category_id is null) or i.step_id is null`);
ok(broken.length === 0, 'Jede Entwurfszutat zeigt auf einen Katalogartikel/eine Kategorie und einen Schritt' + (broken.length ? ': ' + JSON.stringify(broken) : ''));
ok((await rows(`select count(*)::int n from recipe_ingredient where category_id is not null`))[0].n >= 1, 'Mindestens ein Kategorie-Slot („irgendein Protein“)');

// Nochmal ausführen: Korrekturen bleiben, App-Einträge bleiben, Historie wird ersetzt statt verdoppelt
await db.exec(`update recipe_step set text = 'Unsere Version' where pos = 1 and recipe_id = (select id from recipe where name = 'Pizza')`);
await db.exec(`insert into plan_entry (household_id, date, meal, kind, note) values ('00000000-0000-0000-0000-000000000001', '2026-12-20', 'abend', 'nicht_kochen', 'aus der App')`);
await db.exec(sql);
ok((await rows(`select text from recipe_step where pos = 1 and recipe_id = (select id from recipe where name = 'Pizza')`))[0].text === 'Unsere Version', 'Nochmal importiert: eure Korrekturen bleiben');
ok((await rows(`select count(*)::int n from plan_entry where source = 'historie'`))[0].n === entries.length && (await rows(`select count(*)::int n from plan_entry where source = 'app'`))[0].n === 1,
  'Nochmal importiert: Historie nicht doppelt, App-Einträge bleiben');
ok((await rows(`select count(*)::int n from recipe_step`))[0].n === DRAFTS.reduce((s, d) => s + d.steps.length, 0), 'Nochmal importiert: Schritte nicht doppelt');

t.done('Seed-Test');
