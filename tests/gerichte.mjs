// LEMBAS – Browser-Test Gerichte (M3): Liste + Filter, Detail mit Portionen, „ungeprüft“ bestätigen,
// Kochmodus (Schritte, Zutaten pro Schritt, Timer, Basics-Chips), Editor (Schritt/Zutat/neuer Artikel, Slots, Varianten, Unterrezepte), neues Gericht, archivieren.
import { start, makeCheck } from './harness.mjs';

const t = makeCheck();
const { ok } = t;
const pad = n => String(n).padStart(2, '0');
const day = n => { const d = new Date(); d.setDate(d.getDate() + n); return `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}`; };

const fixtures = {
  category: [{ id: 'c-prot', name: 'Protein', emoji: '🌱', sort: 50 }, { id: 'c-gem', name: 'Gemüse', emoji: '🥦', sort: 20 },
    { id: 'c-gew', name: 'Gewürze & Basics', emoji: '🧂', sort: 90 }, { id: 'c-brot', name: 'Brot & Backwaren', emoji: '🥖', sort: 30 },
    { id: 'c-kons', name: 'Konserven & Vorrat', emoji: '🥫', sort: 80 }],
  item: [
    { id: 'i-teig', name: 'Pizzateig', aliases: [], category_id: 'c-brot', emoji: '🍕', location: 'kuehlschrank', tracking: 'frisch', shelf_life_days: 14, archived: false },
    { id: 'i-tom', name: 'Passierte Tomaten', aliases: [], category_id: 'c-kons', emoji: '🥫', location: 'vorrat', tracking: 'vorrat', archived: false },
    { id: 'i-oregano', name: 'Oregano', aliases: [], category_id: 'c-gew', emoji: '🌿', location: 'vorrat', tracking: 'basic', basic_status: 'ok', archived: false },
    { id: 'i-tofu', name: 'Tofu', aliases: [], category_id: 'c-prot', emoji: '⬜', location: 'kuehlschrank', tracking: 'frisch', shelf_life_days: 14, archived: false },
    { id: 'i-lauch', name: 'Lauch', aliases: [], category_id: 'c-gem', emoji: '🥬', location: 'kuehlschrank', tracking: 'frisch', shelf_life_days: 10, archived: false }],
  stock: [
    { id: 's1', item_id: 'i-teig', packs: 1, expires_on: day(5), frozen: false, days_left_at_freeze: null },
    { id: 's2', item_id: 'i-tom', packs: 2, expires_on: null, frozen: false, days_left_at_freeze: null }],
  recipe: [
    { id: 'r-pizza', name: 'Pizza', aliases: [], tags: ['vegetarisch'], cuisine: 'Mediterran', servings: 2, minutes: 40, note: 'Entwurf', reviewed: false, archived: false },
    { id: 'r-suppe', name: 'Lauchsuppe', aliases: [], tags: ['resteauglich'], cuisine: null, servings: 2, minutes: null, note: null, reviewed: true, archived: false },
    { id: 'r-moussaka', name: 'Moussaka', aliases: [], tags: ['Wunschliste'], cuisine: 'Mediterran', servings: 2, minutes: null, note: 'Quelle: https://www.example.com/rezepte/' + '3274371486501413'.repeat(6) + '.html', reviewed: false, archived: false }],
  recipe_step: [
    { id: 'st1', recipe_id: 'r-pizza', pos: 1, text: 'Teig ausrollen und mit Tomaten bestreichen.' },
    { id: 'st2', recipe_id: 'r-pizza', pos: 2, text: 'Mit Oregano würzen und ca. 12 Min backen.' }],
  recipe_ingredient: [
    { id: 'g1', recipe_id: 'r-pizza', item_id: 'i-teig', category_id: null, amount: 1, unit: 'Packung', optional: false, step_id: 'st1', pos: 0, note: null },
    { id: 'g2', recipe_id: 'r-pizza', item_id: 'i-tom', category_id: null, amount: 200, unit: 'g', optional: false, step_id: 'st1', pos: 1, note: null },
    { id: 'g3', recipe_id: 'r-pizza', item_id: 'i-oregano', category_id: null, amount: 1, unit: 'TL', optional: false, step_id: 'st2', pos: 2, note: null },
    { id: 'g4', recipe_id: 'r-suppe', item_id: 'i-lauch', category_id: null, amount: 2, unit: 'Stk', optional: false, step_id: null, pos: 0, note: null },
    { id: 'g5', recipe_id: 'r-suppe', item_id: null, category_id: 'c-prot', amount: null, unit: null, optional: false, step_id: null, pos: 1, note: null }],
  plan_entry: [
    ...[60, 30, 9].map((d, i) => ({ id: 'p' + i, date: day(-d), meal: 'abend', kind: 'kochen', recipe_id: 'r-pizza', status: 'gegessen', source: 'historie', deviations: {} })),
    { id: 'p9', date: day(-45), meal: 'abend', kind: 'kochen', recipe_id: 'r-suppe', status: 'gegessen', source: 'historie', deviations: {} }]
};

// Zutaten stehen oben kurz als eine Zeile; in der Datenbank sind es Zeile + Option
fixtures.ingredient_option = fixtures.recipe_ingredient.map(({ id, item_id, category_id, amount, unit }) => ({ id: 'o-' + id, ingredient_id: id, item_id, category_id, recipe_id: null, amount, unit, role: 'bevorzugt', member_id: null, hint: null, pos: 0 }));
fixtures.recipe_ingredient = fixtures.recipe_ingredient.map(({ id, recipe_id, optional, step_id, pos, note }) => ({ id, recipe_id, step_id, pos, note, required: !optional, name: null, per_person: false, variant_id: null }));

const h = await start({ fixtures });
const { page, db } = h;
const until = (fn, msg, arg) => page.waitForFunction(fn, arg, { timeout: 5000 }).then(() => true, () => { console.log('  (Timeout: ' + msg + ')'); return false; });
const waitDb = async (fn, msg) => { for (let i = 0; i < 50; i++) { if (fn()) return true; await page.waitForTimeout(100); } console.log('  (Timeout: ' + msg + ')'); return false; };
const ids = () => page.locator('#recipeList li[data-recipe]').evaluateAll(ls => ls.map(l => l.dataset.recipe).join());

await h.login();
await page.waitForSelector('#app:not([hidden])');
await h.openTab('kochen', 'Kochen');
await page.waitForSelector('#recipeList li[data-recipe]');

/* ---------- Liste und Filter ---------- */
ok(await ids() === 'r-pizza,r-suppe,r-moussaka', 'Liste: am häufigsten Gegessenes zuerst (Pizza 3×, Suppe 1×, Moussaka nie)');
const pizzaRow = page.locator('li[data-recipe="r-pizza"]');
ok((await pizzaRow.textContent()).includes('3× · zuletzt vor 9 Tagen') && await pizzaRow.locator('.badge.ok').count() === 1 && await pizzaRow.locator('.badge.draft').count() === 1,
  'Pizza: „3× · zuletzt vor 9 Tagen“, kochbar, ungeprüft');
ok((await page.locator('li[data-recipe="r-suppe"] .badge.miss').textContent()) === 'fehlt: Lauch, Protein', 'Lauchsuppe: „fehlt: Lauch, Protein“ (Kategorie-Slot ohne Vorrat)');
await h.shot('m3-1-liste');
await page.click('#fCookable');
ok(await ids() === 'r-pizza', 'Filter „Jetzt kochbar“: nur Pizza');
await page.click('#fCookable');
await page.click('#fLongAgo');
ok(await ids() === 'r-suppe,r-moussaka', 'Filter „Lange nicht gegessen“: Suppe (vor 45 Tagen), dann nie Gegessenes');
await page.click('#fLongAgo');
await page.locator('#recipeFilters button', { hasText: 'resteauglich' }).click();
ok(await ids() === 'r-suppe', 'Tag-Filter „resteauglich“');
await page.locator('#recipeFilters button', { hasText: 'resteauglich' }).click();
await page.fill('#rq', 'mousaka');
ok(await until(() => [...document.querySelectorAll('#recipeList li[data-recipe]')].map(l => l.dataset.recipe).join() === 'r-moussaka', 'Suche'), 'Suche mit Tippfehler „mousaka“ findet Moussaka');
await page.click('#rqClear');

/* ---------- Detail mit leeren Teilen und langem Link ---------- */
await page.locator('li[data-recipe="r-suppe"] a').click();
await page.waitForSelector('#ingredients');
ok(!/\bnull\b|undefined/.test(await page.locator('#view').innerText()), 'Geprüftes Gericht ohne Schritte und Notiz: kein „null“ im Text');
await page.goBack();
await page.locator('li[data-recipe="r-moussaka"] a').click();
await page.waitForSelector('.note');
ok(await page.evaluate(() => document.documentElement.scrollWidth <= screen.width), 'Langer Link in der Notiz bricht um, Seite bleibt so breit wie das iPhone');
await h.shot('m3-5-langer-link');
await page.goBack();
await page.waitForSelector('#recipeList li[data-recipe]');

/* ---------- Detail ---------- */
await pizzaRow.locator('a').click();
await page.waitForSelector('#ingredients');
ok(await page.locator('#viewTitle').textContent() === 'Pizza' && await page.locator('#draftNote').isVisible(), 'Detail: Titel „Pizza“, Hinweis „ungeprüft“');
ok(await page.locator('#ingredients .dot.da').count() === 3, 'Alle drei Zutaten als „da“ markiert');
await page.locator('[aria-label="Eine Portion mehr"]').click();
ok(await until(() => document.querySelector('#portions').textContent === '3' && [...document.querySelectorAll('#ingredients .ing-amount')].map(e => e.textContent).join('|') === '1½ Packung|300 g|1½ TL', 'Portionen'),
  'Portionen 3: Mengen skaliert (1½ Packung, 300 g, 1½ TL)');
ok(await page.locator('.steps strong').textContent() === '12 Min', 'Zeiten in den Schritten fett');
await h.shot('m3-2-detail');
await page.click('#markReviewed');
ok(await waitDb(() => db.recipe.find(r => r.id === 'r-pizza').reviewed === true, 'geprüft'), '„Passt so“ → Rezept geprüft');
ok(await until(() => !document.querySelector('#draftNote'), 'Hinweis weg'), 'Hinweis „ungeprüft“ verschwindet');

/* ---------- Kochmodus ---------- */
await page.click('#startCooking');
await page.waitForSelector('#cookScreen');
ok(await page.locator('#tabbar').isHidden() && await page.locator('#viewTitle').isHidden(), 'Kochmodus im Vollbild (ohne Titel und Tab-Leiste)');
ok((await page.locator('#cookScreen').textContent()).includes('Alles bereit?') && await page.locator('#cookScreen .ing').count() === 3 && (await page.locator('#cookScreen').textContent()).includes('3 Portionen'),
  'Start: alle Zutaten für 3 Portionen');
await page.click('#nextStep');
ok((await page.locator('#cookScreen').textContent()).includes('Schritt 1 von 2') && await page.locator('#stepIngredients .ing').count() === 2, 'Schritt 1: nur Teig und Tomaten');
await page.keyboard.press('ArrowRight');
ok(await until(() => document.querySelector('#cookScreen').textContent.includes('Schritt 2 von 2'), 'Pfeiltaste'), 'Pfeiltaste blättert weiter');
ok(await page.locator('#stepIngredients .ing').count() === 1 && await page.locator('#stepText button.time').textContent() === '⏱ 12 Min', 'Schritt 2: Oregano, Zeit „12 Min“ als Knopf');
await page.click('#stepText button.time');
ok(await until(() => /^1[12]:\d\d$/.test(document.querySelector('#timers .timer-left')?.textContent || ''), 'Timer'), 'Tipp auf „12 Min“ startet den Timer');
await h.shot('m3-3-kochmodus');
await page.locator('#lowChips [data-item="i-oregano"]').click();
ok(await waitDb(() => db.item.find(i => i.id === 'i-oregano').basic_status === 'fast_alle' && db.shopping_item.some(s => s.item_id === 'i-oregano'), 'Oregano'), 'Basics-Chip im Schritt: Oregano fast alle → Einkaufsliste');
await page.click('#nextStep');
ok((await page.locator('#cookScreen').textContent()).includes('Guten Appetit') && await page.locator('#closeCooking').isVisible(), 'Letzter Screen: Guten Appetit + Schließen');
await page.locator('#lowChips [data-item="i-tom"]').click();
ok(await waitDb(() => db.shopping_item.some(s => s.item_id === 'i-tom' && s.source === 'fast_alle'), 'Tomaten'), 'Vorratsartikel „fast alle“ → Einkaufsliste');
ok(await until(() => document.querySelector('#lowChips [data-item="i-tom"]')?.disabled, 'Chip'), 'Chip zeigt danach „auf der Liste“');
await page.click('#prevStep');
ok(await page.locator('#timers .timer').count() === 1, 'Timer läuft beim Blättern weiter');
await page.locator('#timers button').click();
ok(await page.locator('#timers').isHidden(), 'Timer lässt sich beenden');
await page.click('#nextStep');
await page.click('#closeCooking');
await page.waitForSelector('#ingredients');
ok(await page.locator('#tabbar').isVisible(), 'Schließen → zurück zum Gericht, Tab-Leiste wieder da');

/* ---------- Bearbeiten: Schritt, Zutat aus neuem Artikel ---------- */
await page.click('#editRecipe');
await page.waitForSelector('#rName');
await page.click('#addStep');
await page.locator('#rSteps textarea').nth(2).fill('Mit Basilikum belegen.');
await page.fill('#ingQ', 'basilikum');
await page.click('#ingCreate');
const neueZutat = page.locator('#rIngredients li.ing-edit').last();
await neueZutat.locator('.new-item input[aria-label="Emoji"]').fill('🌿');
await neueZutat.locator('select[aria-label="Kategorie"]').selectOption({ label: '🥫 Konserven & Vorrat' });
ok(await neueZutat.locator('.new-item input[aria-label="Emoji"]').inputValue() === '🌿', 'Neuer Artikel: eigenes Emoji bleibt beim Wechsel der Kategorie');
await neueZutat.locator('.new-item input[type=checkbox]').check();
await page.locator('#rIngredients li.ing-edit').last().locator('input[aria-label="Menge"]').fill('0,5');
await page.locator('#rIngredients li.ing-edit').last().locator('input[aria-label="Einheit"]').fill('Bund');
await page.locator('#rIngredients li.ing-edit').last().locator('select[aria-label="Schritt"]').selectOption({ label: 'Schritt 3' });
await page.locator('#rSteps li').nth(0).locator('button', { hasText: '↓' }).click();
await h.shot('m3-4-editor');
await page.click('#saveRecipe');
await page.waitForSelector('#ingredients');
const basil = db.item.find(i => i.name === 'Basilikum');
const step3 = db.recipe_step.find(s => s.recipe_id === 'r-pizza' && s.text === 'Mit Basilikum belegen.');
ok(basil && basil.category_id === 'c-kons' && basil.emoji === '🌿' && basil.tracking === 'basic' && basil.basic_status === 'ok', 'Neuer Artikel „Basilikum“ mit eigenem Emoji, Kategorie und Basic');
ok(step3 && db.ingredient_option.some(o => o.item_id === basil.id && Number(o.amount) === 0.5 && o.unit === 'Bund' && db.recipe_ingredient.some(i => i.id === o.ingredient_id && i.step_id === step3.id)), 'Neue Zutat ½ Bund Basilikum an Schritt 3');
const s1 = db.recipe_step.find(s => s.id === 'st1'), s2 = db.recipe_step.find(s => s.id === 'st2');
ok(s2.pos < s1.pos && s1.pos < step3.pos && db.recipe_ingredient.find(i => i.id === 'g1').step_id === 'st1', 'Schritte getauscht, Zutaten bleiben an ihrem Schritt');
ok((await page.locator('.steps li').nth(0).textContent()).startsWith('Mit Oregano') && await page.locator('#ingredients .ing').count() === 4, 'Detail zeigt neue Reihenfolge und 4 Zutaten');
await page.locator('#toast .toast-action').click();
ok(await waitDb(() => !db.item.some(i => i.name === 'Basilikum') && db.ingredient_option.length === 5 && !db.recipe_step.some(s => s.text === 'Mit Basilikum belegen.') && db.recipe_step.find(s => s.id === 'st1').pos === 1, 'Undo'),
  'Rückgängig nimmt die ganze Bearbeitung zurück (Artikel, Schritt, Reihenfolge)');

/* ---------- Neues Gericht ---------- */
await h.openTab('kochen', 'Kochen');
await page.click('#newRecipe');
await page.waitForSelector('#rName');
await page.fill('#rName', 'pizza');
await page.click('#saveRecipe');
ok(await until(() => document.querySelector('#toast')?.textContent.includes('gibt es schon'), 'Doppelt'), 'Doppelter Name wird abgelehnt');
await page.fill('#rName', 'Tofu-Pfanne');
await page.locator('#rTags button', { hasText: '≤30 Min' }).click();
await page.click('#addStep');
await page.locator('#rSteps textarea').first().fill('Alles 10 Min braten.');
await page.fill('#ingQ', 'prot');
await page.locator('#ingHits button', { hasText: 'irgendein Protein' }).click();
await page.click('#saveRecipe');
await page.waitForSelector('#ingredients');
const neu = db.recipe.find(r => r.name === 'Tofu-Pfanne');
ok(neu && neu.reviewed === true && neu.tags.includes('≤30 Min') && db.ingredient_option.some(o => o.category_id === 'c-prot' && db.recipe_ingredient.some(i => i.id === o.ingredient_id && i.recipe_id === neu.id)), 'Neues Gericht mit Tag, Schritt und Kategorie-Slot gespeichert');
ok(await page.locator('#viewTitle').textContent() === 'Tofu-Pfanne' && await page.locator('#ingredients .dot.fehlt').count() === 1, 'Danach das neue Gericht im Detail (Protein fehlt)');

/* ---------- Slots, Varianten, Personen, Unterrezept (Anzeige, Kochmodus, Editor lässt sie in Ruhe) ---------- */
const [tobi, sarah] = db.member.map(m => m.id);
const meta = { household_id: db.household[0].id };
db.recipe.push({ ...meta, id: 'r-teig', name: 'Hefeteig', aliases: [], tags: [], servings: 2, is_sub: true, base_amount: 480, base_unit: 'g', reviewed: true, archived: false },
  { ...meta, id: 'r-fam', name: 'Familienpizza', aliases: [], tags: [], servings: 2, note: null, reviewed: true, archived: false });
db.recipe_variant.push({ ...meta, id: 'v1', recipe_id: 'r-fam', name: 'Lauch', note: 'Mit viel Lauch.\nLauch 5 Min dünsten.', pos: 1, reviewed: false });
db.recipe_step.push({ ...meta, id: 'ts1', recipe_id: 'r-teig', pos: 1, text: 'Teig 10 Min kneten.', kind: 'dranbleiben', tip: 'Hände anfeuchten.' });
db.plan_entry.push({ ...meta, id: 'pf', date: day(-3), meal: 'abend', kind: 'kochen', recipe_id: 'r-fam', variant_id: 'v1', status: 'gegessen', source: 'app', deviations: {} });
const row = (id, o) => db.recipe_ingredient.push({ ...meta, id, step_id: null, pos: 0, note: null, required: true, name: null, per_person: false, variant_id: null, ...o });
const opt = (id, ingredient_id, o) => db.ingredient_option.push({ ...meta, id, ingredient_id, item_id: null, category_id: null, recipe_id: null, amount: null, unit: null, role: 'bevorzugt', member_id: null, hint: null, pos: 0, ...o });
row('t1', { recipe_id: 'r-teig', step_id: 'ts1' }); opt('to1', 't1', { item_id: 'i-oregano', amount: 8, unit: 'TL', hint: 'erst 2 Min anrösten' });
row('f1', { recipe_id: 'r-fam', name: 'Teigling', per_person: true }); opt('fo1', 'f1', { recipe_id: 'r-teig', amount: 300, unit: 'g', member_id: tobi }); opt('fo2', 'f1', { recipe_id: 'r-teig', amount: 180, unit: 'g', member_id: sarah });
row('f2', { recipe_id: 'r-fam', pos: 1, name: 'Belag', required: false }); opt('fo3', 'f2', { item_id: 'i-tofu' }); opt('fo4', 'f2', { item_id: 'i-lauch', role: 'extra', pos: 1 });
row('f3', { recipe_id: 'r-fam', variant_id: 'v1' }); opt('fo5', 'f3', { item_id: 'i-lauch', amount: 2, unit: 'Stk' });
await page.reload();
await h.openTab('kochen', 'Kochen');
await page.waitForSelector('li[data-recipe="r-fam"]');
ok(!(await ids()).includes('r-teig') && await page.locator('li[data-recipe="r-fam"] .badge.ok').count() === 1, 'Unterrezept nicht in der Liste; Familie kochbar, obwohl Belag und Varianten-Zutat fehlen');
await page.fill('#rq', 'hefeteig');
ok(await until(() => document.querySelector('li[data-recipe="r-teig"]'), 'Teig'), 'Unterrezept über die Suche auffindbar');
await page.click('#rqClear');
ok((await page.locator('li[data-recipe="r-fam"]').textContent()).includes('1× · zuletzt: Lauch (vor 3 Tagen)'), 'Liste nennt die zuletzt gegessene Variante');
await page.click('#fSubs');
ok(await ids() === 'r-teig', 'Filter „Unterrezepte“');
await page.click('#fSubs');
await page.locator('li[data-recipe="r-fam"] a').click();
await page.waitForSelector('#variants');
const text = sel => page.locator(sel).innerText();
ok((await text(`[data-member="${tobi}"]`)).includes('300 g') && (await text(`[data-member="${sarah}"]`)).includes('180 g') && await page.locator('[aria-label="Eine Portion mehr"]').count() === 0, 'Je Person ein eigener Bereich, Personen statt Portionen');
ok((await text('#ingredients')).includes('extra: Lauch') && /fehlt/.test(await text('#ingredients')), 'Gemeinsamer Slot nennt „extra“, Ampel mit Text');
ok((await text('.sub summary')).includes('Hefeteig · 480 g'), 'Unterrezept: 480 g Teig für beide');
await page.locator('.sub summary').click();
await page.locator('#people button', { hasText: 'Tobi' }).click();
ok((await text('.sub summary')).includes('300 g') && (await text('#sub-r-teig')).includes('5 TL') && await page.locator(`[data-member="${sarah}"]`).count() === 0, 'Nur Tobi: 300 g Teig, Mengen im aufgeklappten Unterrezept rechnen mit (8 → 5 TL)');
await page.locator('#people button', { hasText: 'Beide' }).click();
await page.locator('#variantChips button').click();
ok((await text('#variants')).includes('Mit viel Lauch.') && (await text('#variantChips')).includes('Lauch 1×') && (await text('#ingredients')).includes('2 Stk'), 'Variante gewählt: Notiz, Zählung und Zusatzzutat');
ok(await page.evaluate(() => document.documentElement.scrollWidth <= screen.width), 'Detail bleibt so breit wie das iPhone');
await h.shot('m35-1-slots');
await page.click('#startCooking');
await page.waitForSelector('#cookScreen');
ok((await text('#cookScreen')).includes('Familienpizza · Lauch · Tobi & Sarah') && (await text('#cookScreen')).includes('Für Hefeteig'), 'Kochmodus startet mit gewählter Variante und beiden Personen');
await page.click('#nextStep');
ok((await text('#cookScreen')).includes('Hefeteig · Schritt 1 von 1') && (await text('#stepKind')).includes('Dranbleiben') && (await text('#stepTip')).includes('Hände anfeuchten') && (await text('.cook-hint')).includes('erst'), 'Schritte des Unterrezepts zuerst, mit „Dranbleiben“, Tipp und Hinweis der Zutat');
await h.shot('m35-2-dranbleiben');
await page.click('#nextStep');
ok((await text('#cookScreen')).includes('Anleitung Lauch') && await page.locator('#stepText button.time').count() === 1, 'Variante ohne eigene Schritte: Anleitung als Screen mit Timer');
await h.shot('m35-3-variante');
await page.click('#nextStep');
await page.click('#closeCooking');
await page.waitForSelector('#variants');
await page.click('#editRecipe');
await page.fill('#rMinutes', '50');
const before = JSON.stringify([db.recipe_ingredient, db.ingredient_option]);
await page.click('#saveRecipe');
await page.waitForSelector('#variants');
ok(db.recipe.find(r => r.id === 'r-fam').minutes === 50 && JSON.stringify([db.recipe_ingredient, db.ingredient_option]) === before, 'Editor: Speichern lässt Slots und Varianten unangetastet');

/* ---------- Editor: Slot, Rollen, Variante, Schritt-Art, Unterrezept ---------- */
await page.click('#editRecipe');
await page.waitForSelector('#rName');
const belag = page.locator('[data-row="f2"]');
await belag.locator('summary').click();
await belag.locator('input[aria-label="Alternative"]').fill('tomaten');
await belag.locator('.hits button', { hasText: 'Passierte Tomaten' }).click();
ok(await belag.locator('select[aria-label="Rolle von Passierte Tomaten"]').inputValue() === 'geht_auch' && await belag.locator('.opt-edit').count() === 3, 'Slot: neue Option kommt als „geht auch“ dazu, Karte bleibt offen');
await belag.locator('select[aria-label="Rolle von Passierte Tomaten"]').selectOption('bevorzugt');
await belag.locator('button[aria-label="Passierte Tomaten nach oben"]').click();
await belag.locator('input[aria-label="Hinweis zu Passierte Tomaten"]').fill('5 Min einkochen');
await h.shot('m35-4-editor-slot');
await page.click('#addStep');
await page.locator('#rSteps textarea').fill('Belegen und backen.');
await page.locator('select[aria-label="Art von Schritt 1"]').selectOption('nebenbei');
await page.locator('input[aria-label="Tipp zu Schritt 1"]').fill('Blech vorheizen.');
await page.click('#addVariant');
const neueVar = page.locator('#rVariants li[data-variant]').last();
await page.click('#saveRecipe');
ok(await until(() => document.querySelector('#toast')?.textContent.includes('braucht einen Namen'), 'Variante'), 'Variante ohne Namen wird abgelehnt');
await neueVar.locator('input[aria-label="Name der Variante"]').fill('Tofu');
await neueVar.locator('.chips button', { hasText: 'Tofu' }).click();
await neueVar.locator('input[aria-label="Zutat der Variante"]').fill('oregano');
await neueVar.locator('.hits button', { hasText: 'Oregano' }).click();
ok(await page.evaluate(() => document.documentElement.scrollWidth <= screen.width), 'Editor bleibt so breit wie das iPhone');
await neueVar.scrollIntoViewIfNeeded();
await h.shot('m35-5-editor-variante');
await page.click('#saveRecipe');
await page.waitForSelector('#ingredients');
const opts = db.ingredient_option.filter(o => o.ingredient_id === 'f2').sort((a, b) => a.pos - b.pos);
ok(opts.map(o => `${o.item_id}:${o.role}`).join() === 'i-tom:bevorzugt,i-tofu:bevorzugt,i-lauch:extra' && opts[0].hint === '5 Min einkochen', 'Slot gespeichert: Reihenfolge, Rollen, Hinweis');
const tofuVar = db.recipe_variant.find(v => v.name === 'Tofu');
ok(db.variant_choice.some(c => c.variant_id === tofuVar?.id && c.option_id === 'fo3') && db.recipe_ingredient.some(i => i.variant_id === tofuVar.id), 'Variante gespeichert: Vorauswahl und Zusatzzutat');
ok(db.recipe_step.some(x => x.recipe_id === 'r-fam' && x.kind === 'nebenbei' && x.tip === 'Blech vorheizen.') && (await text('.steps')).includes('Läuft nebenbei'), 'Schritt-Art und Tipp gespeichert und sichtbar');
await page.locator('#toast .toast-action').click();
ok(await waitDb(() => !db.recipe_variant.some(v => v.name === 'Tofu') && db.ingredient_option.length === JSON.parse(before)[1].length, 'Undo Slot'), 'Rückgängig nimmt Slot, Variante und Schritt zurück');
await page.goto(h.base + '#bearbeiten/' + neu.id);
await page.waitForSelector('#rName');
await page.fill('#ingQ', 'hefeteig');
await page.locator('#ingHits button', { hasText: 'Unterrezept' }).click();
await page.check('#rIsSub');
await page.fill('#rBaseAmount', '250');
await page.fill('#rBaseUnit', 'g');
await page.click('#saveRecipe');
await page.waitForSelector('#ingredients');
ok(db.ingredient_option.some(o => o.recipe_id === 'r-teig' && Number(o.amount) === 480 && o.unit === 'g') && db.recipe.find(r => r.id === neu.id).base_amount === 250, 'Unterrezept als Zutat (480 g) und eigene Basismenge gespeichert');

/* ---------- Archivieren ---------- */
await page.click('#editRecipe');
await page.click('#archiveRecipe');
await page.waitForSelector('#recipeList li[data-recipe]');
ok(db.recipe.find(r => r.id === neu.id).archived === true && !(await ids()).includes(neu.id), 'Archiviert → nicht mehr in der Liste');
await page.click('#newRecipe');
await page.fill('#rName', 'tofu-pfanne');
await page.click('#saveRecipe');
ok(await until(() => document.querySelector('#toast')?.textContent.includes('archiviertes Gericht'), 'Archiv'), 'Name im Archiv vergeben: verständliche Meldung');
await page.locator('#toast .toast-action').click();
ok(await waitDb(() => db.recipe.some(r => r.name === 'tofu-pfanne') && db.recipe.find(r => r.id === neu.id).name === 'Tofu-Pfanne (alt)', 'Umbenennen'), '„Altes umbenennen“ gibt den Namen frei und speichert');
await page.waitForSelector('#editRecipe');

ok(!/\bnull\b|undefined|NaN/.test(await page.locator('#view').innerText()), 'Kein „null“/„undefined“ im sichtbaren Text');
const errs = h.errors.filter(e => !/WebSocket/.test(e));
ok(errs.length === 0, 'Keine Konsolenfehler' + (errs.length ? ': ' + errs.join(' | ') : ''));
await h.close();
if (t.failed) { console.log(`\n${t.failed} Prüfung(en) fehlgeschlagen`); process.exit(1); }
console.log('\nGerichte-Test bestanden');
