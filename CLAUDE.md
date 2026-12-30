# LEMBAS – Projektnotizen für Claude

Details zu Aufbau und Änderungen: `docs/ARCHITEKTUR.md`. Ideen außerhalb des Auftrags: `IDEEN.md`.

Private Haushalts-App von Tobi und Sarah: Vorrat, Plan, Kochen, Einkauf. Sprache: Deutsch, locker, kurz.
Tobi ist Designer, kein Vollzeit-Entwickler: Entscheidungen kurz und verständlich erklären.
Live: https://toerdmann.github.io/lembas/ (GitHub Pages, Branch `main`, Root). Repo öffentlich.

## Arbeitsweise
- Bauauftrag mit Meilensteinen M0–M6 liegt bei Tobi (nicht im Repo). Pro Meilenstein: bauen, testen, Checkliste „So testest du das“, dann auf Freigabe warten.
- Kein Scope Creep: Was nicht im Auftrag steht, kommt nach `IDEEN.md`.
- Ersetzen statt anflanschen: Altes löschen, kein toter Code.
- Keine bezahlten Dienste, keine KI-API.
- Unklar oder zwei gleich gute Wege → kurz fragen.

## STAND.md (für ABIDE)
ABIDE ist Tobis („Dude“) persönliches Assistenzsystem und liest von diesem Projekt nur `STAND.md` im Repo-Root. Es gibt genau eine; vorhandene nur ergänzen.
- Ganz oben steht der Abschnitt `## Für ABIDE`, höchstens 13 Zeilen, einfache Worte, mit genau diesen Punkten:
  - Aktualisiert: JJJJ-MM-TT
  - Stand: ein bis zwei Sätze, trennt Gebautes von dem, was Tobi schon getestet hat
  - Zuletzt fertig: was seit dem letzten Mal erledigt wurde
  - Als Nächstes: höchstens 3 Punkte
  - Termine und Fristen: mit Datum, sonst „keine“
  - Wartet auf Dude: was nur er entscheiden oder tun kann, sonst „nichts“
- Darunter darf stehen, was das Projekt selbst braucht. ABIDE liest das nur auf Nachfrage.
- Am Ende jeder Session aktualisieren, auch mit dem, was Tobi nur im Chat erledigt gemeldet hat. Danach committen und pushen.
- Keine Passwörter, Zugangsdaten oder privaten Details: Das Repo ist öffentlich.

## Regeln
- Vor jedem Commit: `bash tests/run.sh` (Syntax, Logik, Schema-Test in PGlite, Browser-Tests mit Playwright). Neue Features bekommen Checks in `tests/`.
- Commits immer als `toerdmann <340679489+toerdmann@users.noreply.github.com>` (im Repo lokal gesetzt), nie mit Gmail-Adresse.
- Keine echten Mail-Adressen, Namen von Freunden oder Rohdaten (Essensplan, Bons) ins Repo – `seed/` ist ignoriert.
- Schema-Änderungen: idempotent an `supabase/schema.sql` anhängen, im Test prüfen, Tobi den Block zum Ausführen im SQL Editor geben (Claude hat keinen Zugriff auf Supabase).
- Neue App-Datei → in `APP` in `sw.js` eintragen (der Browser-Test prüft das).
- Datenänderungen immer über `ledger.act()` (Protokoll + Rückgängig), Planung als reine Funktion in `js/stock.js`.
- Version/Cache-Name setzt `scripts/bump.sh` (läuft in `tests/run.sh`, sobald App-Dateien geändert sind).
