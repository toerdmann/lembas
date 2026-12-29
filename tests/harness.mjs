// Gemeinsamer Unterbau für die Browser-Tests: lokaler Webserver (wie GitHub Pages unter /lembas/),
// nachgebautes Supabase (Auth, REST mit echter Speicherung, Realtime-WebSocket) und Chromium im iPhone-Format.
import { chromium, devices } from 'playwright';
import { createServer } from 'node:http';
import { readFileSync, existsSync, statSync, mkdirSync } from 'node:fs';
import { join, extname, dirname } from 'node:path';
import { fileURLToPath } from 'node:url';
import { randomUUID } from 'node:crypto';

export const APP = join(dirname(fileURLToPath(import.meta.url)), '..');
export const SB = 'https://mock.supabase.co';
export const H1 = '00000000-0000-0000-0000-000000000001';
const SHOTS = join(APP, 'tests', '.cache', 'shots');
mkdirSync(SHOTS, { recursive: true });
export const SB_VERSION = readFileSync(join(APP, 'index.html'), 'utf8').match(/supabase-js@([\d.]+)/)[1];
const SBJS = readFileSync(join(APP, 'node_modules/@supabase/supabase-js/dist/umd/supabase.js'));

export const TABLES = ['household', 'member', 'category', 'item', 'stock', 'recipe', 'recipe_step', 'recipe_ingredient',
  'recipe_variant', 'ingredient_option', 'variant_choice', 'fixed_slot', 'plan_entry', 'shopping_item', 'external_mapping', 'event_log'];
export const USERS = {
  'tobi@example.com': { id: '11111111-1111-1111-1111-111111111111', pw: 'geheim123', member: { name: 'Tobi', role: 'owner' } },
  'fremd@example.com': { id: '33333333-3333-3333-3333-333333333333', pw: 'geheim123', member: null }
};

export function makeCheck() {
  const t = { failed: 0 };
  t.ok = (cond, msg) => { console.log((cond ? 'OK   ' : 'FAIL ') + msg); if (!cond) t.failed++; };
  return t;
}

/* ---------- Lokaler Webserver ---------- */
const TYPES = { '.html': 'text/html', '.js': 'text/javascript', '.css': 'text/css', '.webmanifest': 'application/manifest+json', '.png': 'image/png', '.svg': 'image/svg+xml' };
function serve() {
  const server = createServer((req, res) => {
    const p = decodeURIComponent(new URL(req.url, 'http://x').pathname).replace(/^\/lembas/, '');
    const fp = join(APP, p === '/' || p === '' ? 'index.html' : p);
    if (!fp.startsWith(APP) || fp.includes('node_modules') || !existsSync(fp) || statSync(fp).isDirectory()) { res.writeHead(404); return res.end(); }
    res.writeHead(200, { 'Content-Type': TYPES[extname(fp)] || 'application/octet-stream' });
    res.end(readFileSync(fp));
  });
  return new Promise(r => server.listen(0, '127.0.0.1', () => r(server)));
}

/* ---------- Mock-Datenbank (PostgREST-Teilmenge: eq, is, in; insert/update/delete mit return=representation) ---------- */
const b64 = o => Buffer.from(JSON.stringify(o)).toString('base64url');
const jwt = u => `${b64({ alg: 'HS256', typ: 'JWT' })}.${b64({ sub: u.id, email: u.email, role: 'authenticated', exp: Math.floor(Date.now() / 1000) + 3600 })}.sig`;
const userOf = req => { try { return JSON.parse(Buffer.from((req.headers().authorization || '').split('.')[1], 'base64url').toString()); } catch { return null; } };
const parseVal = v => v === 'null' ? null : v === 'true' ? true : v === 'false' ? false : v;
function filtersOf(url) {
  const out = [];
  for (const [k, v] of url.searchParams) {
    if (['select', 'order', 'limit', 'offset', 'columns', 'on_conflict'].includes(k)) continue;
    const [op, ...rest] = v.split('.');
    const val = rest.join('.');
    if (op === 'eq') out.push(r => String(r[k]) === val);
    else if (op === 'is') out.push(r => (r[k] ?? null) === parseVal(val));
    else if (op === 'in') { const set = val.replace(/^\(|\)$/g, '').split(',').map(s => s.replace(/^"|"$/g, '')); out.push(r => set.includes(String(r[k]))); }
  }
  return r => out.every(f => f(r));
}

export async function start({ fixtures = {} } = {}) {
  const db = Object.fromEntries(TABLES.map(t => [t, []]));
  db.household = [{ id: H1, name: 'Unser Haushalt', settings: {} }];
  db.member = [{ id: 'm-tobi', email: 'tobi@example.com', household_id: H1, name: 'Tobi', role: 'owner' }, { id: 'm-sarah', email: 'sarah@example.com', household_id: H1, name: 'Sarah', role: 'partner' }];
  for (const [t, rows] of Object.entries(fixtures)) db[t] = rows.map(r => ({ household_id: H1, created_at: '2026-01-01T00:00:00Z', updated_at: '2026-01-01T00:00:00Z', ...r }));
  const calls = [], errors = [], sockets = [];
  const flags = { down: false, deny: null };

  const route = async rt => {
    const req = rt.request(), url = new URL(req.url());
    const json = (status, body, headers = {}) => rt.fulfill({ status, contentType: 'application/json',
      headers: { 'access-control-allow-origin': '*', 'access-control-expose-headers': 'content-range', ...headers }, body: body === undefined ? '' : JSON.stringify(body) });
    if (req.method() === 'OPTIONS') return rt.fulfill({ status: 204, headers: { 'access-control-allow-origin': '*', 'access-control-allow-headers': '*', 'access-control-allow-methods': '*' } });
    if (flags.down) return rt.abort('internetdisconnected');
    calls.push(req.method() + ' ' + url.pathname + url.search);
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
      return json(200, u?.member ? { ...u.member, household_id: H1 } : null);
    }
    const t = url.pathname.replace('/rest/v1/', '');
    if (!TABLES.includes(t)) return json(404, { message: 'unbekannt: ' + url.pathname });
    if (t === flags.deny) return json(403, { code: '42501', message: `permission denied for table ${t}` });
    const match = filtersOf(url);
    const single = (req.headers().accept || '').includes('vnd.pgrst.object');
    const reply = rows => single ? (rows.length === 1 ? json(200, rows[0]) : json(406, { code: 'PGRST116', message: 'no rows' }))
      : json(200, rows, { 'content-range': rows.length ? `0-${rows.length - 1}/${rows.length}` : '*/0' });
    const now = new Date().toISOString();
    switch (req.method()) {
      case 'HEAD': case 'GET': {
        const rows = db[t].filter(match);
        if (req.method() === 'HEAD') return json(200, undefined, { 'content-range': rows.length ? `0-${rows.length - 1}/${rows.length}` : '*/0' });
        return reply(rows);
      }
      case 'POST': {
        const body = JSON.parse(req.postData() || '[]');
        const rows = (Array.isArray(body) ? body : [body]).map(r => ({ id: randomUUID(), household_id: H1, created_at: now, updated_at: now, ...r }));
        db[t].push(...rows);
        return (req.headers().prefer || '').includes('return=representation') ? reply(rows) : json(201);
      }
      case 'PATCH': {
        const changes = JSON.parse(req.postData() || '{}');
        const rows = db[t].filter(match);
        for (const r of rows) Object.assign(r, changes, { updated_at: now });
        return (req.headers().prefer || '').includes('return=representation') ? reply(rows) : json(204);
      }
      case 'DELETE': {
        const keep = db[t].filter(r => !match(r));
        db[t] = keep;
        return json(204);
      }
    }
    return json(405, { message: 'Methode' });
  };

  /* ---------- Realtime: Kanal beitreten, Heartbeat beantworten, Änderungen „vom anderen Handy“ schicken ---------- */
  const realtime = ws => {
    const s = { ws, joins: [] };
    sockets.push(s);
    ws.onMessage(raw => {
      const [joinRef, ref, topic, event, payload] = JSON.parse(String(raw));
      if (topic === 'phoenix' && event === 'heartbeat') return ws.send(JSON.stringify([null, ref, 'phoenix', 'phx_reply', { status: 'ok', response: {} }]));
      if (event === 'phx_join') {
        const pc = (payload.config?.postgres_changes || []).map((f, i) => ({ ...f, id: 1000 + i }));
        s.joins.push({ joinRef, topic, pc });
        return ws.send(JSON.stringify([joinRef, ref, topic, 'phx_reply', { status: 'ok', response: { postgres_changes: pc } }]));
      }
      if (ref) ws.send(JSON.stringify([joinRef, ref, topic, 'phx_reply', { status: 'ok', response: {} }]));
    });
  };
  const colType = v => typeof v === 'number' ? 'numeric' : typeof v === 'boolean' ? 'bool' : Array.isArray(v) || (v && typeof v === 'object') ? 'jsonb' : 'text';
  // type: INSERT | UPDATE | DELETE. Ändert auch die Mock-DB, als hätte Sarah geschrieben.
  function remote(table, type, row) {
    const now = new Date().toISOString();
    const full = { household_id: H1, created_at: now, updated_at: now, ...row };
    if (type === 'INSERT') db[table].push(full);
    if (type === 'UPDATE') Object.assign(db[table].find(r => r.id === row.id), row);
    if (type === 'DELETE') db[table] = db[table].filter(r => r.id !== row.id);
    const columns = Object.entries(full).map(([name, v]) => ({ name, type: colType(v) }));
    for (const s of sockets) for (const j of s.joins) {
      const ids = j.pc.filter(f => f.table === table).map(f => f.id);
      if (!ids.length) continue;
      const data = { schema: 'public', table, commit_timestamp: now, type, errors: null, columns,
        record: type === 'DELETE' ? {} : full, old_record: type === 'INSERT' ? {} : { id: row.id } };
      s.ws.send(JSON.stringify([null, null, j.topic, 'postgres_changes', { ids, data }]));
    }
  }

  const server = await serve();
  const base = `http://localhost:${server.address().port}/lembas/`;
  const browser = await chromium.launch();
  const context = await browser.newContext({ ...devices['iPhone 13'], serviceWorkers: 'allow' });
  await context.route(`${SB}/**`, route);
  await context.routeWebSocket(/mock\.supabase\.co\/realtime/, realtime);
  await context.route('https://cdn.jsdelivr.net/**', rt => rt.request().url().includes(`supabase-js@${SB_VERSION}/dist/umd/supabase.js`)
    ? rt.fulfill({ status: 200, contentType: 'text/javascript', headers: { 'access-control-allow-origin': '*' }, body: SBJS })
    : rt.abort());
  await context.route('**/config.js', rt => rt.fulfill({ status: 200, contentType: 'text/javascript',
    body: `window.LEMBAS_CONFIG = { supabaseUrl: '${SB}', supabaseKey: 'sb_publishable_test' };` }));
  const page = await context.newPage();
  page.on('console', m => { if (m.type() === 'error') errors.push(m.text()); });
  page.on('pageerror', e => errors.push(String(e)));

  return {
    db, calls, errors, flags, page, context, base, remote,
    shot: name => page.screenshot({ path: join(SHOTS, name + '.png') }),
    async login(email = 'tobi@example.com', pw = 'geheim123') {
      await page.goto(base);
      await page.waitForSelector('#login:not([hidden])');
      await page.fill('#loginEmail', email);
      await page.fill('#loginPassword', pw);
      await page.click('#loginBtn');
    },
    async openTab(id, title) {
      await page.click(`#tabbar button[data-tab="${id}"]`);
      await page.waitForFunction(t => document.querySelector('#viewTitle').textContent === t, title, { timeout: 5000 }).catch(() => {});
    },
    async close() { await browser.close(); server.close(); }
  };
}
