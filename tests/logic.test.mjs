// LEMBAS – Logik-Test (ohne Browser): Suche, Vorschläge, Datum, Vorratsbuchungen, Rezepte
import { search, suggestFor, norm } from '../js/search.js';
import { today, addDays, urgency, expiryLabel } from '../js/dates.js';
import * as S from '../js/stock.js';
import * as R from '../js/recipes.js';

let failed = 0;
const ok = (cond, msg) => { console.log((cond ? 'OK   ' : 'FAIL ') + msg); if (!cond) failed++; };
const T = today();

const cats = [{ id: 'c-prot', name: 'Protein', emoji: '🌱' }, { id: 'c-gem', name: 'Gemüse', emoji: '🥦' },
  { id: 'c-kons', name: 'Konserven & Vorrat', emoji: '🥫' }, { id: 'c-haus', name: 'Haushalt/Non-Food', emoji: '🧻' },
  { id: 'c-drink', name: 'Pflanzendrinks', emoji: '🥛' }, { id: 'c-gew', name: 'Gewürze & Basics', emoji: '🧂' }];
const items = [
  { id: 'schnitzel', name: 'Vegane Schnitzel', aliases: [], category_id: 'c-prot', tracking: 'frisch', location: 'kuehlschrank', shelf_life_days: 14 },
  { id: 'suess', name: 'Süßkartoffeln', aliases: ['Süsskartoffel'], category_id: 'c-gem', tracking: 'frisch', location: 'vorrat', shelf_life_days: 21 },
  { id: 'tofu', name: 'Räuchertofu', aliases: ['Tofu geräuchert'], category_id: 'c-prot', tracking: 'frisch', location: 'kuehlschrank', shelf_life_days: 21 },
  { id: 'paprika', name: 'Paprika', aliases: [], category_id: 'c-gem', tracking: 'frisch', location: 'kuehlschrank', shelf_life_days: 7 },
  { id: 'pulver', name: 'Paprikapulver', aliases: [], category_id: 'c-gew', tracking: 'basic', location: 'vorrat', basic_status: 'ok' },
  { id: 'nudeln', name: 'Nudeln', aliases: ['Pasta'], category_id: 'c-kons', tracking: 'vorrat', location: 'vorrat' },
  { id: 'alt', name: 'Altes Zeug', aliases: [], archived: true }
];

/* ---------- Suche ---------- */
ok(norm('Süßkartoffel') === 'suesskartoffel', 'norm: Umlaute und ß');
ok(search('schni', items)[0]?.id === 'schnitzel', '„schni“ findet Schnitzel (Wortanfang)');
ok(search('süßkart', items)[0]?.id === 'suess', '„süßkart“ findet Süßkartoffeln');
ok(search('susskartofel', items)[0]?.id === 'suess', '„susskartofel“ (Tippfehler) findet Süßkartoffeln');
ok(search('geräuchert', items)[0]?.id === 'tofu', 'Suche über Alias');
ok(search('paprika', items).map(i => i.id).join() === 'paprika,pulver', '„paprika“: exakter Treffer vor Paprikapulver');
ok(search('pasta', items)[0]?.id === 'nudeln', 'Alias „Pasta“ findet Nudeln');
ok(search('alt', items).length === 0, 'Archivierte Artikel tauchen nicht auf');
ok(search('xyzq', items).length === 0, 'Unsinn findet nichts');

/* ---------- Vorschläge ---------- */
const sg = n => suggestFor(n, items.filter(i => !i.archived), cats);
ok(sg('Bio Paprika rot').category_id === 'c-gem' && sg('Bio Paprika rot').shelf_life_days === 7, '„Bio Paprika rot“ → wie Paprika');
ok(sg('Seidentofu').category_id === 'c-prot' && sg('Seidentofu').tracking === 'frisch', '„Seidentofu“ → Protein, frisch');
ok(sg('Hafermilch').category_id === 'c-drink', '„Hafermilch“ → Pflanzendrinks');
ok(sg('Kokosmilch').category_id === 'c-kons', '„Kokosmilch“ → Konserven (nicht Pflanzendrink)');
ok(sg('Spülmaschinentabs').tracking === 'nicht_tracken', '„Spülmaschinentabs“ → nicht tracken');
ok(sg('Fenchel').category_id === 'c-gem' && sg('Fenchel').tracking === 'frisch', '„Fenchel“ → Gemüse, frisch');
for (const g of ['Nelken', 'Kurkuma', 'Kreuzkümmel', 'Kümmel', 'Kardamom', 'Muskatnuss', 'Lorbeerblätter', 'Garam Masala', 'Sternanis', 'Rosmarin', 'Majoran', 'Koriandersamen', 'Ingwerpulver', 'Koriander gemahlen'])
  ok(sg(g).category_id === 'c-gew' && sg(g).tracking === 'basic', `„${g}“ → Gewürze & Basics, Basic`);
for (const g of ['Koriander', 'Ingwer', 'Muskatkürbis'])
  ok(sg(g).tracking !== 'basic', `„${g}“ (frisch) wird kein Basic`);
ok(sg('Irgendwas').category_id === 'c-kons' && sg('Irgendwas').tracking === 'vorrat', 'Unbekanntes → Konserven & Vorrat');

/* ---------- Datum ---------- */
ok(urgency(T) === 'urgent' && urgency(addDays(T, 1)) === 'urgent' && urgency(addDays(T, -2)) === 'urgent', 'heute/morgen/abgelaufen = dringend');
ok(urgency(addDays(T, 3)) === 'soon' && urgency(addDays(T, 4)) === 'fine', '≤ 3 Tage = bald, danach ok');
ok(expiryLabel(T) === 'läuft heute ab' && expiryLabel(addDays(T, 1)) === 'läuft morgen ab', 'Beschriftung heute/morgen');
ok(addDays('2026-12-30', 3) === '2027-01-02', 'addDays über den Jahreswechsel');

/* ---------- Buchungen ---------- */
const tofu = items[2];
let stock = [];
const apply = ops => { for (const o of ops) { stock = stock.filter(s => s.id !== (o.before?.id ?? o.after?.id)); if (o.after && o.table === 'stock') stock.push(o.after); } };

let r = S.planAdd(tofu, stock);
ok(r.ops.length === 1 && r.ops[0].after.expires_on === addDays(T, 21) && !r.merged, '+1 frisch: neue Charge mit Standard-Haltbarkeit');
apply(r.ops);
r = S.planAdd(tofu, stock);
ok(r.merged && r.ops[0].after.packs === 2, '+1 mit gleichem Datum: bestehende Charge wird erhöht');
apply(r.ops);
const split = S.planExpiry(stock[0], addDays(T, 3), { split: true });
ok(split.length === 2 && split[0].after.packs === 1 && split[1].after.expires_on === addDays(T, 3), 'Datum für zusammengelegtes +1 ändern: eine Packung wird abgespalten');
apply(split);
ok(S.countOf(tofu, stock) === 2 && S.soonest(tofu, stock) === addDays(T, 3), 'Zwei Chargen, früheste läuft in 3 Tagen ab');
const rm = S.planRemove(tofu, stock);
ok(rm[0].before.expires_on === addDays(T, 3) && rm[0].after === null, '−1 nimmt die Charge, die zuerst abläuft');
apply(rm);
ok(S.countOf(tofu, stock) === 1, 'Danach 1 Packung übrig');
apply(S.planBatchPacks(stock[0], 0.5));
ok(S.countOf(tofu, stock) === 0.5, 'Halbe Packung');
const rm2 = S.planRemove(tofu, stock);
ok(rm2[0].after === null, '−1 bei halber Packung entfernt den Rest');

// Tiefkühlen pausiert
const b = { id: 'b1', item_id: 'tofu', packs: 1, expires_on: addDays(T, 5), frozen: false, days_left_at_freeze: null };
const fr = S.planFreeze(b)[0].after;
ok(fr.frozen && fr.days_left_at_freeze === 5 && fr.expires_on === null, 'Einfrieren merkt 5 Resttage');
const th = S.planThaw(fr)[0].after;
ok(!th.frozen && th.expires_on === addDays(T, 5), 'Auftauen: heute + 5 Tage');

// Basics
const pulver = items[4];
let shopping = [];
ok(S.nextBasic('ok') === 'fast_alle' && S.nextBasic('fast_alle') === 'leer' && S.nextBasic('leer') === 'ok', 'Basic-Tipps: ok → fast alle → leer → ok');
let ops = S.planBasic(pulver, 'fast_alle', shopping);
ok(ops.length === 2 && ops[1].after.source === 'fast_alle', '„fast alle“ → Einkaufsliste');
shopping = [ops[1].after];
ops = S.planBasic({ ...pulver, basic_status: 'fast_alle' }, 'leer', shopping);
ok(ops.length === 2 && ops[1].after.source === 'leer' && ops[1].before.id === shopping[0].id, '„leer“ ändert dieselbe Einkaufszeile');
shopping = [ops[1].after];
ops = S.planBasic({ ...pulver, basic_status: 'leer' }, 'ok', shopping);
ok(ops.length === 2 && ops[1].after === null, '„ok“ nimmt den Artikel wieder von der Liste');
ok(S.planShopping(items[5], [{ item_id: 'nudeln', source: 'manuell' }]).length === 0, 'Schon auf der Liste → kein Doppel');

// Neuer Artikel
const n = S.planNewItem({ name: 'Fenchel', category_id: 'c-gem', tracking: 'basic' }).after;
ok(n.id && n.basic_status === 'ok', 'Neuer Basic startet mit „ok“');
ok(S.planItemEdit({ ...n }, { tracking: 'vorrat' })[0].after.basic_status === null, 'Tracking von basic weg → Basic-Status leer');


/* ---------- Rezepte ---------- */
{
  const its = [
    { id: 'tofu', name: 'Tofu', category_id: 'c-prot', tracking: 'frisch' },
    { id: 'hack', name: 'Hack', category_id: 'c-prot', tracking: 'frisch' },
    { id: 'reis', name: 'Reis', category_id: 'c-kons', tracking: 'vorrat' },
    { id: 'salz', name: 'Salz', category_id: 'c-gew', tracking: 'basic', basic_status: 'fast_alle' },
    { id: 'oel', name: 'Öl', category_id: 'c-gew', tracking: 'basic', basic_status: 'leer' },
    { id: 'tuch', name: 'Tücher', category_id: 'c-haus', tracking: 'nicht_tracken' }
  ];
  const stock = [{ id: 'b1', item_id: 'hack', packs: 1 }, { id: 'b2', item_id: 'reis', packs: 0.5 }];
  const rec = { id: 'r1', name: 'Bowl', servings: 2, tags: ['vegan'], aliases: ['Schüssel'] };
  const rec2 = { id: 'r2', name: 'Suppe', servings: 2, tags: [], aliases: [], reviewed: true };
  const ingredients = [
    { id: 'g1', recipe_id: 'r1', pos: 0, required: true },
    { id: 'g2', recipe_id: 'r1', pos: 1, required: true },
    { id: 'g3', recipe_id: 'r1', pos: 2, required: true },
    { id: 'g4', recipe_id: 'r1', pos: 3, required: false },
    { id: 'g5', recipe_id: 'r2', pos: 0, required: true }
  ];
  const options = [
    { id: 'o1', ingredient_id: 'g1', category_id: 'c-prot', pos: 0, role: 'bevorzugt' },
    { id: 'o2', ingredient_id: 'g2', item_id: 'reis', amount: 150, unit: 'g', pos: 0, role: 'bevorzugt' },
    { id: 'o3', ingredient_id: 'g3', item_id: 'salz', pos: 0, role: 'bevorzugt' },
    { id: 'o4', ingredient_id: 'g4', item_id: 'oel', pos: 0, role: 'bevorzugt' },
    { id: 'o5', ingredient_id: 'g5', item_id: 'tofu', pos: 0, role: 'bevorzugt' }
  ];
  const plan = [
    { recipe_id: 'r1', status: 'gegessen', kind: 'kochen', date: addDays(T, -40) },
    { recipe_id: 'r1', status: 'gegessen', kind: 'kochen', date: addDays(T, -3) },
    { recipe_id: 'r1', status: 'gegessen', kind: 'reste', date: addDays(T, -2) },
    { recipe_id: 'r2', status: 'geplant', kind: 'kochen', date: addDays(T, 2) }
  ];
  const data = { items: its, stock, categories: cats, ingredients, options, variants: [], choices: [], fixed: [], steps: [], recipes: [rec, rec2], plan };
  const a = R.availability(rec, data);
  ok(a.list[0].status === 'da' && a.list[0].options[0].via.id === 'hack', 'Kategorie-Slot „Protein“ ist durch Hack erfüllt');
  ok(a.list[1].status === 'da' && a.list[2].status === 'knapp', 'Halbe Packung Reis = da; Basic „fast alle“ = knapp, aber kochbar');
  ok(a.cookable && a.missing.length === 0, 'Optionale Zutat (Öl leer) verhindert „kochbar“ nicht');
  ok(!R.availability(rec2, data).cookable && R.availability(rec2, data).missing[0].name === 'Tofu', 'Suppe: Tofu fehlt → nicht kochbar');
  ok(R.itemStatus(its[5], stock) === 'da', '„Nur Einkaufsliste“-Artikel gilt als da');
  const e = R.eaten(rec, plan);
  ok(e.times === 2 && e.daysAgo === 3, 'Gegessen: 2× (Reste zählen nicht), zuletzt vor 3 Tagen');
  ok(R.eaten(rec2, plan).last === null && R.eatenLabel(R.eaten(rec2, plan)) === 'noch nie gegessen', 'Nur geplant zählt nicht als gegessen');
  ok(R.eatenLabel({ times: 5, daysAgo: 21 }) === '5× · zuletzt vor 3 Wochen', 'Label „vor 3 Wochen“');
  ok(R.fmtAmount(225) === '225' && R.fmtAmount(1.5) === '1½' && R.fmtAmount(0.25) === '¼', 'Mengen anzeigen (225, 1½, ¼)');
  ok(R.fmtAmount(0.1) === '0,1' && R.fmtAmount(null) === '', 'Kleine Mengen und ohne Menge');
  const tp = R.timeParts('Ofen vorheizen und ca. 12 Min backen, dann 20–25 Minuten ruhen, 1 Std ziehen.');
  ok(tp.filter(p => p.minutes).map(p => p.minutes).join() === '12,25,60', 'Zeiten erkennen: 12 Min, 20–25 Minuten (→25), 1 Std (→60)');
  ok(tp.map(p => p.text).join('') === 'Ofen vorheizen und ca. 12 Min backen, dann 20–25 Minuten ruhen, 1 Std ziehen.', 'Text bleibt beim Zerlegen vollständig');
  ok(R.timeParts('200 Minze').every(p => !p.minutes), '„Minze“ ist keine Zeit');
  ok(R.recipeList(data, { cookable: true }).map(x => x.r.id).join() === 'r1', 'Filter „jetzt kochbar“');
  ok(R.recipeList(data, { longAgo: true }).map(x => x.r.id).join() === 'r2', 'Filter „lange nicht gegessen“ (vor 3 Tagen gegessen fällt raus, nie gegessen bleibt)');
  ok(R.recipeList(data, { query: 'schüs' }).length === 1 && R.recipeList(data, { query: 'bwol' }).length === 0 && R.recipeList(data, { query: 'bowll' }).length === 1 && R.recipeList(data, { tags: ['vegan'] }).length === 1 && R.recipeList(data, { unreviewed: true }).map(x => x.r.id).join() === 'r1', 'Suche über Alias und mit Tippfehler, Tag-Filter, „ungeprüft“');

  // Speichern (Reihenfolge und Rückgängig in echtem Postgres: speichern.test.mjs)
  const steps = [{ id: 's1', recipe_id: 'r1', pos: 1, text: 'Kochen', kind: 'aktiv', tip: null }];
  const rowsOf = ids => ingredients.filter(i => ids.includes(i.id)).map(i => ({ ...i, options: options.filter(o => o.ingredient_id === i.id) }));
  const stateNow = { steps, ingredients, options };
  ok(R.planRecipeSave(rec, { fields: { name: 'Bowl' }, steps, ingredients: rowsOf(['g1', 'g2', 'g3', 'g4']) }, stateNow).length === 0, 'Nichts geändert → keine Buchung');
  const [r1, r2] = rowsOf(['g1', 'g2']);
  const ops = R.planRecipeSave(rec, { fields: { name: 'Bowl', servings: 3 }, steps: [...steps, { id: 's2', text: 'Anrichten' }],
    ingredients: [r2, { ...r1, step_id: 's2' }, { id: 'neu', step_id: 's2', options: [{ id: 'no', item_id: 'tofu', amount: 200, unit: 'g' }] }] }, stateNow);
  const kinds = ops.map(o => `${o.table}:${o.before ? (o.after ? 'upd' : 'del') : 'ins'}`);
  ok(kinds.join() === 'ingredient_option:del,ingredient_option:del,recipe_ingredient:del,recipe_ingredient:del,recipe:upd,recipe_step:ins,recipe_ingredient:upd,recipe_ingredient:ins,ingredient_option:ins',
    'Speichern bucht nur Geändertes, Löschen zuerst (' + kinds.join() + ')');
  ok(ops.find(o => o.after?.id === 'g1').after.pos === 2 && ops.find(o => o.after?.id === 'neu').after.pos === 3, 'Reihenfolge: nur verschobene Zeilen bekommen eine neue Position');
  const tidy = R.tidyOptions([{ id: 'x', role: 'extra', member_id: 'a' }, { id: 'y', role: 'geht_auch', member_id: 'a' }, { id: 'z', role: 'extra', member_id: 'b' }]);
  ok(tidy.map(o => o.id + ':' + o.role).join() === 'y:bevorzugt,x:extra,z:bevorzugt', 'Optionen: Bevorzugtes zuerst, je Person immer eins');
  const split = R.splitByPerson([{ id: 'x', item_id: 'tofu', role: 'bevorzugt' }], ['a', 'b']);
  ok(split.length === 2 && split[0].id === 'x' && split[1].id !== 'x' && R.splitByPerson(split, null).length === 1, 'Pro Person: Optionen verdoppeln und wieder zusammenlegen');

  // Slots: Pflicht, Rollen, Personen, Unterrezept
  const slot = (list, have, required = true) => R.availability({ id: 'p' }, { items: its, categories: cats, recipes: [{ id: 'teig', name: 'Teig' }], plan: [], variants: [], choices: [],
    stock: have.map((h, i) => ({ id: 'x' + i, item_id: h, packs: 1 })), ingredients: [{ id: 'k', recipe_id: 'p', name: 'Käse', required, per_person: list.some(o => o.member_id), pos: 0 }, { id: 'v', recipe_id: 'p', variant_id: 'v1', required: true, pos: 1 }, { id: 't', recipe_id: 'teig', required: true, pos: 0 }],
    options: [...list.map((o, i) => ({ id: 'k' + i, ingredient_id: 'k', role: 'bevorzugt', pos: i, ...o })), { id: 'ot', ingredient_id: 't', item_id: 'reis', role: 'bevorzugt', pos: 0 }] });
  const ab = [{ item_id: 'tofu' }, { item_id: 'hack', role: 'geht_auch' }, { item_id: 'reis', role: 'extra' }];
  ok(slot(ab, ['hack']).cookable && !slot(ab, ['reis']).cookable && slot(ab, ['reis']).missing[0].name === 'Käse' && R.missingNames(slot(ab, ['reis'])).join() === 'Tofu', 'Slot: Ersatz reicht, „nur Extra“ erfüllt ihn nie');
  ok(slot(ab, [], false).cookable, 'Nicht-Pflicht-Slot macht ein Gericht nie unkochbar; Zutaten von Varianten zählen nicht mit');
  const pp = [{ item_id: 'tofu', member_id: 'a' }, { item_id: 'hack', member_id: 'b' }];
  ok(!slot(pp, ['tofu']).cookable && slot(pp, ['tofu', 'hack']).cookable, 'Pro-Person-Slot muss für beide passen');
  ok(slot([{ recipe_id: 'teig' }], ['reis']).cookable && !slot([{ recipe_id: 'teig' }], []).cookable, 'Unterrezept zählt als da, wenn seine Zutaten da sind');
  ok(!slot([{ recipe_id: 'p' }], []).cookable, 'Unterrezept, das auf sich selbst zeigt, führt nicht in eine Endlosschleife');

  // Ampel: bevorzugt da / nur Ersatz / fast alle / fehlt
  const st = (list, have) => slot(list, have).list[0];
  ok(st(ab, ['tofu', 'hack']).status === 'da' && st(ab, ['hack']).status === 'ersatz' && st(ab, ['hack']).used.name === 'Hack' && st(ab, ['hack']).want.name === 'Tofu' && st(ab, ['reis']).status === 'fehlt', 'Ampel: da, Ersatz (Hack statt Tofu), „nur Extra“ = fehlt');
  ok(st([{ item_id: 'salz' }, { item_id: 'hack', role: 'geht_auch' }], ['hack']).status === 'knapp', 'Ampel: Bevorzugtes fast alle geht vor Ersatz');

  // Personen, Teigmenge, Varianten
  const pizza = { id: 'pz', name: 'Pizza', servings: 2 }, teig = { id: 'tg', name: 'Pizzateig', servings: 2, is_sub: true, base_amount: 480, base_unit: 'g' };
  const fam = { id: 'wb', name: 'Wrap & Bowl', servings: 2 };
  const pd = { items: its, stock, categories: cats, steps: [], recipes: [pizza, teig, fam, rec2],
    variants: [{ id: 'vg', recipe_id: 'wb', name: 'Greek', pos: 0 }, { id: 'vh', recipe_id: 'wb', name: 'Halloumi', pos: 1 }],
    choices: [{ id: 'c1', variant_id: 'vg', option_id: 'w2' }], fixed: [{ id: 'f', recipe_id: 'pz', active: true }],
    ingredients: [{ id: 'z1', recipe_id: 'pz', name: 'Teigling', per_person: true, required: true, pos: 0 }, { id: 'z2', recipe_id: 'tg', required: true, pos: 0 },
      { id: 'z3', recipe_id: 'wb', variant_id: 'vg', required: true, pos: 0 }, { id: 'z4', recipe_id: 'wb', variant_id: 'vh', required: true, pos: 0 }, { id: 'z5', recipe_id: 'r2', required: true, pos: 0 }],
    options: [{ id: 'd1', ingredient_id: 'z1', recipe_id: 'tg', amount: 300, unit: 'g', member_id: 'a', role: 'bevorzugt', pos: 0 }, { id: 'd2', ingredient_id: 'z1', recipe_id: 'tg', amount: 180, unit: 'g', member_id: 'b', role: 'bevorzugt', pos: 1 },
      { id: 'd3', ingredient_id: 'z2', item_id: 'reis', amount: 300, unit: 'g', role: 'bevorzugt', pos: 0 }, { id: 'd4', ingredient_id: 'z3', item_id: 'reis', role: 'bevorzugt', pos: 0 },
      { id: 'd5', ingredient_id: 'z4', item_id: 'tofu', role: 'bevorzugt', pos: 0 }, { id: 'd6', ingredient_id: 'z5', item_id: 'reis', role: 'bevorzugt', pos: 0 }],
    plan: [['pz', 7, null], ['pz', 14, null], ['pz', 90, null], ['wb', 3, 'vg'], ['wb', 60, 'vh'], ['r2', 5, null]].map(([id, d, v]) => ({ recipe_id: id, variant_id: v, status: 'gegessen', kind: 'kochen', date: addDays(T, -d) })) };
  const sub = people => R.subRecipes(R.availability(pizza, pd, { people }).list, pd)[0];
  ok(sub(null).amount === 480 && sub(null).factor === 1 && sub(['a']).amount === 300 && sub(['a']).factor === 0.625, 'Pizzateig: beide 480 g, nur eine Person 300 g');
  const fa = R.familyAvailability(fam, pd);
  ok(fa.cookable && fa.variants.map(v => v.name).join() === 'Greek', 'Familie ohne Basiszutaten ist kochbar, wenn eine Variante kochbar ist');
  ok(R.eaten(fam, pd.plan).times === 2 && R.eatenLabel(R.eaten(fam, pd.plan), R.lastVariant(fam, pd)) === '2× · zuletzt: Greek (vor 3 Tagen)', 'Zählung der Familie mit letzter Variante');
  const la = R.recipeList(pd, { longAgo: true });
  ok(la.map(x => x.r.id).join() === 'wb' && la[0].long.variant.name === 'Halloumi', '„Lange nicht gegessen“ schaut auf Varianten, Fixtermin-Pizza und Unterrezept fehlen');
  ok(R.recipeList(pd).map(x => x.r.id).join() === 'wb,r2,pz', 'Fixtermin-Pizza steht trotz 3× nicht oben, Pizzateig nicht in der Liste');
  ok(R.recipeList(pd, { subs: true }).map(x => x.r.id).join() === 'tg' && R.recipeList(pd, { query: 'halloumi' })[0].r.id === 'wb', 'Filter „Unterrezepte“; Suche findet Variantennamen');
  // Vorauswahl der Variante macht „geht auch“ zum Bevorzugten
  const pick = { ...pd, ingredients: [{ id: 'w', recipe_id: 'wb', name: 'Serviert als', required: true, pos: 0 }], options: [{ id: 'w1', ingredient_id: 'w', item_id: 'tofu', role: 'bevorzugt', pos: 0 }, { id: 'w2', ingredient_id: 'w', item_id: 'hack', role: 'geht_auch', pos: 1 }] };
  ok(R.availability(fam, pick).list[0].status === 'ersatz' && R.availability(fam, pick, { variant: pd.variants[0] }).list[0].status === 'da', 'Variante wählt eine Option vor');
  // Sorten als Unterrezepte: „Reis“ ist da, Tofu fehlt
  const sorts = { ...pd, recipes: [fam, { id: 'pk', name: 'Pancakes', servings: 2 }, { id: 'wf', name: 'Waffeln', servings: 2 }], choices: [{ id: 'c', variant_id: 'vg', option_id: 'k2' }],
    ingredients: [{ id: 't', recipe_id: 'wb', name: 'Teig', required: true, pos: 0 }, { id: 'p1', recipe_id: 'pk', required: true, pos: 0 }, { id: 'p2', recipe_id: 'wf', required: true, pos: 0 }],
    options: [{ id: 'k1', ingredient_id: 't', recipe_id: 'pk', role: 'bevorzugt', pos: 0 }, { id: 'k2', ingredient_id: 't', recipe_id: 'wf', role: 'bevorzugt', pos: 1 }, { id: 'k3', ingredient_id: 'p1', item_id: 'reis', role: 'bevorzugt', pos: 0 }, { id: 'k4', ingredient_id: 'p2', item_id: 'tofu', role: 'bevorzugt', pos: 0 }] };
  const wf = R.availability(fam, sorts, { variant: pd.variants[0] }).list;
  ok(wf[0].status === 'fehlt' && R.subRecipes(wf, sorts).map(x => x.recipe.name).join() === 'Waffeln', 'Gewählte Sorte bleibt gewählt, auch wenn Zutaten fehlen (keine Pancakes statt Waffeln)');
}

if (failed) { console.log(`\n${failed} Prüfung(en) fehlgeschlagen`); process.exit(1); }
console.log('\nLogik-Test bestanden');
