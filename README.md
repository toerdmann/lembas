# LEMBAS

Private Haushalts-App: **L**ebensmittel · **E**inkauf · **M**ahlzeiten · **B**estand · **A**blaufdaten · **S**peiseplan.
Statische Web-App (PWA) für den iPhone-Homescreen, Daten in Supabase.

## Einrichtung (einmalig)
1. Supabase-Projekt anlegen, `supabase/schema.sql` mit echten Mail-Adressen statt der Platzhalter im SQL Editor ausführen, danach `supabase/check.sql` (alles `true`).
2. Authentication: öffentliche Registrierung ausschalten, beide Konten mit Passwort anlegen.
3. Project URL + Publishable Key in `config.js` eintragen.

## Entwickeln
```bash
npm install && npx playwright install chromium   # einmalig, nur für Tests
bash tests/run.sh                                # vor jedem Commit
```
Details: `docs/ARCHITEKTUR.md`.
