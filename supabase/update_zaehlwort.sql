-- LEMBAS – Nachtrag M2: Zählwort pro Artikel (Packung, Stück, Bund, Glas, Dose)
-- Einmal im Supabase SQL Editor ausführen (nach katalog.sql). Ändert nur Artikel des Startkatalogs,
-- die noch auf „Packung“ stehen; danach stellt ihr das Wort im Artikel-Sheet um.
alter table public.item add column if not exists count_unit text not null default 'packung'
  check (count_unit in ('packung', 'stueck', 'bund', 'glas', 'dose'));

update public.item i set count_unit = w.unit
from (values
  ('Paprika', 'stueck'),
  ('Salat', 'stueck'),
  ('Brokkoli', 'stueck'),
  ('Blumenkohl', 'stueck'),
  ('Zucchini', 'stueck'),
  ('Gurke', 'stueck'),
  ('Kohlrabi', 'stueck'),
  ('Lauch', 'stueck'),
  ('Avocado', 'stueck'),
  ('Kürbis', 'stueck'),
  ('Süßkartoffeln', 'stueck'),
  ('Sellerie', 'stueck'),
  ('Zitronen', 'stueck'),
  ('Bananen', 'stueck'),
  ('Äpfel', 'stueck'),
  ('Brötchen', 'stueck'),
  ('Brot', 'stueck'),
  ('Frühlingszwiebeln', 'bund'),
  ('Preiselbeeren', 'glas'),
  ('Erdnussbutter', 'glas'),
  ('Rotkohl', 'glas'),
  ('Gehackte Tomaten', 'dose'),
  ('Kichererbsen', 'dose'),
  ('Kidneybohnen', 'dose'),
  ('Weiße Bohnen', 'dose'),
  ('Mais', 'dose'),
  ('Kokosmilch', 'dose')
) as w(name, unit)
where i.name = w.name and i.count_unit = 'packung';
