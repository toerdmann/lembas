#!/usr/bin/env bash
# Startet alle Tests. Aufruf im Repo-Ordner:  bash tests/run.sh   (einmalig vorher: npm install && npx playwright install chromium)
#   Syntax  – node --check für alle Skripte
#   Logik   – Suche, Vorschläge, Datumslogik, Buchungsplanung (reines Node)
#   Umbau   – altes Rezept-Schema mit erfundenen Daten → Familien, Varianten, Slots (Abbruch ohne Änderung, wiederholbar)
#   Speichern – Gericht speichern und zurücknehmen in echtem Postgres (Slots, Varianten, Historie)
#   Schema  – supabase/schema.sql in echtem Postgres (PGlite): RLS, Grants, Trennung nach Haushalt
#   Browser – App im iPhone-Format mit nachgebautem Supabase: Login, Tabs, Prüfung, Offline-Start, Vorrat inkl. Realtime, Gerichte + Kochmodus
set -euo pipefail
cd "$(dirname "$0")/.."
[ -d node_modules ] || npm install --no-fund --no-audit

echo "### Syntax"
for f in sw.js $(find js scripts tests -name '*.js' -o -name '*.mjs' | sort); do node --check "$f"; done
echo "OK"

# Geänderte oder neue App-Dateien? Dann neue Version (Cache-Name im Service Worker).
if [ -n "$(git status --porcelain -- index.html style.css config.js manifest.webmanifest js icons 2>/dev/null)" ]; then bash scripts/bump.sh; fi

echo "### Logik"
node tests/logic.test.mjs | grep -v '^OK'
echo "### Schema"
node tests/schema.test.mjs | grep -v '^OK'
echo "### Speichern"
node tests/speichern.test.mjs | grep -v '^OK'
echo "### Umbau"
node tests/umbau.test.mjs | grep -v '^OK'
echo "### Aufräumen"
node tests/aufraeumen.test.mjs | grep -v '^OK'
echo "### Browser"
node tests/smoke.mjs | grep -v '^OK'
node tests/vorrat.mjs | grep -v '^OK'
node tests/gerichte.mjs | grep -v '^OK'
