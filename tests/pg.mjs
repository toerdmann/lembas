// Echtes Postgres in Node (PGlite) mit nachgebauten Supabase-Bausteinen (Rollen, auth.uid(), auth.jwt(), Realtime-Publication)
// und den SQL-Dateien aus supabase/. Gemeinsam für schema.test.mjs und umbau.test.mjs.
import { PGlite } from '@electric-sql/pglite';
import { readFileSync } from 'node:fs';

const sql = name => readFileSync(new URL(`../supabase/${name}`, import.meta.url), 'utf8');
export const SQL = {
  schema: sql('schema.sql').replace('__TOBI_EMAIL__', 'tobi@example.com').replace('__SARAH_EMAIL__', 'sarah@example.com'),
  check: sql('check.sql'),
  katalog: sql('katalog.sql'),
  zaehlwort: sql('update_zaehlwort.sql'),
  gewuerze: sql('update_gewuerze.sql')
};

export async function supabaseLike() {
  const db = new PGlite();
  await db.exec(`
    create role anon nologin; create role authenticated nologin;
    create schema auth;
    create function auth.jwt() returns jsonb language sql stable as $$ select nullif(current_setting('request.jwt.claims', true), '')::jsonb $$;
    create function auth.uid() returns uuid language sql stable as $$ select (auth.jwt() ->> 'sub')::uuid $$;
    grant usage on schema auth to anon, authenticated;
    grant execute on all functions in schema auth to anon, authenticated;
    create publication supabase_realtime;
  `);
  return db;
}

export function makeCheck() {
  const t = { failed: 0 };
  t.ok = (cond, msg) => { console.log((cond ? 'OK   ' : 'FAIL ') + msg); if (!cond) t.failed++; };
  t.rejects = async (fn, msg) => { try { await fn(); t.ok(false, msg + ' (wurde nicht abgelehnt)'); } catch { t.ok(true, msg + ' (abgelehnt)'); } };
  t.done = name => { if (t.failed) { console.log(`\n${t.failed} Prüfung(en) fehlgeschlagen`); process.exit(1); } console.log(`\n${name} bestanden`); };
  return t;
}
