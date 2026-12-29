-- LEMBAS - Nachtrag: Nelken und Kurkuma sind Gewuerze (Basic), nicht Konserven. Mehrfach ausfuehrbar.
-- Nur einfache Zeichen, Umlaute und Emoji als Codes (Zwischenablage). Das Emoji wechselt nur, wenn es noch die geerbte Dose ist.
update public.item i
   set category_id = c.id, tracking = 'basic', basic_status = coalesce(i.basic_status, 'ok'), location = 'vorrat', shelf_life_days = null,
       emoji = case when i.emoji is null or i.emoji = U&'\+01F96B' then U&'\+01F33F' else i.emoji end
  from public.category c
 where i.household_id = '00000000-0000-0000-0000-000000000001' and i.name in ('Nelken', 'Kurkuma')
   and c.household_id = i.household_id and c.name = U&'Gew\00FCrze & Basics'
   and (i.tracking <> 'basic' or i.category_id is distinct from c.id);

-- Kontrolle: zwei Zeilen, beide "basic"
select i.name, i.emoji, i.tracking, i.basic_status, c.name as kategorie
  from public.item i left join public.category c on c.id = i.category_id
 where i.name in ('Nelken', 'Kurkuma') order by i.name;
