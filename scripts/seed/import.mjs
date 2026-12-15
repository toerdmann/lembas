// Erzeugt seed_import.sql aus den privaten Seed-Dateien. Die Dateien bleiben außerhalb des Repos.
// Aufruf:  node scripts/seed/import.mjs <Ordner mit seed/ und M0_Zusammenfuehrung.csv>
//   liest   <Ordner>/seed/essensplan_historie.csv, <Ordner>/seed/gerichte_liste.csv, <Ordner>/M0_Zusammenfuehrung.csv
//   schreibt <Ordner>/seed/seed_import.sql
import { readFileSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { buildSeed, parseCsv } from './build.mjs';
import { DRAFTS, EXTRA_ITEMS } from './entwuerfe.mjs';

const dir = process.argv[2];
if (!dir) { console.error('Ordner fehlt: node scripts/seed/import.mjs <Ordner>'); process.exit(1); }
const read = p => parseCsv(readFileSync(join(dir, p), 'utf8'));
const { sql, stats } = buildSeed({
  history: read('seed/essensplan_historie.csv'),
  merge: read('M0_Zusammenfuehrung.csv'),
  wishes: read('seed/gerichte_liste.csv'),
  drafts: DRAFTS,
  extraItems: EXTRA_ITEMS
});
if (stats.unmapped.length) { console.error('Ohne Zuordnung:', [...new Set(stats.unmapped)].length, 'Rohtexte – erst die Tabelle ergänzen.'); process.exit(1); }
const target = join(dir, 'seed', 'seed_import.sql');
writeFileSync(target, sql);
console.log(`${stats.entries} Planeinträge, ${stats.recipes} Rezepte, ${stats.drafts} Entwürfe, ${stats.skipped} leere Einträge übersprungen → ${target}`);
