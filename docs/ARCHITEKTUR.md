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
| `js/main.js` | Start: Service Worker, Netz-Hinweis, Anmeldung, Daten laden + Realtime, dann Navigation. |
| `js/store.js` | Gemeinsamer Datenstand (Kategorien, Artikel, Chargen, offene Einkaufszeilen), Laden, Realtime-Abo, `onChange`. |
| `js/stock.js` | Reine Buchungslogik ohne DOM/Netz: aus einer Aktion („+1“, „einfrieren“, „fast alle“) werden `ops` `{table, before, after}`. Getestet in `tests/logic.test.mjs`. |
| `js/ledger.js` | Führt `ops` aus, schreibt `event_log` (eine `batch_id` pro Aktion), Rückgängig, Toast mit „Rückgängig“. |
| `js/search.js` | Unscharfe Suche (Umlaute, Tippfehler, Aliase) und Vorschlag für Kategorie/Tracking neuer Artikel. |
| `js/dates.js` | Datumshelfer, Ampel (≤1 Tag rot, ≤3 bernstein). |
| `js/basics.js` | Basics-Chips (da → fast alle → leer), Packungsanzeige (½) und Zählwort pro Artikel (Packung/Stück/Bund/Glas/Dose). |
| `js/recipes.js` | Reine Gerichte-Logik: Verfügbarkeit (Ampel da / Ersatz / fast alle / fehlt, je Person und Variante, Unterrezepte mit hochgerechneten Mengen), „zuletzt gegessen“ je Gericht und Variante, Zeiten im Text, Liste mit Filtern, Speichern als `ops`. |
| `js/itemsheet.js` | Artikel-Sheet: Chargen (½-Schritte, Datum, Einfrieren/Auftauen), Katalogfelder bearbeiten. |
| `js/auth.js` | Login (Mail + Passwort), `claim_member`, letzter Mitglieds-Eintrag im Gerät (Offline-Start), Abmelden, Passwort ändern. |
| `js/sb.js` | Supabase-Client, Tabellenliste, Verbindungsprüfung (Grants/RLS). |
| `js/nav.js` | Bottom-Navigation, Bereich im Hash (`#plan`). Unterseiten ohne eigenen Tab (`SUBPAGES`, z. B. `#katalog` unter Mehr). |
| `js/ui.js` | DOM-Helfer (`$`, `el`, `toast`, `showScreen`, `load`/`save`, `searchField` = Suchfeld mit ×). |
| `js/views/*.js` | Ein Modul pro Bereich mit `render(root, ctx)`; Rückgabe = Aufräumfunktion. |
| `js/views/katalog.js` | Katalog unter Mehr: alle Artikel nach Kategorie, Filter, Tipp öffnet das Artikel-Sheet. |
| `js/views/kochen.js` | Gerichteliste: Suche, Filter (jetzt kochbar, lange nicht gegessen, ungeprüft, Tags). |
| `js/views/rezept.js` | Gericht im Detail (`#rezept/<id>`): Variante und Personen bzw. Portionen wählen (Auswahl gilt auch im Kochmodus), Zutaten mit Ampel und Text, Unterrezepte, Schritte, „ungeprüft“ bestätigen. |
| `js/views/rezepteditor.js` | Gericht anlegen/bearbeiten (`#bearbeiten/<id>`, `#bearbeiten/neu`): Schritte mit Art und Tipp, Zutaten als aufklappbare Karten (Alternativen, Rollen, pro Person), Varianten, Unterrezepte. Speichert alles in einem Schritt mit Rückgängig. |
| `js/views/kochmodus.js` | Kochmodus im Vollbild (`#kochmodus/<id>`): ein Schritt pro Screen, Unterrezepte zuerst, Schritt-Art und Tipp; Variante ohne eigene Schritte zeigt ihre Notiz als Anleitung; Timer, Display bleibt an, „fast alle“-Chips. |
| `supabase/schema.sql` | Komplettes Schema inkl. RLS und Grants, mehrfach ausführbar. Mail-Platzhalter `__TOBI_EMAIL__`, `__SARAH_EMAIL__`. |
| `supabase/katalog.sql` | Startkatalog: 14 Kategorien (Laufweg), ~110 Artikel. Mehrfach ausführbar, überschreibt nichts. |
| `supabase/update_zaehlwort.sql` | Nachtrag für bestehende Datenbanken: Spalte `item.count_unit` + Zählwörter für den Startkatalog. |
| `supabase/update_gewuerze.sql` | Nachtrag für bestehende Datenbanken: Nelken und Kurkuma auf Gewürze & Basics / Basic. |
| `supabase/aufraeumen_gerichte.sql` | Einmaliges Aufräumen der Gerichteliste (vor M4), direkt im SQL Editor ausführbar. Sicherung im Schema `sicherung_aufraeumen`. |
| `supabase/umbau_familien.sql`, `scripts/umbau.mjs` | Einmaliger Umbau M3.5 für die bestehende Datenbank: `node scripts/umbau.mjs <Ziel>` baut daraus und aus dem M3.5-Block in `schema.sql` ein Skript für den SQL Editor. Es sichert die alten Tabellen vorher im Schema `sicherung_m35`. |
| `supabase/check.sql` | Prüfabfrage nach dem Setup (RLS an, Grants da, anonym gesperrt, Mitglieder, Realtime). |
| `tests/` | `run.sh` (alles), `logic.test.mjs` (Node), `schema.test.mjs` (PGlite), `harness.mjs` (Webserver + nachgebautes Supabase inkl. Realtime), `smoke.mjs` (Grundgerüst), `vorrat.mjs` (Vorrat), `gerichte.mjs` (Gerichte + Kochmodus), `speichern.test.mjs` (Gericht speichern/zurücknehmen in PGlite), `umbau.test.mjs` (Rezepte-Umbau an erfundenen Altdaten), `pg.mjs` (PGlite-Helfer). |

## Datenmodell (Kurzfassung)
Alle Tabellen hängen an `household_id` (Standardwert `my_household()`), RLS: nur der eigene Haushalt.
- `household`, `member` (Gästeliste; `claim_member()` verknüpft per Mail-Adresse beim Login)
- `category` (sort = Laufweg im Laden), `item` (Katalog: Aliase, Lagerort, Tracking-Klasse frisch/vorrat/basic/nicht_tracken, Haltbarkeit, Packungsgröße, Basic-Status, Zählwort `count_unit` – nur Anzeige, gerechnet wird in ganzen/halben Einheiten)
- `stock` (Chargen: Packungen in 0,5er-Schritten, Ablaufdatum, TK pausiert über `days_left_at_freeze`)
- `recipe` (`reviewed=false` = ungeprüft; `is_sub` = Unterrezept, ggf. mit Basismenge wie 480 g Teig), `recipe_step` (`kind` aktiv/dranbleiben/nebenbei, `tip`)
- `recipe_ingredient` = Zeile/Slot (Name, Pflicht, pro Person, Schritt; `variant_id` = nur in dieser Variante) → `ingredient_option` (Artikel ODER Kategorie ODER Unterrezept, Menge, Rolle bevorzugt/geht_auch/extra, `member_id` = für wen). Einfache Zutat = Zeile ohne Namen mit genau einer Option.
- `recipe_variant` (benannte Vorauswahl, keine eigenen Schritte), `variant_choice` (gewählte Optionen); `plan_entry.variant_id`
- `fixed_slot` (Wochentag ISO 1–7, alle n Wochen ab `anchor_date`), `plan_entry` (kochen/reste/fertig/nicht_kochen, Status, Abweichungen pro Person)
- `shopping_item` (Artikel ODER Freitext; berechnet, aber gespeichert → offline + Realtime)
- `external_mapping` (ab Etappe 2), `event_log` (Rückgängig über `batch_id`)

Realtime: `item`, `stock`, `plan_entry`, `shopping_item`.

## Häufige Änderungen – wo?
- **Neuer Bereich/Screen**: Modul in `js/views/`, in `TABS` (`js/nav.js`) bzw. vom Bereich aus aufrufen, Datei in `APP` (`sw.js`).
- **Neue Tabelle/Spalte**: `supabase/schema.sql` (idempotent), `TABLES` in `js/sb.js` und `tests/harness.mjs`, Test in `tests/schema.test.mjs`.
- **Neue Aktion, die Daten ändert**: Planung als reine Funktion in `js/stock.js` bzw. `js/recipes.js` (gibt `ops` zurück), in der Ansicht über `act(kind, ops, meldung)` aus `js/ledger.js` buchen → Protokoll und Rückgängig gibt es dann automatisch.
- **Palette**: nur die Tokens oben in `style.css`.

## Datenfluss
Ansicht → `stock.js` plant `ops` → `ledger.act()` schreibt sie (online), protokolliert, zeigt „Rückgängig“ → `store.applyRow()` aktualisiert den Stand → `onChange` zeichnet neu.
Änderungen vom anderen Handy kommen per Realtime in `store.js` an. Beim Zurückkehren in die App wird alles neu geladen (Realtime-Lücken im Hintergrund).
Vorrat und Gerichte sind online-only; ohne Netz zeigen sie einen Hinweis.
Timer im Kochmodus laufen nur, solange die App offen ist (iOS stoppt Web-Apps im Hintergrund); der Ton braucht einen Tipp zum Freischalten – der Tipp auf die Zeit reicht.

## Stolperfallen
- SQL für Tobi in die Zwischenablage nur mit `LANG=en_US.UTF-8 pbcopy` – ohne UTF-8-Locale macht pbcopy aus „ü“ „√º“ und aus „°“ „¬∞“.
- `replaceChildren(null)` schreibt „null“ als Text – nur `el()` filtert leere Kinder, sonst `.filter(Boolean)`.
- iOS-Homescreen-Apps haben eigenen Speicher (getrennt von Safari) → kein Magic Link, Session liegt in `localStorage` (`lembas.auth`).
- Supabase verschickt im Gratis-Tarif nur wenige Mails pro Stunde → Konten legt Tobi im Dashboard an.
- Supabase pausiert Gratis-Projekte nach 7 Tagen ohne Nutzung → im Dashboard wieder starten.
- Laut Berichten brauchen neue Supabase-Projekte seit 2026 explizite Grants für die Data API → stehen in `schema.sql`, Prüfung per `check.sql` und „Mehr → Datenbank prüfen“.
- GitHub Pages cacht Dateien ~10 Min.; der Service Worker fragt mit `no-cache` nach, Updates kommen daher beim nächsten Öffnen.
