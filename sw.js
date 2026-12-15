// LEMBAS – Service Worker
// App-Dateien: erst Netz (mit Revalidierung, max. 3 s), sonst Cache → Updates kommen sofort an, offline startet die App trotzdem.
// supabase-js vom CDN: Cache zuerst (Adresse enthält die feste Version). Supabase-API: nie cachen.
// CACHE wird von scripts/bump.sh gesetzt; jede neue Version legt einen neuen Cache an und räumt alte weg.
const CACHE = 'lembas-202612150730';
const CDN = ['https://cdn.jsdelivr.net/npm/@supabase/supabase-js@2.120.0/dist/umd/supabase.js'];
// Alle App-Dateien (tests/smoke.mjs prüft, dass die Liste vollständig ist)
const APP = [
  './', 'style.css', 'config.js', 'manifest.webmanifest',
  'icons/icon.svg', 'icons/icon-192.png', 'icons/icon-512.png', 'icons/icon-maskable-512.png', 'icons/apple-touch-icon.png',
  'js/main.js', 'js/ui.js', 'js/sb.js', 'js/auth.js', 'js/nav.js', 'js/version.js',
  'js/store.js', 'js/ledger.js', 'js/stock.js', 'js/search.js', 'js/dates.js', 'js/basics.js', 'js/itemsheet.js', 'js/recipes.js',
  'js/views/empty.js', 'js/views/vorrat.js', 'js/views/plan.js', 'js/views/kochen.js', 'js/views/einkaufen.js', 'js/views/mehr.js', 'js/views/katalog.js', 'js/views/rezept.js', 'js/views/rezepteditor.js', 'js/views/kochmodus.js'
];

self.addEventListener('install', e => {
  e.waitUntil((async () => {
    const cache = await caches.open(CACHE);
    await cache.addAll([...APP.map(u => new Request(u, { cache: 'reload' })), ...CDN]);
    await self.skipWaiting();
  })());
});

self.addEventListener('activate', e => {
  e.waitUntil((async () => {
    for (const key of await caches.keys()) if (key.startsWith('lembas-') && key !== CACHE) await caches.delete(key);
    await self.clients.claim();
  })());
});

const ROOT = new URL('./', self.location).href;
const wait = ms => new Promise(resolve => setTimeout(resolve, ms));

async function networkFirst(req) {
  const cache = await caches.open(CACHE);
  const url = new URL(req.url);
  url.search = '';
  // Seitenaufrufe (auch index.html) liegen unter der Startadresse './'
  const key = req.mode === 'navigate' || url.href === ROOT + 'index.html' ? ROOT : url.href;
  const net = fetch(url.href, { cache: 'no-cache', credentials: 'same-origin' }).then(async res => {
    if (res.ok) await cache.put(key, res.clone());
    return res;
  });
  const cached = await cache.match(key);
  if (!cached) return net.catch(() => Response.error());
  // Langsames Netz (Funkloch): nach 3 s die Version aus dem Cache nehmen
  return Promise.race([net, wait(3000).then(() => cached)]).catch(() => cached);
}

async function cacheFirst(req) {
  const cache = await caches.open(CACHE);
  const hit = await cache.match(req.url);
  if (hit) return hit;
  const res = await fetch(req.url);
  if (res.ok) await cache.put(req.url, res.clone());
  return res;
}

self.addEventListener('fetch', e => {
  const req = e.request;
  if (req.method !== 'GET') return;
  const url = new URL(req.url);
  if (url.origin === self.location.origin) e.respondWith(networkFirst(req));
  else if (CDN.includes(url.href)) e.respondWith(cacheFirst(req));
});
