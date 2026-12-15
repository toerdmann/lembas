// Baut aus Historie + Zuordnungstabelle + Wunschliste + Entwürfen ein SQL-Skript für den Supabase SQL Editor.
// Reine Funktion ohne Dateizugriff (getestet in tests/seed.test.mjs). Mehrfach ausführbar:
// Rezepte und Zutaten werden nur angelegt, wenn es sie noch nicht gibt; Historien-Planeinträge werden ersetzt.
// Datenschutz: Notizen (notiz) und Rohtexte von Nicht-Mahlzeiten kommen nicht mit – dort stehen Namen und Orte.
import { randomUUID } from 'node:crypto';
import { ruleFor } from '../../js/search.js';

export const HOUSEHOLD = '00000000-0000-0000-0000-000000000001';
// Gerichte, die als Planeintrag mit Text bleiben, ohne eigenes Rezept (F7)
export const NO_RECIPE = new Set(['Abendbrot / Brötchen', 'Frühstück (Oats/Porridge)', 'Brunch', 'Grillen']);
// Fertiggerichte → Artikel im Katalog
const FERTIG_ITEM = { 'TK-Pizza': 'TK-Pizza', 'Bistro Baguette (TK)': 'Bistro Baguette' };
const SLOTS = { dinner_sarah: ['abend', false], dinner_tobi: ['abend', true], lunch_sarah: ['mittag', false], lunch_tobi: ['mittag', true] };

// Wunschliste: Schreibweise säubern bzw. auf ein Gericht aus der Historie legen (nur Ergänzung: Küche + Alias)
const WISH_SAME = {
  'Taco Salad': 'Taco-Salat', 'Burger / Bratlinge': 'Burger', 'Blumenkohlwings': 'Cauliflower Wings', 'SP Mac & Cheese': 'Mac & Cheese',
  "Hackbällchen' Toskana": 'Hackbällchen Toskana', 'Börek': 'Börek mit Salat', 'Käse Lauch Suppe': 'Käse-Lauch-Suppe',
  'Geschnetzeltes (Paprika/Pilze)': 'Paprikageschnetzeltes', 'Couscous Tofu Bowl': 'Couscous-Bowl'
};
const WISH_CLEAN = {
  'Maultschen (Pfanne)': 'Maultaschen-Pfanne', '"Chicken" Korma': 'Chicken Korma', 'Kaiserschmarn': 'Kaiserschmarrn',
  'Kohlrabi, Kartoffeln, weisse Sauce': 'Kohlrabi mit Kartoffeln & weißer Soße', 'Broccoli & Satay Sauce': 'Brokkoli mit Satay-Soße',
  'Soja Medallions (+Rotkohl)': 'Soja-Medaillons mit Rotkohl', 'Knackige Bohnenpfanne': 'Bohnenpfanne'
};

export function parseCsv(text) {
  const rows = [];
  let row = [], cell = '', q = false;
  for (let i = 0; i < text.length; i++) {
    const c = text[i];
    if (q) {
      if (c === '"' && text[i + 1] === '"') { cell += '"'; i++; }
      else if (c === '"') q = false;
      else cell += c;
    } else if (c === '"') q = true;
    else if (c === ',') { row.push(cell); cell = ''; }
    else if (c === '\n' || c === '\r') { if (c === '\r' && text[i + 1] === '\n') i++; row.push(cell); rows.push(row); row = []; cell = ''; }
    else cell += c;
  }
  if (cell || row.length) { row.push(cell); rows.push(row); }
  const [head, ...body] = rows.filter(r => r.some(Boolean));
  return body.map(r => Object.fromEntries(head.map((h, i) => [h.trim(), (r[i] ?? '').trim()])));
}

const q = v => v == null ? 'null' : typeof v === 'number' ? String(v) : `'${String(v).replace(/'/g, "''")}'`;
const arr = a => `array[${a.map(q).join(', ')}]::text[]`;
const recipeRef = name => `(select id from public.recipe where household_id = '${HOUSEHOLD}' and name = ${q(name)})`;
const itemRef = name => `(select id from public.item where household_id = '${HOUSEHOLD}' and name = ${q(name)})`;
const catRef = name => `(select id from public.category where household_id = '${HOUSEHOLD}' and name = ${q(name)})`;
const addDays = (iso, n) => { const d = new Date(iso + 'T12:00:00Z'); d.setUTCDate(d.getUTCDate() + n); return d.toISOString().slice(0, 10); };
// Alias aus einem Rohtext: Emoji, „?“ und Satzzeichen am Rand weg
const cleanAlias = s => s.replace(/[\p{Extended_Pictographic}\u{1F1E6}-\u{1F1FF}️]/gu, '').replace(/[?]/g, '').replace(/\s*-\s*$/, '').trim();

export function buildSeed({ history, merge, wishes = [], drafts = [], extraItems = [] }) {
  const map = new Map(merge.map(m => [m.roh, m.kanonisch.split('|').map((name, i) => ({ name, typ: m.typ.split('|')[i] }))]));
  const stats = { entries: 0, skipped: 0, unmapped: [], recipes: 0, drafts: drafts.length };

  // ---- Planeinträge
  const byDate = new Map();
  for (const r of history) {
    if (!SLOTS[r.slot]) continue;   // notiz u. a. werden nicht importiert
    if (!byDate.has(r.datum)) byDate.set(r.datum, {});
    byDate.get(r.datum)[r.slot] = r.eintrag_roh;
  }
  const entries = [];        // in Datumsreihenfolge, damit leftover_of immer auf ein früheres Element zeigt
  const recipeUse = new Map();   // Name → { abend, mittag, aliases:Set }
  const use = (name, meal, raw) => {
    const u = recipeUse.get(name) || { abend: 0, mittag: 0, aliases: new Set() };
    u[meal]++;
    const a = cleanAlias(raw);
    if (a && a !== name && !raw.includes('|')) u.aliases.add(a);
    recipeUse.set(name, u);
  };
  const lastDinner = (date, recipe) => {
    for (let i = entries.length - 1; i >= 0; i--) {
      const e = entries[i];
      if (e.date >= date) continue;
      if (e.date < addDays(date, -3)) break;
      if (e.meal === 'abend' && e.kind === 'kochen' && e.recipe && (!recipe || e.recipe === recipe)) return e;
    }
    return null;
  };
  const partsOf = raw => {
    const parts = map.get(raw);
    if (!parts) { stats.unmapped.push(raw); return []; }
    return parts.filter(p => p.typ !== 'leer');
  };
  const label = p => p.name;

  for (const date of [...byDate.keys()].sort()) {
    const day = byDate.get(date);
    for (const meal of ['abend', 'mittag']) {
      const [shared, tobi] = meal === 'abend' ? ['dinner_sarah', 'dinner_tobi'] : ['lunch_sarah', 'lunch_tobi'];
      let mine = day[shared] != null ? partsOf(day[shared]) : [];
      const tobiParts = day[tobi] != null ? partsOf(day[tobi]) : [];
      let onlyTobi = false;
      if (!mine.length && tobiParts.length) { mine = tobiParts; onlyTobi = true; }
      if (day[shared] != null && !mine.length && !onlyTobi) stats.skipped++;
      const made = [];
      for (const p of mine) {
        const raw = onlyTobi ? day[tobi] : day[shared];
        const e = { id: randomUUID(), date, meal, kind: 'kochen', recipe: null, item: null, leftover: null, note: null, deviations: {}, raw: null };
        if (p.typ === 'kochen') {
          e.raw = raw;
          if (NO_RECIPE.has(p.name)) e.note = p.name;
          else {
            e.recipe = p.name;
            // Mittags dasselbe Gericht wie an einem der letzten 3 Abende → Reste davon
            const from = meal === 'mittag' ? lastDinner(date, p.name) : null;
            if (from) { e.kind = 'reste'; e.leftover = from.id; }
            use(p.name, meal, raw);
          }
        } else if (p.typ === 'reste') {
          e.kind = 'reste'; e.raw = raw;
          const from = lastDinner(date, null);
          if (from) { e.leftover = from.id; e.recipe = from.recipe; } else e.note = 'Reste';
        } else if (p.typ === 'fertig') {
          e.kind = 'fertig'; e.raw = raw; e.item = FERTIG_ITEM[p.name] || null; e.note = p.name;
        } else { // nicht_kochen: nur das neutrale Etikett, kein Rohtext (Namen/Orte)
          e.kind = 'nicht_kochen'; e.note = label(p);
        }
        if (onlyTobi) e.note = [e.note, 'nur Tobi'].filter(Boolean).join(' · ');
        made.push(e);
      }
      if (!onlyTobi && tobiParts.length && made.length) made[0].deviations = { Tobi: tobiParts.map(label).join(' + ') };
      entries.push(...made);
    }
  }
  stats.entries = entries.length;

  // ---- Rezepte: Historie + Entwürfe + Wunschliste
  const recipes = new Map();
  for (const [name, u] of recipeUse) recipes.set(name, { name, aliases: [...u.aliases], tags: u.mittag > u.abend ? ['Lunch'] : [], cuisine: null, minutes: null, note: null });
  for (const d of drafts) {
    const r = recipes.get(d.name) || { name: d.name, aliases: [], tags: [], cuisine: null };
    recipes.set(d.name, { ...r, tags: [...new Set([...r.tags, ...(d.tags || [])])], minutes: d.minutes ?? null, note: d.note ?? null });
  }
  for (const w of wishes) {
    const raw = w.gericht, cuisine = w.kueche || null;
    const same = WISH_SAME[raw] || (recipes.has(raw) ? raw : null);
    if (same && recipes.has(same)) {
      const r = recipes.get(same);
      r.cuisine = r.cuisine || cuisine;
      if (raw !== same && !r.aliases.includes(raw)) r.aliases.push(raw);
    } else {
      const name = WISH_CLEAN[raw] || raw;
      if (!recipes.has(name)) recipes.set(name, { name, aliases: name !== raw ? [raw] : [], tags: ['Wunschliste'], cuisine, minutes: null, note: 'Aus der alten Wunschliste.' });
    }
  }
  stats.recipes = recipes.size;

  // ---- SQL
  const H = `'${HOUSEHOLD}'`;
  const out = [];
  out.push('-- LEMBAS – Seed-Import (erzeugt von scripts/seed/import.mjs). Enthält private Daten: nicht ins Repo!');
  out.push('-- Im Supabase SQL Editor ausführen. Mehrfach ausführbar.');
  out.push('begin;');
  if (extraItems.length) {
    out.push('\n-- Zusätzliche Artikel für die Entwürfe');
    out.push(`insert into public.item (household_id, name, category_id, emoji, location, tracking, shelf_life_days, count_unit, basic_status) values\n` +
      extraItems.map(i => `  (${H}, ${q(i.name)}, ${catRef(i.category)}, ${q(i.emoji)}, ${q(i.location)}, ${q(i.tracking)}, ${q(i.days)}, ${q(i.count || 'packung')}, ${i.tracking === 'basic' ? "'ok'" : 'null'})`).join(',\n') +
      '\non conflict (household_id, name) do nothing;');
  }
  // Artikel, die die Entwürfe brauchen, aber im Katalog fehlen (umbenannt/gelöscht) → anlegen wie in der App
  const extraNames = new Set(extraItems.map(i => i.name));
  const needed = [...new Set(drafts.flatMap(d => d.ingredients.filter(([, , , , o = {}]) => !o.slot).map(([n]) => n)))].filter(n => !extraNames.has(n));
  if (needed.length) {
    out.push('\n-- Fehlende Zutaten-Artikel ergänzen (vorhandene bleiben, wie sie sind)');
    out.push(`insert into public.item (household_id, name, category_id, location, tracking, shelf_life_days, basic_status) values\n` +
      needed.map(n => { const r = ruleFor(n); return `  (${H}, ${q(n)}, ${catRef(r.category)}, ${q(r.location)}, ${q(r.tracking)}, ${r.tracking === 'frisch' ? q(r.days ?? 7) : 'null'}, ${r.tracking === 'basic' ? "'ok'" : 'null'})`; }).join(',\n') +
      '\non conflict (household_id, name) do nothing;');
  }
  out.push('\n-- Rezepte (vorhandene bleiben, wie sie sind)');
  out.push(`insert into public.recipe (household_id, name, aliases, tags, cuisine, servings, minutes, note, reviewed) values\n` +
    [...recipes.values()].map(r => `  (${H}, ${q(r.name)}, ${arr(r.aliases)}, ${arr(r.tags)}, ${q(r.cuisine)}, 2, ${q(r.minutes)}, ${q(r.note)}, false)`).join(',\n') +
    '\non conflict (household_id, name) do nothing;');

  for (const d of drafts) {
    const R = recipeRef(d.name);
    out.push(`\n-- Entwurf: ${d.name}`);
    out.push(`insert into public.recipe_step (household_id, recipe_id, pos, text)\nselect ${H}, ${R}, v.pos, v.text from (values\n` +
      d.steps.map((t, i) => `  (${i + 1}, ${q(t)})`).join(',\n') +
      `\n) as v(pos, text)\nwhere not exists (select 1 from public.recipe_step s where s.recipe_id = ${R});`);
    out.push(`insert into public.recipe_ingredient (household_id, recipe_id, item_id, category_id, amount, unit, optional, step_id, pos, note)\n` +
      `select ${H}, ${R}, v.item_id, v.category_id, v.amount, v.unit, v.optional, (select id from public.recipe_step s where s.recipe_id = ${R} and s.pos = v.step), v.pos, v.note from (values\n` +
      d.ingredients.map(([name, amount, unit, step, o = {}], i) =>
        `  (${o.slot ? 'null::uuid' : itemRef(name)}, ${o.slot ? catRef(name) : 'null::uuid'}, ${amount == null ? 'null::numeric' : amount + '::numeric'}, ${q(unit)}, ${o.optional ? 'true' : 'false'}, ${step}, ${i}, ${q(o.note)})`).join(',\n') +
      `\n) as v(item_id, category_id, amount, unit, optional, step, pos, note)\nwhere not exists (select 1 from public.recipe_ingredient x where x.recipe_id = ${R});`);
  }

  out.push('\n-- Plan-Historie: ersetzt frühere Importe, Einträge aus der App bleiben');
  out.push(`delete from public.plan_entry where household_id = ${H} and source = 'historie';`);
  for (let i = 0; i < entries.length; i += 200) {
    out.push(`insert into public.plan_entry (id, household_id, date, meal, kind, recipe_id, item_id, leftover_of, status, note, deviations, source, raw_text) values\n` +
      entries.slice(i, i + 200).map(e => `  (${q(e.id)}, ${H}, ${q(e.date)}, ${q(e.meal)}, ${q(e.kind)}, ${e.recipe ? recipeRef(e.recipe) : 'null'}, ${e.item ? itemRef(e.item) : 'null'}, ${e.leftover ? q(e.leftover) : 'null'}, 'gegessen', ${q(e.note)}, ${q(JSON.stringify(e.deviations))}::jsonb, 'historie', ${q(e.raw)})`).join(',\n') + ';');
  }
  out.push('\ncommit;');
  out.push(`\n-- Kontrolle: so viele Einträge/Rezepte sollten es sein\nselect (select count(*) from public.plan_entry where source = 'historie') as planeintraege_${entries.length},\n       (select count(*) from public.recipe) as rezepte_mind_${recipes.size};`);
  return { sql: out.join('\n') + '\n', stats, entries, recipes: [...recipes.values()] };
}
