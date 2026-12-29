// Baut aus dem M3.5-Block in supabase/schema.sql und supabase/umbau_familien.sql EIN Skript für den Supabase SQL Editor.
// Nur einfache Zeichen (Umlaute und Emoji als Codes), damit die Zwischenablage nichts kaputt macht. Eine Transaktion: alles oder nichts.
// Aufruf:  node scripts/umbau.mjs <Zieldatei>
import { readFileSync, writeFileSync } from 'node:fs';

const read = f => readFileSync(new URL(`../supabase/${f}`, import.meta.url), 'utf8');
const MARK = '-- M3.5 Rezepte-Umbau';
export const splitSchema = (sql = read('schema.sql')) => { const i = sql.lastIndexOf('-- ====', sql.indexOf(MARK)); return { base: sql.slice(0, i), m35: sql.slice(i) }; };

// Kommentare weg, Texte mit Sonderzeichen → U&'…'
const code = c => { const n = c.codePointAt(0); return n > 0xffff ? '\\+' + n.toString(16).padStart(6, '0') : '\\' + n.toString(16).padStart(4, '0'); };
const ascii = sql => sql.replace(/'(?:[^']|'')*'|--[^\n]*/g, m => m.startsWith('--') ? '' : /[^\x00-\x7f]/.test(m) ? 'U&' + m.replace(/\\/g, '\\\\').replace(/[^\x00-\x7f]/gu, code) : m)
  .replace(/[ \t]+$/gm, '').replace(/\n{2,}/g, '\n').trim();

// Sicherung vor dem Umbau, in einem Schema, das die App nicht sieht. Ein zweiter Lauf überschreibt sie nicht.
const BACKUP = 'create schema if not exists sicherung_m35;\n' + ['recipe', 'recipe_step', 'recipe_ingredient', 'plan_entry', 'item', 'fixed_slot']
  .map(t => `create table if not exists sicherung_m35.${t} as table public.${t};`).join('\n');

const CHECK = `select r.name as gericht, coalesce(v.name, '(ohne)') as variante, count(p.id) as eintraege
  from public.recipe r left join public.recipe_variant v on v.recipe_id = r.id
  left join public.plan_entry p on p.recipe_id = r.id and p.variant_id = v.id and p.kind in ('kochen', 'reste')
 where exists (select 1 from public.recipe_variant x where x.recipe_id = r.id) group by r.name, v.name, v.pos
union all
select r.name, '(ohne)', count(p.id) from public.recipe r left join public.plan_entry p on p.recipe_id = r.id and p.variant_id is null and p.kind in ('kochen', 'reste')
 where r.name in ('Pizza', 'Wrap & Bowl', 'Burger & Sandwiches', 'Teriyaki-Tofu', 'Schnitzel', 'Ofenkartoffel', 'Curry', 'Korma') group by r.name
order by 1, 3 desc, 2;`;

export const umbauSql = () => {
  const out = `-- LEMBAS M3.5 Rezepte-Umbau. Komplett im SQL Editor ausfuehren. Bricht etwas ab, bleibt alles wie vorher.\nbegin;\n${BACKUP}\n${ascii(splitSchema().m35)}\n${ascii(read('umbau_familien.sql'))}\ncommit;\n-- Kontrolle\n${CHECK}\n`;
  if (/[^\x00-\x7f]/.test(out)) throw new Error('Sonderzeichen außerhalb von Texten');
  return out;
};

if (process.argv[1]?.endsWith('umbau.mjs') && process.argv[2]) { writeFileSync(process.argv[2], umbauSql()); console.log('geschrieben: ' + process.argv[2]); }
