-- LEMBAS – Prüfung nach dem Setup (im Supabase SQL Editor ausführen, ändert nichts).
-- Jede Zeile muss in der Spalte „ok“ true zeigen.

with t as (
  select c.relname as tabelle, c.relrowsecurity as rls
  from pg_class c join pg_namespace n on n.oid = c.relnamespace
  where n.nspname = 'public' and c.relkind = 'r'
)
select tabelle,
       rls                                                           as rls_an,
       has_table_privilege('authenticated', 'public.' || tabelle, 'select') as eingeloggt_lesen,
       not has_table_privilege('anon', 'public.' || tabelle, 'select')      as anonym_gesperrt,
       rls
         and has_table_privilege('authenticated', 'public.' || tabelle, 'select')
         and not has_table_privilege('anon', 'public.' || tabelle, 'select') as ok
from t
union all
select 'Mitglieder (2 erwartet, ohne Platzhalter)', null, null, null,
       (select count(*) = 2 and bool_and(email not like '\_\_%') from public.member)
union all
select 'Realtime: shopping_item', null, null, null,
       exists (select 1 from pg_publication_tables where pubname = 'supabase_realtime' and tablename = 'shopping_item')
order by 1;
