// LEMBAS – Browser-Test (Playwright, Chromium im iPhone-Format)
// Liefert das Repo über einen lokalen HTTP-Server aus (wie GitHub Pages), baut Supabase (Auth + REST) nach
// und prüft: keine Konsolenfehler, Login, Kein Zugang, alle Tabs, Verbindungsprüfung, Session bleibt,
// Offline-Start über den Service Worker, Manifest/Icons, Vollständigkeit der Service-Worker-Liste.
import { chromium, devices } from 'playwright';
import { createServer } from 'node:http';
import { readFileSync, existsSync, statSync, readdirSync, mkdirSync } from 'node:fs';
import { join, extname, dirname, relative } from 'node:path';
import { fileURLToPath } from 'node:url';

const APP = join(dirname(fileURLToPath(import.meta.url)), '..');
const SHOTS = join(APP, 'tests', '.cache', 'shots');
mkdirSync(SHOTS, { recursive: true });
const SB = 'https://mock.supabase.co';
const html = readFileSync(join(APP, 'index.html'), 'utf8');
const SB_VERSION = html.match(/supabase-js@([\d.]+)/)[1];
const SBJS = readFileSync(join(APP, 'node_modules/@supabase/supabase-js/dist/umd/supabase.js'));
const PKG = JSON.parse(readFileSync(join(APP, 'node_modules/@supabase/supabase-js/package.json'), 'utf8'));

let failed = 0;
const ok = (cond, msg) => { console.log((cond ? 'OK   ' : 'FAIL ') + msg); if (!cond) failed++; };

/* ---------- Statische Prüfungen ---------- */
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
  const [w, h] = [png.readUInt32BE(16), png.readUInt32BE(20)];
  ok(ic.sizes === `${w}x${h}`, `Icon ${ic.src} hat ${ic.sizes}`);
}
ok(manifest.display === 'standalone' && manifest.start_url === './', 'Manifest: standalone, Start ./');

/* ---------- Lokaler Webserver ---------- */
const TYPES = { '.html': 'text/html', '.js': 'text/javascript', '.css': 'text/css', '.webmanifest': 'application/manifest+json', '.png': 'image/png', '.svg': 'image/svg+xml' };
const server = createServer((req, res) => {
  const p = decodeURIComponent(new URL(req.url, 'http://x').pathname).replace(/^\/lembas/, '');
  const fp = join(APP, p === '/' || p === '' ? 'index.html' : p);
  if (!fp.startsWith(APP) || fp.includes('node_modules') || !existsSync(fp) || statSync(fp).isDirectory()) { res.writeHead(404); return res.end(); }
  res.writeHead(200, { 'Content-Type': TYPES[extname(fp)] || 'application/octet-stream' });
  res.end(readFileSync(fp));
});
await new Promise(r => server.listen(0, '127.0.0.1', r));
const BASE = `http://localhost:${server.address().port}/lembas/`;

/* ---------- Mock-Supabase ---------- */
const USERS = { 'tobi@example.com': { id: '11111111-1111-1111-1111-111111111111', pw: 'geheim123', member: { name: 'Tobi', role: 'owner' } },
  'fremd@example.com': { id: '33333333-3333-3333-3333-333333333333', pw: 'geheim123', member: null } };
const b64 = o => Buffer.from(JSON.stringify(o)).toString('base64url');
const jwt = u => `${b64({ alg: 'HS256', typ: 'JWT' })}.${b64({ sub: u.id, email: u.email, role: 'authenticated', exp: Math.floor(Date.now() / 1000) + 3600 })}.sig`;
const userOf = req => { try { return JSON.parse(Buffer.from((req.headers().authorization || '').split('.')[1], 'base64url').toString()); } catch { return null; } };
const TABLES = ['household', 'member', 'category', 'item', 'stock', 'recipe', 'recipe_step', 'recipe_ingredient', 'fixed_slot', 'plan_entry', 'shopping_item', 'external_mapping', 'event_log'];
const COUNTS = { household: 1, member: 2 };
const calls = [];
let supabaseDown = false;
let denyTable = null;   // simuliert fehlende Grants

async function mockSupabase(route) {
  const req = route.request(), url = new URL(req.url());
  const json = (status, body, headers = {}) => route.fulfill({ status, contentType: 'application/json', headers: { 'access-control-allow-origin': '*', 'access-control-expose-headers': 'content-range', ...headers }, body: body === undefined ? '' : JSON.stringify(body) });
  if (req.method() === 'OPTIONS') return route.fulfill({ status: 204, headers: { 'access-control-allow-origin': '*', 'access-control-allow-headers': '*', 'access-control-allow-methods': '*' } });
  if (supabaseDown) return route.abort('internetdisconnected');
  calls.push(req.method() + ' ' + url.pathname);
  if (url.pathname === '/auth/v1/token') {
    const { email, password } = JSON.parse(req.postData() || '{}');
    const u = USERS[(email || '').toLowerCase()];
    if (!u || u.pw !== password) return json(400, { code: 400, error_code: 'invalid_credentials', msg: 'Invalid login credentials' });
    const user = { id: u.id, email, aud: 'authenticated', role: 'authenticated', app_metadata: {}, user_metadata: {}, created_at: '2026-01-01T00:00:00Z' };
    return json(200, { access_token: jwt({ id: u.id, email }), token_type: 'bearer', expires_in: 3600, expires_at: Math.floor(Date.now() / 1000) + 3600, refresh_token: 'r-' + u.id, user });
  }
  if (url.pathname === '/auth/v1/logout') return json(204);
  if (url.pathname === '/rest/v1/rpc/claim_member') {
    const u = USERS[userOf(req)?.email];
    return json(200, u?.member ? { ...u.member, household_id: '00000000-0000-0000-0000-000000000001' } : null);
  }
  const t = url.pathname.replace('/rest/v1/', '');
  if (t === denyTable) return json(403, { code: '42501', message: `permission denied for table ${t}` });
  if (TABLES.includes(t)) { const n = COUNTS[t] ?? 0; return json(200, [], { 'content-range': n ? `0-${n - 1}/${n}` : `*/0` }); }
  return json(404, { message: 'unbekannt: ' + url.pathname });
}

/* ---------- Browser ---------- */
const browser = await chromium.launch();
const context = await browser.newContext({ ...devices['iPhone 13'], serviceWorkers: 'allow' });
const errors = [];
await context.route(`${SB}/**`, mockSupabase);
await context.route('https://cdn.jsdelivr.net/**', route => route.request().url().includes(`supabase-js@${SB_VERSION}/dist/umd/supabase.js`)
  ? route.fulfill({ status: 200, contentType: 'text/javascript', headers: { 'access-control-allow-origin': '*' }, body: SBJS })
  : route.abort());
await context.route('**/config.js', route => route.fulfill({ status: 200, contentType: 'text/javascript',
  body: `window.LEMBAS_CONFIG = { supabaseUrl: '${SB}', supabaseKey: 'sb_publishable_test' };` }));
const page = await context.newPage();
page.on('console', m => { if (m.type() === 'error') errors.push(m.text()); });
page.on('pageerror', e => errors.push(String(e)));
const shot = name => page.screenshot({ path: join(SHOTS, name + '.png') });
const visible = sel => page.locator(sel).isVisible();
const openTab = async (id, title) => {
  await page.click(`#tabbar button[data-tab="${id}"]`);
  await page.waitForFunction(t => document.querySelector('#viewTitle').textContent === t, title, { timeout: 5000 }).catch(() => {});
};

await page.goto(BASE);
await page.waitForSelector('#login:not([hidden])');
ok(true, 'Ohne Session erscheint der Login');
await shot('1-login');

// Falsches Passwort
await page.fill('#loginEmail', 'tobi@example.com');
await page.fill('#loginPassword', 'falsch');
await page.click('#loginBtn');
await page.waitForFunction(() => document.querySelector('#loginStatus').textContent.includes('stimmt nicht'));
ok(true, 'Falsches Passwort → Hinweis „Mail oder Passwort stimmt nicht“');

// Richtiges Passwort
await page.fill('#loginPassword', 'geheim123');
await page.click('#loginBtn');
await page.waitForSelector('#app:not([hidden])');
ok(await page.locator('#viewTitle').textContent() === 'Vorrat', 'Nach dem Login startet die App im Vorrat');
ok(await page.locator('#tabbar button').count() === 5, 'Bottom-Navigation hat 5 Bereiche');
await shot('2-vorrat');

for (const [id, title] of [['plan', 'Plan'], ['kochen', 'Kochen'], ['einkaufen', 'Einkaufen'], ['mehr', 'Mehr']]) {
  await openTab(id, title);
  ok(await page.locator('#viewTitle').textContent() === title && await page.locator(`#tabbar button[data-tab="${id}"]`).getAttribute('aria-current') === 'page', `Tab ${title} öffnet sich`);
}
ok((await page.locator('#view').textContent()).includes('Angemeldet als Tobi'), 'Mehr zeigt den Namen');
await page.click('#checkBtn');
await page.waitForFunction(() => /Alles in Ordnung|stimmt etwas nicht|Keine Verbindung/.test(document.querySelector('#checkResult').textContent), null, { timeout: 8000 });
ok((await page.locator('#checkResult').textContent()).includes('Alles in Ordnung') && await page.locator('#checkResult li').count() === 3 + TABLES.length,
  'Verbindungsprüfung: alle Tabellen ✓, Haushalt verknüpft, 2 Mitglieder');
await shot('3-mehr');
denyTable = 'stock';
await page.click('#checkBtn');
await page.waitForFunction(() => document.querySelector('#checkResult').textContent.includes('Rechte fehlen'), null, { timeout: 8000 });
ok((await page.locator('#checkResult').textContent()).includes('Rechte fehlen (Grants)'), 'Fehlende Grants werden als „Rechte fehlen“ gemeldet');
denyTable = null;
const expectedErrors = errors.length;  // 403 aus dem Grants-Fall ist gewollt

// Session bleibt nach Neuladen
await page.reload();
await page.waitForSelector('#app:not([hidden])');
ok(await page.locator('#viewTitle').textContent() === 'Mehr', 'Nach Neuladen: weiter eingeloggt, gleicher Bereich');

// Offline: App startet aus dem Service-Worker-Cache mit gespeicherter Anmeldung
await page.evaluate(() => navigator.serviceWorker.ready);
await page.reload();  // jetzt kontrolliert der Service Worker die Seite
ok(await page.evaluate(() => !!navigator.serviceWorker.controller), 'Service Worker ist aktiv');
await context.setOffline(true);
supabaseDown = true;
await page.reload();
await page.waitForSelector('#app:not([hidden])', { timeout: 10000 });
ok(await visible('#offline'), 'Offline: App startet, Hinweis „Kein Netz“ sichtbar');
await openTab('einkaufen', 'Einkaufen');
ok(await page.locator('#viewTitle').textContent() === 'Einkaufen', 'Offline: Bereiche lassen sich wechseln');
await shot('4-offline');
await context.setOffline(false);
supabaseDown = false;
const offlineErrors = errors.length;  // Netzfehler im Offline-Teil sind erwartet

// Abmelden
await openTab('mehr', 'Mehr');
await page.locator('button', { hasText: 'Abmelden' }).click();
await page.waitForSelector('#login:not([hidden])');
ok(true, 'Abmelden führt zum Login');

// Fremde Adresse
await page.fill('#loginEmail', 'fremd@example.com');
await page.fill('#loginPassword', 'geheim123');
await page.click('#loginBtn');
await page.waitForSelector('#noAccess:not([hidden])');
ok((await page.locator('#noAccessText').textContent()).includes('fremd@example.com'), 'Fremde Adresse → „Kein Zugang“');
await shot('5-kein-zugang');

const relevant = errors.filter((e, i) => !(i < offlineErrors && /Failed to fetch|ERR_INTERNET_DISCONNECTED|Failed to load resource/.test(e))
  && !(i < expectedErrors && /status of 403/.test(e)));
const authErr = relevant.filter(e => !/status of 400/.test(e));   // 400 = absichtlich falsches Passwort
ok(authErr.length === 0, 'Keine Konsolenfehler' + (authErr.length ? ': ' + authErr.join(' | ') : ''));

await browser.close();
server.close();
if (failed) { console.log(`\n${failed} Prüfung(en) fehlgeschlagen`); process.exit(1); }
console.log(`\nBrowser-Test bestanden (Screenshots: tests/.cache/shots)`);
