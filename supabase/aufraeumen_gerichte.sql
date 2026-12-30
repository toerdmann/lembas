-- LEMBAS: Gerichteliste aufräumen (69 → 37 Gerichte + 11 Unterrezepte). Komplett im SQL Editor ausführen.
-- Passt etwas nicht, bricht es ab und ändert nichts. Ein zweiter Lauf ändert nichts.
begin;

do $$
declare
  hh constant uuid := '00000000-0000-0000-0000-000000000001';
  t text; m record; quelle public.recipe; ziel uuid; var uuid; zeile uuid; sorte uuid; liste text; vorher int;
begin
  if exists (select 1 from public.recipe r join public.recipe_variant v on v.recipe_id = r.id where r.household_id = hh and r.name = 'Pancakes & Co.' and v.name = 'Crêpes') then
    raise notice 'Schon aufgeräumt, nichts zu tun';
    return;
  end if;

  create temp table raus (name text) on commit drop;
  insert into raus values ('Nudeln'), ('Gnocchi'), ('Süßkartoffel'), ('Asiapfanne'), ('Nuggets & Pommes'), ('Fondue'),
    ('Gemüsebällchen, Kartoffeln, Gemüse'), ('Köttbular, Spätzle, Preiselbeeren'), ('Moussaka'), ('Falafel'), ('Nudelsuppe'), ('ChoRiso'),
    ('Wedges mit Erdnusssauce'), ('Mac & Cheese'), ('Creamy Beans ONE POT PASTA'), ('Meatballs mit Pasta, Tomaten & Feta'), ('Gyrosauflauf');

  create temp table umzug (nr int, alt text, gericht text, variante text, notiz text) on commit drop;
  insert into umzug values
    (1, 'Döner', 'Wrap & Bowl', 'Döner', null), (2, 'Selfmade Döner', 'Wrap & Bowl', 'Döner', null),
    (3, 'Gyros', 'Wrap & Bowl', 'Gyros', null), (4, 'Gyros Teller', 'Wrap & Bowl', 'Gyros', null),
    (5, 'Cauliflower Tacos', 'Wrap & Bowl', 'Cauliflower', null),
    (6, 'Kürbis-Feta-Nudeln', 'Feta-Nudeln', 'Kürbis', null),
    (7, 'Sommerrollensalat', 'Sommerrollen', 'Salat', 'Gleiche Zutaten, ohne Reispapier.'),
    (8, 'Blätterteigschnecke mit Salat', 'Börek', 'Schnecke', null),
    (9, 'Kartoffeln mit Quark', 'Ofenkartoffel', 'Quark', null),
    (10, 'Kürbis-Gnocchi-Auflauf', 'Gnocchi-Auflauf', 'Kürbis', null),
    (11, 'Tomaten Feta Gnocchi Auflauf', 'Gnocchi-Auflauf', 'Tomate-Feta', null);

  -- Diese Einträge bleiben erhalten und bekommen einen neuen Namen
  create temp table umbenennen (alt text, neu text) on commit drop;
  insert into umbenennen values ('Börek mit Salat', 'Börek'), ('Gemüsesuppe / Eintopf + Brot', 'Gemüsesuppe'),
    ('Bohnenpfanne', 'Asiatische Tofu-Bohnenpfanne'), ('Kürbis Hack auflauf', 'Kürbis-Hack-Auflauf'),
    ('Kohlrabi mit Kartoffeln & weißer Soße', 'Kohlrabi in weißer Soße');

  create temp table sorten (pos int, alt text, rezept text, variante text) on commit drop;
  insert into sorten values (0, 'Pancakes', 'Pancakes klassisch', 'Pancakes klassisch'), (1, 'Amaranth Pancakes mit Himbeersorbet', 'Amaranth-Pancakes', 'Amaranth'),
    (2, null, 'Crêpes', 'Crêpes'), (3, 'Kaiserschmarrn', 'Kaiserschmarrn', 'Kaiserschmarrn'), (4, 'Waffeln', 'Waffeln', 'Waffeln');

  -- 1. Erst prüfen
  select string_agg(x.name, ' | ') into liste from (
    select name from raus union select alt from umzug union select alt from umbenennen union select alt from sorten where alt is not null
    union select unnest(array['Wrap & Bowl', 'Feta-Nudeln', 'Sommerrollen', 'Ofenkartoffel', 'Cauliflower Wings', 'Quinoa Mince', 'Knödel & Pilzsauce', 'Jurassic Park',
      'Süßkartoffelsuppe', 'Linsensuppe', 'Käse-Lauch-Suppe', 'Kürbis-Eintopf', 'Pilz-Tofu-Eintopf'])) x
   where not exists (select 1 from public.recipe r where r.household_id = hh and r.name = x.name);
  if liste is not null then raise exception 'Abbruch, nichts geändert. Diese Gerichte fehlen (umbenannt?): %', liste; end if;

  select string_agg(r.name, ' | ') into liste from public.recipe r
   where r.household_id = hh and lower(r.name) in (select lower(neu) from umbenennen union select lower(rezept) from sorten where alt is distinct from rezept
     union select lower(unnest(array['Pancakes & Co.', 'Gnocchi-Auflauf', 'Cauliflower (Zubereitung)', 'Semmelknödel', 'Pilzsoße'])));
  if liste is not null then raise exception 'Abbruch, nichts geändert. Diese Namen sind schon vergeben: %', liste; end if;

  select string_agg(r.name, ' | ') into liste from public.recipe r
   where r.household_id = hh and r.name in (select name from raus union select alt from umzug union select unnest(array['Cauliflower Wings', 'Knödel & Pilzsauce']))
     and (exists (select 1 from public.recipe_step x where x.recipe_id = r.id) or exists (select 1 from public.recipe_ingredient x where x.recipe_id = r.id)
       or exists (select 1 from public.recipe_variant x where x.recipe_id = r.id) or exists (select 1 from public.fixed_slot x where x.recipe_id = r.id)
       or exists (select 1 from public.ingredient_option x where x.recipe_id = r.id));
  if liste is not null then raise exception 'Abbruch, nichts geändert. Diese Gerichte haben inzwischen Inhalt, sind aber als leer eingeplant: %', liste; end if;

  select string_agg(distinct r.name || ': ' || v.name, ' | ') into liste from public.recipe_variant v join public.recipe r on r.id = v.recipe_id join umzug u on u.gericht = r.name and u.variante = v.name
   where r.household_id = hh and v.name <> 'Cauliflower';
  if liste is not null then raise exception 'Abbruch, nichts geändert. Diese Varianten gibt es schon: %', liste; end if;
  if not exists (select 1 from public.recipe_variant v join public.recipe r on r.id = v.recipe_id where r.household_id = hh and r.name = 'Wrap & Bowl' and v.name = 'Cauliflower') then
    raise exception 'Abbruch, nichts geändert. Bei Wrap & Bowl fehlt die Variante Cauliflower.';
  end if;

  -- 2. Sicherung (für die App unsichtbar)
  create schema sicherung_aufraeumen;
  foreach t in array array['recipe', 'recipe_step', 'recipe_ingredient', 'ingredient_option', 'recipe_variant', 'variant_choice', 'plan_entry', 'fixed_slot'] loop
    execute format('create table sicherung_aufraeumen.%1$I as table public.%1$I', t);
  end loop;
  select count(*) into vorher from public.plan_entry where recipe_id is not null;

  -- 3. „Wunschliste“ weg, als Tag und als Notiz
  update public.recipe set tags = array_remove(tags, 'Wunschliste') where household_id = hh and 'Wunschliste' = any(tags);
  update public.recipe set note = nullif(btrim(replace(note, 'Aus der alten Wunschliste.', '')), '') where household_id = hh and note like '%Aus der alten Wunschliste.%';

  -- 4. Raus: Gegessenes (oder mit eigener Notiz) archivieren, den Rest löschen
  delete from public.recipe r where r.household_id = hh and r.name in (select name from raus) and r.note is null and not exists (select 1 from public.plan_entry p where p.recipe_id = r.id);
  update public.recipe set archived = true where household_id = hh and name in (select name from raus);

  -- 5. Umbenennen, alter Name bleibt Alias
  update public.recipe r set name = u.neu, aliases = array_remove(r.aliases, u.neu) || u.alt from umbenennen u where r.household_id = hh and r.name = u.alt;

  -- 6. Zusammenlegen: Historie, Aliase, alter Name und eigene Notizen wandern mit
  insert into public.recipe (household_id, name, servings, reviewed) values (hh, 'Gnocchi-Auflauf', 2, false), (hh, 'Pancakes & Co.', 2, false);
  for m in select * from umzug order by nr loop
    select * into quelle from public.recipe where household_id = hh and name = m.alt;
    select id into ziel from public.recipe where household_id = hh and name = m.gericht;
    select id into var from public.recipe_variant where recipe_id = ziel and name = m.variante;
    if var is null then
      insert into public.recipe_variant (household_id, recipe_id, name, pos, note)
      values (hh, ziel, m.variante, (select coalesce(max(pos), 0) + 1 from public.recipe_variant where recipe_id = ziel), m.notiz) returning id into var;
    end if;
    update public.recipe_variant set note = concat_ws(E'\n\n', note, quelle.note) where id = var and quelle.note is not null;
    update public.plan_entry set recipe_id = ziel, variant_id = var where recipe_id = quelle.id;
    update public.recipe set aliases = aliases || quelle.aliases || quelle.name,
           tags = case when m.gericht = 'Gnocchi-Auflauf' then tags || quelle.tags else tags end where id = ziel;
    delete from public.recipe where id = quelle.id;
  end loop;

  -- 7. Pancakes & Co.: Slot „Teig“ mit fünf Unterrezepten, je Sorte eine Variante
  select id into ziel from public.recipe where household_id = hh and name = 'Pancakes & Co.';
  update public.recipe set cuisine = 'Brunch' where id = ziel;
  insert into public.recipe_ingredient (household_id, recipe_id, pos, name, required) values (hh, ziel, 0, 'Teig', true) returning id into zeile;
  for m in select * from sorten order by pos loop
    insert into public.recipe_variant (household_id, recipe_id, name, pos) values (hh, ziel, m.variante, m.pos + 1) returning id into var;
    if m.alt is null then
      insert into public.recipe (household_id, name, servings, is_sub, reviewed) values (hh, m.rezept, 2, true, false) returning id into sorte;
    else
      select * into quelle from public.recipe where household_id = hh and name = m.alt;
      sorte := quelle.id;
      update public.plan_entry set recipe_id = ziel, variant_id = var where recipe_id = sorte;
      update public.recipe set aliases = aliases || quelle.aliases || quelle.name, tags = tags || quelle.tags where id = ziel;
      update public.recipe set name = m.rezept, is_sub = true, aliases = '{}', tags = '{}' where id = sorte;
    end if;
    insert into public.ingredient_option (household_id, ingredient_id, recipe_id, role, pos) values (hh, zeile, sorte, 'bevorzugt', m.pos) returning id into sorte;
    insert into public.variant_choice (household_id, variant_id, option_id) values (hh, var, sorte);
  end loop;

  -- 8. Übrige Unterrezepte (leere Platzhalter) und wo sie gebraucht werden
  update public.recipe set is_sub = true where household_id = hh and name in ('Quinoa Mince', 'Kohlrabi in weißer Soße');
  update public.recipe set aliases = aliases || 'Kohlrabi nach Omas Art'::text where household_id = hh and name = 'Kohlrabi in weißer Soße';
  insert into public.recipe (household_id, name, servings, is_sub, reviewed) select hh, n, 2, true, false from unnest(array['Cauliflower (Zubereitung)', 'Semmelknödel', 'Pilzsoße']) n;
  for m in select * from (values ('Wrap & Bowl', 'Cauliflower', 'Cauliflower (Zubereitung)', 0), ('Cauliflower Wings', null, 'Cauliflower (Zubereitung)', 0),
      ('Knödel & Pilzsauce', null, 'Semmelknödel', 0), ('Knödel & Pilzsauce', null, 'Pilzsoße', 1)) x(gericht, variante, rezept, pos) loop
    select id into ziel from public.recipe where household_id = hh and name = m.gericht;
    select id into var from public.recipe_variant where recipe_id = ziel and name = m.variante;
    insert into public.recipe_ingredient (household_id, recipe_id, variant_id, pos, required) values (hh, ziel, var, m.pos, true) returning id into zeile;
    insert into public.ingredient_option (household_id, ingredient_id, recipe_id) select hh, zeile, id from public.recipe where household_id = hh and name = m.rezept;
  end loop;

  -- 9. Tags und Alias, doppelte Aliase und Tags bereinigen
  update public.recipe set tags = tags || 'Suppe'::text where household_id = hh and name in ('Süßkartoffelsuppe', 'Linsensuppe', 'Käse-Lauch-Suppe', 'Gemüsesuppe');
  update public.recipe set tags = tags || 'Eintopf'::text where household_id = hh and name in ('Kürbis-Eintopf', 'Pilz-Tofu-Eintopf');
  update public.recipe set aliases = aliases || 'Nuggets mit Kartoffelbrei & Brokkoli'::text where household_id = hh and name = 'Jurassic Park';
  update public.recipe r set aliases = array(select distinct a from unnest(r.aliases) a where a <> r.name order by a), tags = array(select distinct a from unnest(r.tags) a order by a)
   where r.household_id = hh and (cardinality(r.aliases) > (select count(distinct a) from unnest(r.aliases) a where a <> r.name) or cardinality(r.tags) > (select count(distinct a) from unnest(r.tags) a));

  if vorher <> (select count(*) from public.plan_entry where recipe_id is not null) then raise exception 'Abbruch, nichts geändert. Es wären Planeinträge verloren gegangen.'; end if;
end
$$;

commit;

-- Kontrolle: 37 Gerichte, 11 Unterrezepte. Eigene neue Gerichte stehen unter "zusaetzlich".
select count(*) filter (where not is_sub and not archived) as gerichte, count(*) filter (where is_sub and not archived) as unterrezepte, count(*) filter (where archived) as archiviert,
  (select count(*) from public.plan_entry where recipe_id is not null) as planeintraege,
  string_agg(name, ' | ') filter (where not archived and name not in ('Pizza', 'Wrap & Bowl', 'Burger & Sandwiches', 'Teriyaki-Tofu', 'Schnitzel', 'Ofenkartoffel', 'Curry', 'Korma', 'Feta-Nudeln',
    'Taco-Salat', 'Hackbällchen Toskana', 'Käsespätzle', 'Paprikageschnetzeltes', 'Süßkartoffel-Gnocchi', 'Jurassic Park', 'Sommerrollen', 'Cauliflower Wings', 'Börek', 'Flammkuchen',
    'Zucchini-Möhren-Puffer', 'Kürbis-Hack-Auflauf', 'Gnocchi-Auflauf', 'Pancakes & Co.', 'Melanzane', 'Bolognese', 'Asiatische Tofu-Bohnenpfanne', 'Maultaschen-Pfanne', 'Knödel & Pilzsauce',
    'Sauerkrautauflauf', 'Soja-Medaillons mit Rotkohl', 'Gefüllte Pilze', 'Süßkartoffelsuppe', 'Linsensuppe', 'Käse-Lauch-Suppe', 'Gemüsesuppe', 'Kürbis-Eintopf', 'Pilz-Tofu-Eintopf',
    'Pizzateig', 'Cauliflower (Zubereitung)', 'Quinoa Mince', 'Kohlrabi in weißer Soße', 'Semmelknödel', 'Pilzsoße', 'Pancakes klassisch', 'Amaranth-Pancakes', 'Crêpes', 'Kaiserschmarrn', 'Waffeln')) as zusaetzlich
  from public.recipe;
