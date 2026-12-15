# Ideen (nicht im Auftrag – erst nach Absprache)

- **Kochmodus-Timer bei gesperrtem Handy:** iOS hält Web-Apps im Hintergrund an. Ein Wecker trotz Sperre ginge nur mit Web Push (braucht Server-Logik, z. B. Edge Function). In Etappe 1 läuft der Timer, solange der Bildschirm an ist.
- **Supabase-Pause verhindern:** Gratis-Projekte pausieren nach 7 Tagen ohne Nutzung (z. B. Urlaub). Ein wöchentlicher Ping (Supabase Cron oder GitHub Action) könnte das verhindern.
- **Vorrat offline buchen:** Buchungen ohne Netz in eine Warteschlange legen und später senden. In Etappe 1 bewusst nur online (Konflikte zwischen zwei Handys vermeiden); die Einkaufsliste wird in M5 offline-fähig.
- **Rückgängig über die Sitzung hinaus:** Das Protokoll (`event_log`) enthält alles, um auch nach Neustart oder vom anderen Handy aus rückgängig zu machen – z. B. als Verlauf unter „Mehr“.
- **Mehrere Timer mit Namen:** Im Kochmodus heißt ein Timer wie die Zeit im Text („12 Min“). Schöner wäre der Schritt als Name („Pizza im Ofen“).
- **Rezepte aus Links importieren:** Zutaten/Schritte aus einer Rezept-URL vorschlagen lassen – bräuchte einen Server oder eine KI-API, beides nicht in Etappe 1.
- **Rezept-Editor am Desktop komfortabler:** Auf breiten Bildschirmen zweispaltig (links Zutaten, rechts Schritte), Zutaten per Tastatur in einer Zeile („200 g Feta“ + Enter), Schritte per Drag & Drop sortieren. Reine Layout-/Bedien-Verbesserung, keine neuen Daten.
- **Rezept per Copy-Paste übernehmen:** Rezepttext einfügen → Vorschlag für Zutaten (Menge, Einheit, Katalogartikel) und Schritte, danach normal im Editor prüfen. Zwei Wege: (a) ohne KI direkt in der App – Zeilen wie „200 g Feta“ lassen sich zuverlässig erkennen, Fließtext-Rezepte weniger; (b) mit KI deutlich besser, braucht aber eine KI-API (nicht in Etappe 1). Übergangsweise: Rezept an Claude im Chat geben, Claude erzeugt daraus ein Import-SQL wie bei den Entwürfen.
