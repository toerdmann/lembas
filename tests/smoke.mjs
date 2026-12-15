// LEMBAS – Browser-Test Grundgerüst: Login, Kein Zugang, alle Tabs, Verbindungsprüfung (inkl. fehlender Grants),
// Session bleibt, Offline-Start über den Service Worker – plus statische Prüfungen (Manifest, Icons, Service-Worker-Liste).
import { readFileSync, existsSync, statSync, readdirSync } from 'node:fs';
import { join, relative } from 'node:path';
import { start, makeCheck, APP, SB_VERSION, TABLES } from './harness.mjs';

const t = makeCheck();
const { ok } = t;

/* ---------- Statische Prüfungen ---------- */
const PKG = JSON.parse(readFileSync(join(APP, 'node_modules/@supabase/supabase-js/package.json'), 'utf8'));
ok(PKG.version === SB_VERSION, `supabase-js in index.html (${SB_VERSION}) = Testversion (${PKG.version})`);
const sw = readFileSync(join(APP, 'sw.js'), 'utf8');
ok(sw.includes(`supabase-js@${SB_VERSION}/`), 'sw.js cacht dieselbe supabase-js-Version');
const listed = new Set(JSON.parse('[' + sw.match(/const APP = \[([\s\S]*?)\];/)[1].replace(/'/g, '"').replace(/\/\/.*$/gm, '') + ']'));
const walk = d => readdirSync(join(APP, d)).flatMap(f => statSync(join(APP, d, f)).isDirectory() ? walk(join(d, f)) : [join(d, f)]);
const appFiles = [...walk('js'), ...walk('icons'), 'style.css', 'config.js', 'manifest.webmanifest'].map(f => relative('.', f));
const missing = appFiles.filter(f => !listed.has(f));
ok(missing.length === 0, 'sw.js listet alle App-Dateien' + (missing.length ? ': fehlt ' + missing.join(', ') : ''));
ok([...listed].every(f => f === './' || existsSync(join(APP, f))), 'sw.js listet nur vorhandene Dateien');
const version = readFileSync(join(APP, 'js/version.js'), 'utf8').match(/'(\d+)'/)[1];
ok(sw.includes(`'lembas-${version}'`), 'Cache-Name in sw.js passt zu js/version.js');
const manifest = JSON.parse(readFileSync(join(APP, 'manifest.webmanifest'), 'utf8'));
for (const ic of manifest.icons) {
  const png = readFileSync(join(APP, ic.src));
  ok(ic.sizes === `${png.readUInt32BE(16)}x${png.readUInt32BE(20)}`, `Icon ${ic.src} hat ${ic.sizes}`);
}
ok(manifest.display === 'standalone' && manifest.start_url === './', 'Manifest: standalone, Start ./');

/* ---------- Browser ---------- */
const h = await start();
const { page } = h;

await page.goto(h.base);
await page.waitForSelector('#login:not([hidden])');
ok(true, 'Ohne Session erscheint der Login');
await h.shot('1-login');

await page.fill('#loginEmail', 'tobi@example.com');
await page.fill('#loginPassword', 'falsch');
await page.click('#loginBtn');
await page.waitForFunction(() => document.querySelector('#loginStatus').textContent.includes('stimmt nicht'));
ok(true, 'Falsches Passwort → Hinweis „Mail oder Passwort stimmt nicht“');

await page.fill('#loginPassword', 'geheim123');
await page.click('#loginBtn');
await page.waitForSelector('#app:not([hidden])');
ok(await page.locator('#viewTitle').textContent() === 'Vorrat', 'Nach dem Login startet die App im Vorrat');
ok(await page.locator('#tabbar button').count() === 5, 'Bottom-Navigation hat 5 Bereiche');
ok(await page.evaluate(() => getComputedStyle(document.documentElement).touchAction) === 'manipulation'
  && (await page.locator('meta[name=viewport]').getAttribute('content')).includes('maximum-scale=1'), 'Kein Zoom per Doppeltipp');

for (const [id, title] of [['plan', 'Plan'], ['kochen', 'Kochen'], ['einkaufen', 'Einkaufen'], ['mehr', 'Mehr']]) {
  await h.openTab(id, title);
  ok(await page.locator('#viewTitle').textContent() === title && await page.locator(`#tabbar button[data-tab="${id}"]`).getAttribute('aria-current') === 'page', `Tab ${title} öffnet sich`);
}
ok((await page.locator('#view').textContent()).includes('Angemeldet als Tobi'), 'Mehr zeigt den Namen');
await page.click('#checkBtn');
await page.waitForFunction(() => /Alles in Ordnung|stimmt etwas nicht|Keine Verbindung/.test(document.querySelector('#checkResult').textContent), null, { timeout: 8000 });
ok((await page.locator('#checkResult').textContent()).includes('Alles in Ordnung') && await page.locator('#checkResult li').count() === 3 + TABLES.length,
  'Verbindungsprüfung: alle Tabellen ✓, Haushalt verknüpft, 2 Mitglieder');
await h.shot('3-mehr');
h.flags.deny = 'stock';
await page.click('#checkBtn');
await page.waitForFunction(() => document.querySelector('#checkResult').textContent.includes('Rechte fehlen'), null, { timeout: 8000 });
ok(true, 'Fehlende Grants werden als „Rechte fehlen“ gemeldet');
h.flags.deny = null;
const expectedErrors = h.errors.length;   // 403 aus dem Grants-Fall ist gewollt

await page.reload();
await page.waitForSelector('#app:not([hidden])');
ok(await page.locator('#viewTitle').textContent() === 'Mehr', 'Nach Neuladen: weiter eingeloggt, gleicher Bereich');

// Offline: App startet aus dem Service-Worker-Cache mit gespeicherter Anmeldung
await page.evaluate(() => navigator.serviceWorker.ready);
await page.reload();
ok(await page.evaluate(() => !!navigator.serviceWorker.controller), 'Service Worker ist aktiv');
await h.context.setOffline(true);
h.flags.down = true;
await page.reload();
await page.waitForSelector('#app:not([hidden])', { timeout: 10000 });
ok(await page.locator('#offline').isVisible(), 'Offline: App startet, Hinweis „Kein Netz“ sichtbar');
await h.openTab('vorrat', 'Vorrat');
ok((await page.locator('#stockList').textContent()).includes('braucht eine Verbindung'), 'Offline: Vorrat meldet sauber, dass er Netz braucht');
await h.shot('4-offline');
await h.context.setOffline(false);
h.flags.down = false;
const offlineErrors = h.errors.length;

await h.openTab('mehr', 'Mehr');
await page.locator('button', { hasText: 'Abmelden' }).click();
await page.waitForSelector('#login:not([hidden])');
ok(true, 'Abmelden führt zum Login');

await page.fill('#loginEmail', 'fremd@example.com');
await page.fill('#loginPassword', 'geheim123');
await page.click('#loginBtn');
await page.waitForSelector('#noAccess:not([hidden])');
ok((await page.locator('#noAccessText').textContent()).includes('fremd@example.com'), 'Fremde Adresse → „Kein Zugang“');

const relevant = h.errors.filter((e, i) => !(i < offlineErrors && i >= expectedErrors && /Failed to fetch|ERR_INTERNET_DISCONNECTED|Failed to load resource|WebSocket/.test(e))
  && !(i < expectedErrors && /status of 403/.test(e)) && !/status of 400/.test(e));
ok(relevant.length === 0, 'Keine Konsolenfehler' + (relevant.length ? ': ' + relevant.join(' | ') : ''));

await h.close();
if (t.failed) { console.log(`\n${t.failed} Prüfung(en) fehlgeschlagen`); process.exit(1); }
console.log('\nBrowser-Test bestanden');
