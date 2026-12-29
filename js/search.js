// Unscharfe Suche über Namen und Aliase („schni“ findet Schnitzel, „susskartofel“ findet Süßkartoffeln)
// und Vorschläge für neue Artikel (Kategorie, Tracking, Lagerort, Haltbarkeit).

export const norm = s => String(s || '').toLowerCase()
  .replace(/ä/g, 'ae').replace(/ö/g, 'oe').replace(/ü/g, 'ue').replace(/ß/g, 'ss')
  .normalize('NFD').replace(/[̀-ͯ]/g, '')
  .replace(/[^a-z0-9]+/g, ' ').trim();

// Levenshtein mit Abbruch, sobald die Distanz > max ist
function within(a, b, max) {
  if (Math.abs(a.length - b.length) > max) return false;
  let prev = Array.from({ length: b.length + 1 }, (_, i) => i);
  for (let i = 1; i <= a.length; i++) {
    const cur = [i];
    let best = i;
    for (let j = 1; j <= b.length; j++) {
      cur[j] = Math.min(prev[j] + 1, cur[j - 1] + 1, prev[j - 1] + (a[i - 1] === b[j - 1] ? 0 : 1));
      best = Math.min(best, cur[j]);
    }
    if (best > max) return false;
    prev = cur;
  }
  return prev[b.length] <= max;
}

function scoreText(q, text) {
  const t = norm(text);
  if (!t) return 0;
  if (t === q) return 100;
  if (t.startsWith(q)) return 90;
  const words = t.split(' ');
  if (words.some(w => w.startsWith(q))) return 80;
  if (t.replace(/ /g, '').includes(q.replace(/ /g, ''))) return 60;
  // Tippfehler: ab 4 Zeichen 1 Fehler, ab 7 Zeichen 2 Fehler – gegen Wortanfänge gleicher Länge
  const max = q.length >= 7 ? 2 : q.length >= 4 ? 1 : 0;
  if (max && words.some(w => within(q, w.slice(0, q.length), max) || within(q, w, max))) return 40;
  return 0;
}

export function scoreItem(query, item) {
  const q = norm(query);
  if (!q) return 0;
  const name = scoreText(q, item.name);
  const alias = Math.max(0, ...(item.aliases || []).map(a => scoreText(q, a) - 5));
  return Math.max(name, alias);
}

export function search(query, items, limit = 8) {
  return items
    .filter(i => !i.archived)
    .map(i => ({ item: i, score: scoreItem(query, i) }))
    .filter(r => r.score > 0)
    .sort((a, b) => b.score - a.score || a.item.name.localeCompare(b.item.name, 'de'))
    .slice(0, limit)
    .map(r => r.item);
}

/* ---------- Vorschlag für einen neuen Artikel ---------- */
// Reihenfolge zählt: der erste Treffer gewinnt.
const RULES = [
  [/tiefkuehl|\btk\b|pommes|\beis\b|sorbet/, { category: 'TK', tracking: 'vorrat', location: 'tk' }],
  [/tofu|hack|gyros|seitan|tempeh|schnitzel|nugget|bratling|patty|patties|veggie|vegan.*(wurst|aufschnitt)|salami|wurst|falafel/, { category: 'Protein', tracking: 'frisch', location: 'kuehlschrank', days: 14 }],
  [/kaese|joghurt|quark|sahne|creme|skyr|mozzarella|feta|halloumi|butter|margarine|frischkaese/, { category: 'Milchprodukte & Käse', tracking: 'frisch', location: 'kuehlschrank', days: 14 }],
  [/drink|(?<!kokos)milch|hafer/, { category: 'Pflanzendrinks', tracking: 'vorrat', location: 'vorrat' }],
  // Gewürze vor Gemüse: „Koriander gemahlen“ ist ein Basic, frischer Koriander nicht
  [/\b(gewuerz)?nelken?\b|kurkuma|kuemmel\b|kardamom|\bmuskat(nuss|bluete)?\b|lorbeer|masala|sternanis|\banis\b|\bpiment\b|rosmarin\b|thymian\b|majoran|oregano|bohnenkraut|\bsafran\b|\bsumach?\b|zatar|bockshornklee|cayenne|(koriander|ingwer|fenchel|senf|knoblauch|zwiebel) ?(samen|saat|koerner|pulver|gemahlen)/, { category: 'Gewürze & Basics', tracking: 'basic', location: 'vorrat' }],
  [/salat|kohl|pilz|lauch|gemuese|spargel|aubergine|fenchel|ruebe|rettich|radieschen|kraeuter|petersilie|basilikum|koriander|ingwer|chili frisch|mangold|pak choi|erbsen frisch|bohnen gruen|zuckerschoten|okra/, { category: 'Gemüse', tracking: 'frisch', location: 'kuehlschrank', days: 7 }],
  [/beere|birne|traube|orange|mandarine|mango|kiwi|melone|ananas|pfirsich|nektarine|pflaume|kirsche|obst/, { category: 'Obst', tracking: 'frisch', location: 'vorrat', days: 7 }],
  [/brot|broetchen|toast|baguette|croissant|ciabatta|fladen|teig|wrap|tortilla/, { category: 'Brot & Backwaren', tracking: 'frisch', location: 'vorrat', days: 5 }],
  [/nudel|pasta|spaghetti|penne|reis|getreide|bulgur|graupen|polenta|gnocchi|tortellini/, { category: 'Nudeln & Getreide', tracking: 'vorrat', location: 'vorrat' }],
  [/gewuerz|pulver|salz|pfeffer|oel\b|essig|sauce|sosse|bruehe|senf|ketchup|mayo|paste|zucker|mehl|staerke|hefe|backpulver|vanille|zimt|curry/, { category: 'Gewürze & Basics', tracking: 'basic', location: 'vorrat' }],
  [/dose|konserve|glas|bohnen|linsen|kichererbsen|mais|tomaten passiert|gehackt|kokos|mus\b|marmelade|honig|sirup|nuss|nuesse|kerne/, { category: 'Konserven & Vorrat', tracking: 'vorrat', location: 'vorrat' }],
  [/chips|schoko|keks|gummi|lakritz|riegel|cracker|popcorn|praline|bonbon/, { category: 'Snacks', tracking: 'vorrat', location: 'vorrat' }],
  [/cola|saft|limo|wasser|bier|wein|kaffee|tee\b|sprudel|schorle|energy/, { category: 'Getränke', tracking: 'vorrat', location: 'vorrat' }],
  [/tuecher|papier|spuel|muell|seife|shampoo|folie|reiniger|schwamm|batterie|zahnpasta|deo|waschmittel|kerze/, { category: 'Haushalt/Non-Food', tracking: 'nicht_tracken', location: 'vorrat' }]
];
const DEFAULT = { category: 'Konserven & Vorrat', tracking: 'vorrat', location: 'vorrat' };

// Regel nach Stichwort: { category (Name), tracking, location, days } – auch für den Seed-Import
export const ruleFor = name => (RULES.find(([re]) => re.test(norm(name))) || [null, DEFAULT])[1];

// Liefert { category_id, tracking, location, shelf_life_days, emoji } für einen neuen Namen.
// Zuerst: ein vorhandener Artikel, dessen Name als Wort im neuen Namen steckt („Bio Paprika rot“ → wie Paprika).
export function suggestFor(name, items, categories) {
  const n = norm(name);
  const words = new Set(n.split(' '));
  const similar = items
    .filter(i => !i.archived && norm(i.name).split(' ').every(w => words.has(w)))
    .sort((a, b) => b.name.length - a.name.length)[0];
  if (similar) {
    return { category_id: similar.category_id, tracking: similar.tracking, location: similar.location,
      shelf_life_days: similar.shelf_life_days, emoji: similar.emoji };
  }
  const rule = ruleFor(name);
  const cat = categories.find(c => c.name === rule.category) || categories[0];
  return { category_id: cat?.id ?? null, tracking: rule.tracking, location: rule.location,
    shelf_life_days: rule.tracking === 'frisch' ? rule.days ?? 7 : null, emoji: cat?.emoji ?? null };
}
