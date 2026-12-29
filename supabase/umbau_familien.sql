-- LEMBAS – M3.5: Gerichte zu Familien zusammenlegen, Pizza und Pizzateig neu aufbauen. Nach dem M3.5-Block aus schema.sql.
-- Übernimmt Zutaten, Schritte und Notizen so, wie sie gerade in der Datenbank stehen. Bricht ab, wenn etwas nicht passt.
-- Ein zweiter Lauf ändert nichts. Für den SQL Editor mit scripts/umbau.mjs erzeugen (nur einfache Zeichen, eine Transaktion).

-- Artikel über Name oder Alias finden, sonst anlegen
create or replace function pg_temp.artikel(p_name text, p_kat text, p_emoji text, p_ort text, p_tracking text, p_tage int, p_zaehl text default 'packung') returns uuid
language plpgsql as $$
declare
  hh constant uuid := '00000000-0000-0000-0000-000000000001';
  gefunden uuid;
begin
  select i.id into gefunden from public.item i
   where i.household_id = hh and (lower(i.name) = lower(p_name) or (not i.archived and exists (select 1 from unnest(i.aliases) a where lower(a) = lower(p_name))))
   order by lower(i.name) = lower(p_name) desc, i.archived limit 1;
  if gefunden is not null then
    update public.item set archived = false where id = gefunden and archived;
    return gefunden;
  end if;
  insert into public.item (household_id, name, category_id, emoji, location, tracking, shelf_life_days, count_unit, basic_status)
  values (hh, p_name, (select c.id from public.category c where c.household_id = hh and c.name = p_kat), p_emoji, p_ort, p_tracking, p_tage, p_zaehl,
          case when p_tracking = 'basic' then 'ok' end)
  returning id into gefunden;
  return gefunden;
end
$$;

-- Zutatenzeile anlegen
create or replace function pg_temp.zeile(p_rezept uuid, p_pos int, p_schritt uuid, p_name text default null, p_pflicht boolean default true, p_pro_person boolean default false, p_notiz text default null) returns uuid
language sql as $$
  insert into public.recipe_ingredient (household_id, recipe_id, pos, step_id, name, required, per_person, note)
  values ('00000000-0000-0000-0000-000000000001', p_rezept, p_pos, p_schritt, p_name, p_pflicht, p_pro_person, p_notiz) returning id
$$;

do $$
declare
  hh constant uuid := '00000000-0000-0000-0000-000000000001';
  m record; quelle public.recipe; fam uuid; var uuid; fehlt text;
  tobi uuid; sarah uuid; pizza uuid; teig uuid; z uuid;
  s_teig text; s_ofen uuid; s_sosse uuid; s_belag uuid; schritt uuid;
begin
  if exists (select 1 from public.recipe_variant where household_id = hh and name = 'Greek') then
    raise notice 'Umbau ist schon gelaufen, nichts zu tun';
    return;
  end if;

  create temp table umbau (pos int, alt text, familie text, variante text) on commit drop;
  insert into umbau values
    (1, 'Greek Bowl', 'Wrap & Bowl', 'Greek'), (2, 'Burritos', 'Wrap & Bowl', 'Burrito'), (3, 'Halloumi-Wraps', 'Wrap & Bowl', 'Halloumi'),
    (4, 'Couscous-Bowl', 'Wrap & Bowl', 'Couscous'), (5, 'Chicken Wraps', 'Wrap & Bowl', 'Chicken'), (6, 'Cauliflower Wraps', 'Wrap & Bowl', 'Cauliflower'),
    (7, 'Cig Kôfte Wrap', 'Wrap & Bowl', 'Çiğ Köfte'), (8, 'Fajitas', 'Wrap & Bowl', 'Fajitas'), (9, 'Green Bowl', 'Wrap & Bowl', 'Green'),
    (10, 'Leftover Bowl', 'Wrap & Bowl', 'Leftover'), (11, 'Bowl', 'Wrap & Bowl', null), (12, 'Wraps', 'Wrap & Bowl', null),
    (1, 'Burger', 'Burger & Sandwiches', 'Burger'), (2, 'Burger & Wedges', 'Burger & Sandwiches', 'Burger & Wedges'),
    (3, 'Kidney Burger', 'Burger & Sandwiches', 'Kidneybohnen-Burger'), (4, 'Hot Dogs', 'Burger & Sandwiches', 'Hot Dogs'),
    (5, 'Philly Cheesesteak', 'Burger & Sandwiches', 'Philly Cheesesteak'),
    (1, 'Kohlrabischnitzel', 'Schnitzel', 'Kohlrabi'), (2, 'Sellerieschnitzel', 'Schnitzel', 'Sellerie'),
    (1, 'Kichererbsencurry', 'Curry', 'Kichererbsen'),
    (1, 'Brokkoli mit Satay-Soße', 'Teriyaki-Tofu', null);

  -- Erst prüfen, dann ändern (Meldungen ohne Umlaute: raise versteht keine U&-Texte)
  select string_agg(n, ', ') into fehlt
    from (select alt from umbau union select unnest(array['Pizza', 'Schnitzel', 'Curry', 'Ofenkartoffel', 'Teriyaki-Tofu mit Brokkoli & Reis'])) x(n)
   where not exists (select 1 from public.recipe r where r.household_id = hh and r.name = x.n);
  if fehlt is not null then raise exception 'Abbruch, nichts geaendert. Diese Gerichte fehlen (umbenannt?): %', fehlt; end if;

  select string_agg(n, ', ') into fehlt from unnest(array['Wrap & Bowl', 'Burger & Sandwiches', 'Teriyaki-Tofu', 'Pizzateig']) n
   where exists (select 1 from public.recipe r where r.household_id = hh and r.name = n);
  if fehlt is not null then raise exception 'Abbruch, nichts geaendert. Diese Namen sind schon vergeben: %', fehlt; end if;

  select string_agg(u.alt, ', ') into fehlt from umbau u join public.recipe r on r.household_id = hh and r.name = u.alt
   where u.variante is null and (exists (select 1 from public.recipe_step s where s.recipe_id = r.id) or exists (select 1 from public.recipe_ingredient i where i.recipe_id = r.id));
  if fehlt is not null then raise exception 'Abbruch, nichts geaendert. Diese Gerichte haben inzwischen Inhalt, sind aber als leer eingeplant: %', fehlt; end if;

  select id into tobi from public.member where household_id = hh and role = 'owner';
  select id into sarah from public.member where household_id = hh and role = 'partner';
  if tobi is null or sarah is null then raise exception 'Abbruch, nichts geaendert. Es fehlt ein Mitglied im Haushalt.'; end if;

  -- Familien
  insert into public.recipe (household_id, name, servings, reviewed) values (hh, 'Wrap & Bowl', 2, false), (hh, 'Burger & Sandwiches', 2, false);
  update public.recipe
     set name = 'Teriyaki-Tofu', aliases = aliases || array['Teriyaki-Tofu mit Brokkoli & Reis'],
         note = case when note like '%Geht auch mit Satay-Soße.%' then replace(note, 'Geht auch mit Satay-Soße.', 'Die Soße ist austauschbar.')
                     else concat_ws(E'\n', note, 'Die Soße ist austauschbar.') end
   where household_id = hh and name = 'Teriyaki-Tofu mit Brokkoli & Reis';

  for m in select * from umbau order by familie, pos loop
    select * into quelle from public.recipe where household_id = hh and name = m.alt;
    select id into fam from public.recipe where household_id = hh and name = m.familie;
    var := null;
    if m.variante is not null then
      -- Varianten haben keine Schritte: Zeit, Küche und Schritte wandern als Text in die Notiz
      insert into public.recipe_variant (household_id, recipe_id, name, pos, reviewed, note)
      values (hh, fam, m.variante, m.pos, quelle.reviewed, nullif(concat_ws(E'\n\n', quelle.note,
        nullif(concat_ws(' · ', quelle.minutes || ' Min', nullif(quelle.cuisine, 'Other')), ''),
        (select string_agg(row_number || '. ' || text, E'\n' order by row_number) from (select row_number() over (order by s.pos), s.text from public.recipe_step s where s.recipe_id = quelle.id) x)), ''))
      returning id into var;
    end if;
    update public.recipe_ingredient set recipe_id = fam, variant_id = var, step_id = null where recipe_id = quelle.id;
    update public.plan_entry set recipe_id = fam, variant_id = var where recipe_id = quelle.id;
    update public.fixed_slot set recipe_id = fam where recipe_id = quelle.id;
    -- Alter Name und Aliase bleiben über die Suche auffindbar. „Wunschliste“ und „≤30 Min“ gelten nicht für die ganze Familie.
    update public.recipe f
       set aliases = (select coalesce(array_agg(distinct a), '{}') from unnest(f.aliases || quelle.aliases || array[quelle.name]) a where a <> f.name),
           tags = (select coalesce(array_agg(distinct x), '{}') from unnest(f.tags || case when m.familie in ('Wrap & Bowl', 'Burger & Sandwiches') then quelle.tags else '{}' end) x
                    where x not in ('Wunschliste', '≤30 Min') or x = any(f.tags))
     where f.id = fam;
    delete from public.recipe where id = quelle.id;
  end loop;

  -- Ofenkartoffel: Varianten gab es bisher nur im Rohtext der Historie
  select id into fam from public.recipe where household_id = hh and name = 'Ofenkartoffel';
  for m in select * from (values (1, 'Curry'), (2, 'Gravy'), (3, 'Suppe')) v(pos, variante) loop
    insert into public.recipe_variant (household_id, recipe_id, name, pos) values (hh, fam, m.variante, m.pos) returning id into var;
    update public.plan_entry set variant_id = var where recipe_id = fam and raw_text = 'Ofenkartoffel ' || m.variante;
  end loop;
  -- Reste tragen die Variante des Essens, von dem sie stammen
  update public.plan_entry r set variant_id = p.variant_id from public.plan_entry p
   where r.leftover_of = p.id and r.recipe_id = p.recipe_id and r.variant_id is null and p.variant_id is not null;

  -- Pizzateig als Unterrezept: 480 g Teig = 300 g Mehl (÷ 1,6) + 180 ml Wasser (60 %)
  select id into pizza from public.recipe where household_id = hh and name = 'Pizza';
  select text into s_teig from public.recipe_step where recipe_id = pizza and text like 'Teig:%' order by pos limit 1;
  delete from public.recipe_step where recipe_id = pizza and text like 'Teig:%';
  insert into public.recipe (household_id, name, servings, is_sub, base_amount, base_unit, reviewed) values (hh, 'Pizzateig', 2, true, 480, 'g', false) returning id into teig;
  insert into public.recipe_step (household_id, recipe_id, pos, text)
  values (hh, teig, 1, replace(coalesce(s_teig, 'Mehl, Wasser, Hefe und Salz verkneten, bis der Teig glatt ist. Zugedeckt gehen lassen.'), 'eine Prise Salz', 'Salz')) returning id into schritt;
  z := pg_temp.artikel('Mehl Tipo 00', 'Gewürze & Basics', '🌾', 'vorrat', 'basic', null);
  update public.item set tracking = 'basic', basic_status = 'ok', shelf_life_days = null where id = z and tracking <> 'basic';
  insert into public.ingredient_option (household_id, ingredient_id, item_id, amount, unit) values
    (hh, pg_temp.zeile(teig, 0, schritt), z, 300, 'g'),
    (hh, pg_temp.zeile(teig, 1, schritt), pg_temp.artikel('Wasser', 'Gewürze & Basics', '💧', 'vorrat', 'nicht_tracken', null), 180, 'ml'),
    (hh, pg_temp.zeile(teig, 2, schritt), pg_temp.artikel('Salz', 'Gewürze & Basics', '🧂', 'vorrat', 'basic', null), 1.2, 'TL'),
    (hh, pg_temp.zeile(teig, 3, schritt, null, true, false, 'nach Gefühl'), pg_temp.artikel('Hefe', 'Gewürze & Basics', '🫧', 'vorrat', 'basic', null), 0.25, 'Würfel');

  -- Pizza: Zutaten komplett neu, übrige Schritte bleiben
  update public.recipe_step set text = replace(text, 'Teig halbieren, dünn ausrollen', 'Teiglinge abwiegen, dünn ausrollen') where recipe_id = pizza;
  update public.recipe_step s set pos = x.neu from (select id, row_number() over (order by pos) as neu from public.recipe_step where recipe_id = pizza) x where x.id = s.id;
  select id into s_ofen from public.recipe_step where recipe_id = pizza and text like '%ausrollen%' order by pos limit 1;
  select id into s_sosse from public.recipe_step where recipe_id = pizza and text like '%Passierte Tomaten%' order by pos limit 1;
  select id into s_belag from public.recipe_step where recipe_id = pizza and text like '%Belag%' order by pos limit 1;
  delete from public.recipe_ingredient where recipe_id = pizza;
  update public.recipe set reviewed = false where id = pizza;
  insert into public.ingredient_option (household_id, ingredient_id, item_id, amount, unit) values
    (hh, pg_temp.zeile(pizza, 1, s_sosse), pg_temp.artikel('Passierte Tomaten', 'Konserven & Vorrat', '🥫', 'vorrat', 'vorrat', null), 200, 'g'),
    (hh, pg_temp.zeile(pizza, 2, s_sosse), pg_temp.artikel('Oregano', 'Gewürze & Basics', '🌿', 'vorrat', 'basic', null), 1, 'TL'),
    (hh, pg_temp.zeile(pizza, 3, s_sosse), pg_temp.artikel('Olivenöl', 'Gewürze & Basics', '🫒', 'vorrat', 'basic', null), 1, 'EL');

  z := pg_temp.zeile(pizza, 0, s_ofen, 'Teigling', true, true);
  insert into public.ingredient_option (household_id, ingredient_id, member_id, pos, role, recipe_id, amount, unit) values
    (hh, z, tobi, 0, 'bevorzugt', teig, 300, 'g'), (hh, z, tobi, 1, 'geht_auch', teig, 180, 'g'),
    (hh, z, sarah, 0, 'bevorzugt', teig, 180, 'g'), (hh, z, sarah, 1, 'geht_auch', teig, 300, 'g');

  z := pg_temp.zeile(pizza, 4, s_belag, 'Käse', true, true);
  insert into public.ingredient_option (household_id, ingredient_id, member_id, pos, role, item_id) values
    (hh, z, tobi, 0, 'bevorzugt', pg_temp.artikel('Mozzarella', 'Milchprodukte & Käse', '⚪', 'kuehlschrank', 'frisch', 14)),
    (hh, z, tobi, 1, 'bevorzugt', pg_temp.artikel('Gouda', 'Milchprodukte & Käse', '🧀', 'kuehlschrank', 'frisch', 21)),
    (hh, z, tobi, 2, 'geht_auch', pg_temp.artikel('Picantje', 'Milchprodukte & Käse', '🧀', 'kuehlschrank', 'frisch', 21)),
    (hh, z, tobi, 3, 'geht_auch', pg_temp.artikel('Mittelalter Gouda', 'Milchprodukte & Käse', '🧀', 'kuehlschrank', 'frisch', 21)),
    (hh, z, tobi, 4, 'extra', pg_temp.artikel('Parmesan', 'Milchprodukte & Käse', '🧀', 'kuehlschrank', 'frisch', 60)),
    (hh, z, sarah, 0, 'bevorzugt', pg_temp.artikel('Veganer Streukäse', 'Milchprodukte & Käse', '🧀', 'kuehlschrank', 'frisch', 21)),
    (hh, z, sarah, 1, 'geht_auch', pg_temp.artikel('Mozzarella', 'Milchprodukte & Käse', '⚪', 'kuehlschrank', 'frisch', 14));

  z := pg_temp.zeile(pizza, 5, s_belag, 'Protein', false, true);
  insert into public.ingredient_option (household_id, ingredient_id, member_id, pos, role, item_id) values
    (hh, z, sarah, 0, 'bevorzugt', pg_temp.artikel('Tofu', 'Protein', '⬜', 'kuehlschrank', 'frisch', 21)),
    (hh, z, sarah, 1, 'bevorzugt', pg_temp.artikel('Curryhähnchen', 'Protein', '🍛', 'kuehlschrank', 'frisch', 14));

  z := pg_temp.zeile(pizza, 6, s_belag, 'Belag', false, true);
  insert into public.ingredient_option (household_id, ingredient_id, member_id, pos, role, item_id, category_id) values
    (hh, z, tobi, 0, 'bevorzugt', pg_temp.artikel('Salami', 'Protein', '🥓', 'kuehlschrank', 'frisch', 21), null),
    (hh, z, tobi, 1, 'geht_auch', pg_temp.artikel('Peperoni (Chili)', 'Gemüse', '🌶️', 'kuehlschrank', 'frisch', 10), null),
    (hh, z, tobi, 2, 'geht_auch', pg_temp.artikel('Artischocken', 'Konserven & Vorrat', '🫒', 'vorrat', 'vorrat', null, 'glas'), null),
    (hh, z, tobi, 3, 'geht_auch', pg_temp.artikel('Paprika', 'Gemüse', '🫑', 'kuehlschrank', 'frisch', 7, 'stueck'), null),
    (hh, z, tobi, 4, 'geht_auch', pg_temp.artikel('Champignons', 'Gemüse', '🍄', 'kuehlschrank', 'frisch', 5), null),
    (hh, z, sarah, 0, 'bevorzugt', pg_temp.artikel('Ananas', 'Konserven & Vorrat', '🍍', 'vorrat', 'vorrat', null, 'dose'), null),
    (hh, z, sarah, 1, 'geht_auch', pg_temp.artikel('Paprika', 'Gemüse', '🫑', 'kuehlschrank', 'frisch', 7, 'stueck'), null),
    (hh, z, sarah, 2, 'geht_auch', pg_temp.artikel('Artischocken', 'Konserven & Vorrat', '🫒', 'vorrat', 'vorrat', null, 'glas'), null),
    (hh, z, sarah, 3, 'geht_auch', pg_temp.artikel('Champignons', 'Gemüse', '🍄', 'kuehlschrank', 'frisch', 5), null),
    (hh, z, sarah, 4, 'geht_auch', null, (select id from public.category where household_id = hh and name = 'Gemüse'));

  -- Freitag ist Pizzatag
  insert into public.fixed_slot (household_id, weekday, recipe_id)
    select hh, 5, pizza where not exists (select 1 from public.fixed_slot where household_id = hh and weekday = 5 and meal = 'abend' and active);
end
$$;
