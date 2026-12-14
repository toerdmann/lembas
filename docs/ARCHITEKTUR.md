# LEMBAS – Architektur und Änderungsleitfaden

## Grundsatz
Wie MovieDude: statische Seite ohne Build, GitHub Pages, Supabase als Datenbank mit Zugriffsregeln (RLS).
Unterschied: native ES-Module statt globaler Skripte, dazu PWA (Manifest, Service Worker) für den iPhone-Homescreen.

## Dateien
| Datei | Inhalt |
|---|---|
| `index.html` | Rahmen: Einstiegsseiten (Laden, nicht eingerichtet, Login, kein Zugang), App mit Bottom-Navigation. Lädt `config.js`, supabase-js (jsDelivr, Version fest) und `js/main.js` als Modul. |
| `style.css` | Design-Tokens oben (Palette, Dark Mode), danach Bausteine. |
| `config.js` | Supabase-URL + Publishable Key (öffentlich ok). Leer = Hinweis „nicht eingerichtet“. |
| `manifest.webmanifest`, `icons/` | Homescreen-App. Icons aus `icons/icon.svg` per `node scripts/icons.mjs`. |
| `sw.js` | Service Worker: App-Dateien erst Netz (max. 3 s), sonst Cache; supabase-js Cache zuerst; Supabase-API nie gecacht. |
| `js/main.js` | Start: Service Worker, Netz-Hinweis, Anmeldung, dann Navigation. |
| `js/auth.js` | Login (Mail + Passwort), `claim_member`, letzter Mitglieds-Eintrag im Gerät (Offline-Start), Abmelden, Passwort ändern. |
| `js/sb.js` | Supabase-Client, Tabellenliste, Verbindungsprüfung (Grants/RLS). |
| `js/nav.js` | Bottom-Navigation, Bereich im Hash (`#plan`). |
| `js/ui.js` | DOM-Helfer (`$`, `el`, `toast`, `showScreen`, `load`/`save`). |
| `js/views/*.js` | Ein Modul pro Bereich mit `render(root, ctx)`. |
| `supabase/schema.sql` | Komplettes Schema inkl. RLS und Grants, mehrfach ausführbar. Mail-Platzhalter `__TOBI_EMAIL__`, `__SARAH_EMAIL__`. |
| `supabase/check.sql` | Prüfabfrage nach dem Setup (RLS an, Grants da, anonym gesperrt, Mitglieder, Realtime). |
| `tests/` | `run.sh` (alles), `schema.test.mjs` (PGlite), `smoke.mjs` (Playwright, Supabase nachgebaut). |

## Datenmodell (Kurzfassung)
Alle Tabellen hängen an `household_id` (Standardwert `my_household()`), RLS: nur der eigene Haushalt.
- `household`, `member` (Gästeliste; `claim_member()` verknüpft per Mail-Adresse beim Login)
- `category` (sort = Laufweg im Laden), `item` (Katalog: Aliase, Lagerort, Tracking-Klasse frisch/vorrat/basic/nicht_tracken, Haltbarkeit, Packungsgröße, Basic-Status)
- `stock` (Chargen: Packungen in 0,5er-Schritten, Ablaufdatum, TK pausiert über `days_left_at_freeze`)
- `recipe`, `recipe_step`, `recipe_ingredient` (Artikel ODER Kategorie-Slot; `reviewed=false` = ungeprüft)
- `fixed_slot` (Wochentag ISO 1–7, alle n Wochen ab `anchor_date`), `plan_entry` (kochen/reste/fertig/nicht_kochen, Status, Abweichungen pro Person)
- `shopping_item` (Artikel ODER Freitext; berechnet, aber gespeichert → offline + Realtime)
- `external_mapping` (ab Etappe 2), `event_log` (Rückgängig über `batch_id`)

Realtime: `item`, `stock`, `plan_entry`, `shopping_item`.

## Häufige Änderungen – wo?
- **Neuer Bereich/Screen**: Modul in `js/views/`, in `TABS` (`js/nav.js`) bzw. vom Bereich aus aufrufen, Datei in `APP` (`sw.js`).
- **Neue Tabelle/Spalte**: `supabase/schema.sql` (idempotent), `TABLES` in `js/sb.js`, Test in `tests/schema.test.mjs`, Mock in `tests/smoke.mjs`.
- **Palette**: nur die Tokens oben in `style.css`.

## Stolperfallen
- iOS-Homescreen-Apps haben eigenen Speicher (getrennt von Safari) → kein Magic Link, Session liegt in `localStorage` (`lembas.auth`).
- Supabase verschickt im Gratis-Tarif nur wenige Mails pro Stunde → Konten legt Tobi im Dashboard an.
- Supabase pausiert Gratis-Projekte nach 7 Tagen ohne Nutzung → im Dashboard wieder starten.
- Laut Berichten brauchen neue Supabase-Projekte seit 2026 explizite Grants für die Data API → stehen in `schema.sql`, Prüfung per `check.sql` und „Mehr → Datenbank prüfen“.
- GitHub Pages cacht Dateien ~10 Min.; der Service Worker fragt mit `no-cache` nach, Updates kommen daher beim nächsten Öffnen.
