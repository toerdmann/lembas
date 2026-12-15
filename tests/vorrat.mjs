// LEMBAS – Browser-Test Vorrat (M2): Ablaufliste, Schnelleingabe mit unscharfer Suche, +/−, Datums-Chips,
// neuer Artikel inline, Basics-Chips → Einkaufsliste, Rückgängig, Artikel-Sheet (½, Einfrieren), Filter, Realtime.
import { start, makeCheck } from './harness.mjs';

const t = makeCheck();
const { ok } = t;
const pad = n => String(n).padStart(2, '0');
const day = n => { const d = new Date(); d.setDate(d.getDate() + n); return `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}`; };

const C = { prot: 'c-prot', gem: 'c-gem', nud: 'c-nud', drink: 'c-drink', gew: 'c-gew', tk: 'c-tk', haus: 'c-haus', kons: 'c-kons' };
const fixtures = {
  category: [
    { id: C.gem, name: 'Gemüse', emoji: '🥦', sort: 20 }, { id: C.prot, name: 'Protein', emoji: '🌱', sort: 50 },
    { id: C.drink, name: 'Pflanzendrinks', emoji: '🥛', sort: 60 }, { id: C.nud, name: 'Nudeln & Getreide', emoji: '🍝', sort: 70 },
    { id: C.kons, name: 'Konserven & Vorrat', emoji: '🥫', sort: 80 }, { id: C.gew, name: 'Gewürze & Basics', emoji: '🧂', sort: 90 },
    { id: C.tk, name: 'TK', emoji: '❄️', sort: 100 }, { id: C.haus, name: 'Haushalt/Non-Food', emoji: '🧻', sort: 140 }],
  item: [
    { id: 'i-tofu', name: 'Räuchertofu', aliases: ['Tofu geräuchert'], category_id: C.prot, emoji: '🟫', location: 'kuehlschrank', tracking: 'frisch', shelf_life_days: 21, archived: false },
    { id: 'i-paprika', name: 'Paprika', aliases: [], category_id: C.gem, emoji: '🫑', location: 'kuehlschrank', tracking: 'frisch', shelf_life_days: 7, count_unit: 'stueck', archived: false },
    { id: 'i-rucola', name: 'Rucola', aliases: ['Rauke'], category_id: C.gem, emoji: '🥬', location: 'kuehlschrank', tracking: 'frisch', shelf_life_days: 3, archived: false },
    { id: 'i-nudeln', name: 'Nudeln', aliases: ['Pasta'], category_id: C.nud, emoji: '🍝', location: 'vorrat', tracking: 'vorrat', archived: false },
    { id: 'i-salz', name: 'Salz', aliases: [], category_id: C.gew, emoji: '🧂', location: 'vorrat', tracking: 'basic', basic_status: 'ok', archived: false },
    { id: 'i-pulver', name: 'Paprikapulver', aliases: [], category_id: C.gew, emoji: '🌶️', location: 'vorrat', tracking: 'basic', basic_status: 'ok', archived: false },
    { id: 'i-tkpizza', name: 'TK-Pizza', aliases: [], category_id: C.tk, emoji: '🍕', location: 'tk', tracking: 'vorrat', archived: false },
    { id: 'i-tuecher', name: 'Küchentücher', aliases: [], category_id: C.haus, emoji: '🧻', location: 'vorrat', tracking: 'nicht_tracken', archived: false }],
  stock: [
    { id: 's-paprika', item_id: 'i-paprika', packs: 1, expires_on: day(1), frozen: false, days_left_at_freeze: null },
    { id: 's-rucola', item_id: 'i-rucola', packs: 1, expires_on: day(3), frozen: false, days_left_at_freeze: null },
    { id: 's-nudeln', item_id: 'i-nudeln', packs: 2, expires_on: null, frozen: false, days_left_at_freeze: null },
    { id: 's-tkpizza', item_id: 'i-tkpizza', packs: 1, expires_on: null, frozen: false, days_left_at_freeze: null }]
};

const h = await start({ fixtures });
const { page, db } = h;
const row = (id, scope = '#stockList') => page.locator(`${scope} li.item-row[data-item="${id}"]`);
const count = (id, scope) => row(id, scope).locator('.count').textContent();
const until = (fn, msg) => page.waitForFunction(fn, null, { timeout: 5000 }).then(() => true, () => { console.log('  (Timeout: ' + msg + ')'); return false; });
const waitDb = async (fn, msg) => { for (let i = 0; i < 50; i++) { if (fn()) return true; await page.waitForTimeout(100); } console.log('  (Timeout: ' + msg + ')'); return false; };

await h.login();
await page.waitForSelector('#sec-expiring');

/* ---------- Ablaufliste ---------- */
const order = await page.locator('#sec-expiring li.item-row').evaluateAll(ls => ls.map(l => l.dataset.item));
ok(order.join() === 'i-paprika,i-rucola', 'Läuft ab: sortiert nach Ablaufdatum (Paprika morgen, Rucola in 3 Tagen)');
ok(await row('i-paprika').locator('.item-sub.urgent').count() === 1 && (await row('i-paprika').locator('.item-sub').textContent()) === 'läuft morgen ab', 'Paprika: rot „läuft morgen ab“');
ok(await row('i-rucola').locator('.item-sub.soon').count() === 1, 'Rucola: bernstein (≤ 3 Tage)');
ok(await count('i-nudeln') === '2' && await page.locator('#sec-rest li[data-item="i-nudeln"]').count() === 1, 'Nudeln: 2 Packungen unter „Ohne Ablaufdatum“');
ok(await page.locator('#sec-basics .basic-pill').count() === 2, 'Basics als Chips');
await h.shot('m2-1-vorrat');

/* ---------- Filter ---------- */
await page.locator('.filters [aria-label=Lagerort] button', { hasText: 'TK' }).click();
ok(await page.locator('#stockList li.item-row').count() === 1 && await row('i-tkpizza').count() === 1, 'Filter TK: nur TK-Pizza');
await page.locator('.filters [aria-label=Lagerort] button', { hasText: 'Alle' }).click();

/* ---------- Schnelleingabe: unscharfe Suche, +, Datums-Chips ---------- */
await page.fill('#q', 'räuch');
await page.waitForSelector('#hits');
ok(await page.locator('#clearQ').isVisible(), 'Mit Text im Suchfeld erscheint das ×');
ok(await row('i-tofu', '#hits').count() === 1, '„räuch“ findet Räuchertofu');
await page.fill('#q', 'geraeuchert');
ok(await until(() => document.querySelector('#hits li[data-item="i-tofu"]'), 'Alias'), 'Alias-Suche „geraeuchert“ findet Räuchertofu');
await row('i-tofu', '#hits').locator('button.plus').click();
ok(await waitDb(() => db.stock.some(s => s.item_id === 'i-tofu' && s.expires_on === day(21)), 'Tofu-Charge'), '+1 Räuchertofu: Charge mit Standard-Haltbarkeit (21 Tage)');
ok(await until(() => document.querySelector('#dateChips'), 'Datums-Chips'), 'Nach + erscheinen die Datums-Chips');
await h.shot('m2-2-datumschips');
await page.locator('#dateChips button', { hasText: '+1 W' }).click();
ok(await waitDb(() => db.stock.find(s => s.item_id === 'i-tofu')?.expires_on === day(7), 'Datum'), 'Chip „+1 W“ setzt das Ablaufdatum auf heute + 7');
ok(await waitDb(() => db.event_log.length >= 2 && db.event_log.every(e => e.batch_id && e.payload?.ops?.length), 'Protokoll'), 'Jede Buchung steht im Protokoll (event_log)');

/* ---------- Unbekannter Begriff → inline anlegen ---------- */
await page.fill('#q', 'hafermilch');
await page.click('#createBtn');
ok(await page.locator('#newCat').inputValue() === C.drink, 'Vorschlag für „Hafermilch“: Pflanzendrinks');
ok(await page.locator('.create-form .chip.on').textContent() === 'Vorrat', 'Vorschlag Tracking: Vorrat');
await h.shot('m2-3-neu');
await page.click('#createGo');
ok(await waitDb(() => db.item.some(i => i.name === 'Hafermilch' && i.category_id === C.drink) && db.stock.some(s => db.item.find(i => i.id === s.item_id)?.name === 'Hafermilch'), 'Hafermilch'),
  'Hafermilch angelegt und 1 Packung eingebucht');
ok(await page.inputValue('#q') === '' && await page.locator('#clearQ').isHidden(), 'Suchfeld ist danach wieder leer, × verschwindet');

/* ---------- Basics: 1× fast alle, 2× leer → Einkaufsliste ---------- */
await page.locator('#sec-basics [data-item="i-salz"]').click();
ok(await waitDb(() => db.item.find(i => i.id === 'i-salz').basic_status === 'fast_alle' && db.shopping_item.some(s => s.item_id === 'i-salz' && s.source === 'fast_alle'), 'Salz'),
  'Salz 1× getippt: fast alle + Einkaufsliste');
await page.locator('#sec-basics [data-item="i-pulver"]').click();
await page.locator('#sec-basics [data-item="i-pulver"]').click();
ok(await waitDb(() => db.item.find(i => i.id === 'i-pulver').basic_status === 'leer' && db.shopping_item.filter(s => s.item_id === 'i-pulver').length === 1
  && db.shopping_item.find(s => s.item_id === 'i-pulver').source === 'leer', 'Paprikapulver'), 'Paprikapulver schnell 2× getippt: leer, genau eine Einkaufszeile');
ok(await until(() => document.querySelector('#sec-basics [data-item="i-pulver"]')?.classList.contains('leer'), 'Chip leer'), 'Chip zeigt „leer“');
await h.shot('m2-4-basics');

/* ---------- Nicht tracken → Einkaufsliste ---------- */
await page.fill('#q', 'küchentü');
await page.locator('#hits li[data-item="i-tuecher"] button', { hasText: 'Auf die Liste' }).click();
ok(await waitDb(() => db.shopping_item.some(s => s.item_id === 'i-tuecher' && s.source === 'manuell'), 'Küchentücher'), 'Küchentücher (nur Liste) → Einkaufsliste');
await page.fill('#q', '');

/* ---------- − und Rückgängig ---------- */
await row('i-nudeln').locator('button.round:not(.plus)').click();
ok(await waitDb(() => db.stock.find(s => s.id === 's-nudeln')?.packs === 1, 'Nudeln −1'), 'Nudeln −1 → 1 Packung');
await page.locator('#toast .toast-action').click();
ok(await waitDb(() => db.stock.find(s => s.id === 's-nudeln')?.packs === 2, 'Rückgängig'), 'Rückgängig → wieder 2 Packungen');
ok(await until(() => document.querySelector('#stockList li[data-item="i-nudeln"] .count')?.textContent === '2', 'Anzeige 2'), 'Anzeige zeigt wieder 2');
ok(await waitDb(() => db.event_log.some(e => e.undone_at), 'undone'), 'Protokoll: rückgängig gemachte Buchung ist markiert');
await row('i-rucola').locator('button.round:not(.plus)').click();
ok(await waitDb(() => !db.stock.some(s => s.id === 's-rucola'), 'Rucola weg'), 'Rucola −1 → Charge gelöscht');
await page.locator('#toast .toast-action').click();
ok(await waitDb(() => db.stock.some(s => s.id === 's-rucola' && s.expires_on === day(3)), 'Rucola zurück'), 'Rückgängig stellt die gelöschte Charge mit Datum wieder her');

/* ---------- Artikel-Sheet: ½, Einfrieren, Auftauen ---------- */
await row('i-paprika').locator('.item-main').click();
await page.waitForSelector('#itemSheet[open]');
await page.locator('#batches .round.plus').click();
ok(await waitDb(() => db.stock.find(s => s.id === 's-paprika')?.packs === 1.5, 'Paprika 1,5'), 'Sheet: +½ → 1,5 Packungen');
ok(await until(() => document.querySelector('#batches .count')?.textContent === '1½', 'Anzeige 1½'), 'Anzeige „1½“');
await page.locator('#batches button', { hasText: 'Einfrieren' }).click();
ok(await waitDb(() => { const s = db.stock.find(s => s.id === 's-paprika'); return s.frozen && s.days_left_at_freeze === 1 && s.expires_on === null; }, 'Einfrieren'),
  'Einfrieren: Resttage (1) gemerkt, Ablauf pausiert');
await h.shot('m2-5-sheet');
await page.locator('#batches button', { hasText: 'Auftauen' }).click();
ok(await waitDb(() => { const s = db.stock.find(s => s.id === 's-paprika'); return !s.frozen && s.expires_on === day(1); }, 'Auftauen'), 'Auftauen: Ablauf = heute + 1');
// Katalog bearbeiten
await page.locator('#itemSheet summary').click();
await page.locator('#itemSheet input[aria-label="Aliase"]').fill('Spitzpaprika, Peperoni');
await page.locator('#itemSheet button[type=submit]').click();
ok(await waitDb(() => JSON.stringify(db.item.find(i => i.id === 'i-paprika').aliases) === '["Spitzpaprika","Peperoni"]', 'Aliase'), 'Sheet: Aliase gespeichert');
// Bei offenem Formular: + Packung muss sofort sichtbar werden, Eingaben bleiben stehen
ok(await page.locator('#addBatch').textContent() === '+ Stück', 'Paprika zählt in Stück: Knopf „+ Stück“');
await page.locator('#itemSheet summary').click();
await page.locator('#itemSheet input[aria-label="Name"]').fill('Paprika rot');
await page.click('#addBatch');
ok(await until(() => /Im Vorrat: 2½ Stück/.test(document.querySelector('#itemSheet .section-title')?.textContent), 'Sheet live'), 'Sheet: „+ Stück“ bei offenem Bearbeiten sofort sichtbar (2½ Stück)');
ok(await page.locator('#itemSheet details').getAttribute('open') !== null && await page.locator('#itemSheet input[aria-label="Name"]').inputValue() === 'Paprika rot',
  'Sheet: Bearbeiten bleibt offen, Eingabe bleibt stehen');
await page.keyboard.press('Escape');
await page.waitForSelector('#itemSheet', { state: 'detached' });
ok(db.item.find(i => i.id === 'i-paprika').name === 'Paprika', 'Ungespeicherte Eingabe wird beim Schließen verworfen');
await page.fill('#q', 'peperon');
ok(await until(() => document.querySelector('#hits li[data-item="i-paprika"]'), 'neuer Alias'), 'Neuer Alias ist sofort suchbar');
await page.click('#clearQ');
ok(await page.inputValue('#q') === '' && await page.locator('#clearQ').isHidden() && await page.locator('#stockList').isVisible()
  && await page.evaluate(() => document.activeElement?.id === 'q'), '× leert die Suche, Liste wieder da, Fokus bleibt im Feld');

/* ---------- Realtime: Sarah bucht auf ihrem Handy ---------- */
h.remote('stock', 'INSERT', { id: 's-sarah', item_id: 'i-tofu', packs: 1, expires_on: day(2), frozen: false, days_left_at_freeze: null });
ok(await until(() => document.querySelector('#stockList li[data-item="i-tofu"] .count')?.textContent === '2', 'Realtime'), 'Realtime: Sarahs Packung Tofu erscheint ohne Neuladen');
ok((await row('i-tofu').locator('.item-sub').textContent()) === 'noch 2 Tage', 'Tofu zeigt jetzt die früheste Charge (noch 2 Tage)');
h.remote('stock', 'DELETE', { id: 's-sarah' });
ok(await until(() => document.querySelector('#stockList li[data-item="i-tofu"] .count')?.textContent === '1', 'Realtime delete'), 'Realtime: Löschen kommt auch an');

ok(!/\bnull\b|undefined|NaN/.test(await page.locator('#view').innerText()), 'Kein „null“/„undefined“ im sichtbaren Text');

/* ---------- Katalog unter Mehr ---------- */
await h.openTab('mehr', 'Mehr');
ok((await page.locator('#view').textContent()).includes('9 Artikel in 8 Kategorien'), 'Mehr: Katalog-Karte zählt Artikel und Kategorien');
await page.click('#catalogBtn');
await page.waitForFunction(() => document.querySelector('#viewTitle').textContent === 'Katalog');
ok(await page.locator('#tabbar button[data-tab="mehr"]').getAttribute('aria-current') === 'page', 'Katalog: Tab „Mehr“ bleibt markiert');
ok(await page.locator('[data-cat="c-prot"] li[data-item="i-tofu"]').count() === 1 && await page.locator('[data-cat="c-gew"] li.item-row').count() === 2,
  'Katalog: nach Kategorie gruppiert (Protein: Räuchertofu, Gewürze: 2 Basics), auch ohne Vorrat');
await h.shot('m2-6-katalog');
await page.fill('#katQ', 'kuechen');
ok(await page.locator('#katList li.item-row').count() === 1, 'Katalog-Filter findet „Küchentücher“ über „kuechen“');
await page.fill('#katQ', '');
await page.locator('li[data-item="i-nudeln"] .item-main').click();
await page.waitForSelector('#itemSheet[open]');
await page.locator('#itemSheet summary').click();
await page.locator('#itemSheet select[aria-label="Zählen in"]').selectOption('dose');
await page.locator('#itemSheet button[type=submit]').click();
ok(await waitDb(() => db.item.find(i => i.id === 'i-nudeln').count_unit === 'dose', 'Zählwort'), 'Zählwort im Sheet umstellbar (Nudeln → Dose)');
ok(await until(() => document.querySelector('#addBatch')?.textContent === '+ Dose' && /2 Dosen/.test(document.querySelector('#itemSheet .section-title').textContent), 'Dosen'),
  'Sheet zeigt danach „+ Dose“ und „2 Dosen“');
await page.keyboard.press('Escape');
ok(await until(() => document.querySelector('li[data-item="i-nudeln"] .item-sub')?.textContent.includes('in Dosen'), 'Katalogzeile'), 'Katalogzeile zeigt „in Dosen“');
await page.click('a.back');
await page.waitForFunction(() => document.querySelector('#viewTitle').textContent === 'Mehr');
ok(true, '„‹ Mehr“ führt zurück');
const errs = h.errors.filter(e => !/WebSocket/.test(e));
ok(errs.length === 0, 'Keine Konsolenfehler' + (errs.length ? ': ' + errs.join(' | ') : ''));
await h.close();
if (t.failed) { console.log(`\n${t.failed} Prüfung(en) fehlgeschlagen`); process.exit(1); }
console.log('\nVorrat-Test bestanden');
