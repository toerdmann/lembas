# Ideen (nicht im Auftrag – erst nach Absprache)

- **Kochmodus-Timer bei gesperrtem Handy:** iOS hält Web-Apps im Hintergrund an. Ein Wecker trotz Sperre ginge nur mit Web Push (braucht Server-Logik, z. B. Edge Function). In Etappe 1 läuft der Timer, solange der Bildschirm an ist.
- **Supabase-Pause verhindern:** Gratis-Projekte pausieren nach 7 Tagen ohne Nutzung (z. B. Urlaub). Ein wöchentlicher Ping (Supabase Cron oder GitHub Action) könnte das verhindern.
- **Vorrat offline buchen:** Buchungen ohne Netz in eine Warteschlange legen und später senden. In Etappe 1 bewusst nur online (Konflikte zwischen zwei Handys vermeiden); die Einkaufsliste wird in M5 offline-fähig.
- **Rückgängig über die Sitzung hinaus:** Das Protokoll (`event_log`) enthält alles, um auch nach Neustart oder vom anderen Handy aus rückgängig zu machen – z. B. als Verlauf unter „Mehr“.
