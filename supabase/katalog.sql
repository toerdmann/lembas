-- LEMBAS – Startkatalog (Kategorien + Artikel)
-- Im Supabase SQL Editor ausführen, nachdem schema.sql gelaufen ist. Mehrfach ausführbar:
-- Vorhandene Einträge (gleicher Name) bleiben, wie sie sind – eure Änderungen in der App werden nicht überschrieben.
-- Haltbarkeit = typische Tage ab Einkauf (ungeöffnet). Packungsgröße nur, wo sie aus dem Picnic-Bon bekannt ist.

-- Kategorien; sort = Reihenfolge auf der Einkaufsliste (grob der Laufweg im Laden)
insert into public.category (household_id, name, emoji, sort)
select '00000000-0000-0000-0000-000000000001', c.name, c.emoji, c.sort
from (values
  ('Obst', '🍎', 10), ('Gemüse', '🥦', 20), ('Brot & Backwaren', '🥖', 30), ('Milchprodukte & Käse', '🧀', 40),
  ('Protein', '🌱', 50), ('Pflanzendrinks', '🥛', 60), ('Nudeln & Getreide', '🍝', 70), ('Konserven & Vorrat', '🥫', 80),
  ('Gewürze & Basics', '🧂', 90), ('TK', '❄️', 100), ('Fertiggerichte', '🍱', 110), ('Snacks', '🥨', 120),
  ('Getränke', '🧃', 130), ('Haushalt/Non-Food', '🧻', 140)
) as c(name, emoji, sort)
on conflict (household_id, name) do nothing;

-- Artikel: Name, Aliase, Kategorie, Emoji, Lagerort, Tracking, Haltbarkeit (Tage), Packungsgröße, Einheit.
-- Zählwort (Stück, Bund, Glas, Dose) steht unten in zaehlwort; alles andere wird in Packungen gezählt.
insert into public.item (household_id, name, aliases, category_id, emoji, location, tracking, shelf_life_days, pack_size, pack_unit, basic_status, count_unit)
select '00000000-0000-0000-0000-000000000001', i.name, i.aliases, c.id, i.emoji, i.location, i.tracking, i.days, i.size, i.unit,
       case when i.tracking = 'basic' then 'ok' end, coalesce(w.unit, 'packung')
from (values
  -- Protein (Lieblingsprodukte)
  ('Räuchertofu',          '{Tofu geräuchert,Edeka Räuchertofu,Smoked Tofu}'::text[], 'Protein', '🟫', 'kuehlschrank', 'frisch', 21, 350::numeric, 'g'),
  ('Tofu natur',           '{Tofu}',                                    'Protein', '⬜', 'kuehlschrank', 'frisch', 21, null, null),
  ('Veganes Hack',         '{Rügenwalder Hack,Hack vegan,Mühlen Hack}', 'Protein', '🥩', 'kuehlschrank', 'frisch', 14, 180, 'g'),
  ('Veganes Gyros',        '{LIKE Gyros,Gyros vegan}',                  'Protein', '🥙', 'kuehlschrank', 'frisch', 14, 180, 'g'),
  ('Vegane Crispies',      '{Chicken vegan,Veganes Hähnchen,Nuggets frisch}', 'Protein', '🍗', 'kuehlschrank', 'frisch', 14, 180, 'g'),
  ('Vegane Burger-Patties','{Beyond Burger,Bratlinge,Patties}',         'Protein', '🍔', 'kuehlschrank', 'frisch', 10, 2, 'stk'),
  ('Veganer Aufschnitt',   '{Pflanzliche Scheiben,Veggie Aufschnitt}',  'Protein', '🥪', 'kuehlschrank', 'frisch', 14, 150, 'g'),
  ('Soja-Medaillons',      '{Sojamedaillons,Soja Schnetzel}',           'Protein', '🟤', 'vorrat',       'vorrat', null, null, null),
  ('Salami',               '{Wiltmann Salami}',                         'Protein', '🥓', 'kuehlschrank', 'frisch', 21, 80, 'g'),
  -- Milchprodukte & Käse
  ('Feta',                 '{Hirtenkäse,Schafskäse}',                   'Milchprodukte & Käse', '🧀', 'kuehlschrank', 'frisch', 30, 200, 'g'),
  ('Halloumi',             '{Haloumi,Hallumi,Grillkäse}',               'Milchprodukte & Käse', '🧀', 'kuehlschrank', 'frisch', 60, null, null),
  ('Mozzarella',           '{Mozarella}',                               'Milchprodukte & Käse', '⚪', 'kuehlschrank', 'frisch', 14, 125, 'g'),
  ('Käsescheiben',         '{Tilsiter,Gouda Scheiben}',                 'Milchprodukte & Käse', '🧀', 'kuehlschrank', 'frisch', 21, 400, 'g'),
  ('Ziegenkäse',           '{Ziegenfrischkäse}',                        'Milchprodukte & Käse', '🐐', 'kuehlschrank', 'frisch', 14, null, null),
  ('Vegane Käse-Alternative', '{Gran Vegano,Veganer Parmesan}',         'Milchprodukte & Käse', '🧀', 'kuehlschrank', 'frisch', 30, 150, 'g'),
  ('Reibekäse',            '{Geriebener Käse,Pizzakäse}',               'Milchprodukte & Käse', '🧀', 'kuehlschrank', 'frisch', 21, null, null),
  ('Sojajoghurt',          '{Joghurt vegan,Soja Joghurt}',              'Milchprodukte & Käse', '🥣', 'kuehlschrank', 'frisch', 14, 500, 'g'),
  ('Skyr',                 '{}',                                        'Milchprodukte & Käse', '🥣', 'kuehlschrank', 'frisch', 14, 500, 'g'),
  ('Quark',                '{Magerquark}',                              'Milchprodukte & Käse', '🥣', 'kuehlschrank', 'frisch', 14, null, null),
  ('Soja Cuisine',         '{Sojacreme,Kochcreme,Soja Sahne}',          'Milchprodukte & Käse', '🥛', 'vorrat',       'vorrat', null, 200, 'ml'),
  ('Creme Vega',           '{Creme fraiche vegan,Schmand vegan}',       'Milchprodukte & Käse', '🥛', 'kuehlschrank', 'frisch', 21, null, null),
  ('Margarine',            '{Alsan,Butter vegan}',                      'Milchprodukte & Käse', '🧈', 'kuehlschrank', 'frisch', 60, 250, 'g'),
  -- Pflanzendrinks
  ('Soja-Drink',           '{Sojamilch,Soja Milch}',                    'Pflanzendrinks', '🥛', 'vorrat', 'vorrat', null, 1000, 'ml'),
  ('Soja-Drink Protein',   '{Alpro Protein}',                           'Pflanzendrinks', '🥛', 'vorrat', 'vorrat', null, 1000, 'ml'),
  -- Gemüse (vergammelt am ehesten: Rucola, Salat, Paprika)
  ('Paprika',              '{Spitzpaprika}',                            'Gemüse', '🫑', 'kuehlschrank', 'frisch', 7, null, null),
  ('Rucola',               '{Rauke}',                                   'Gemüse', '🥬', 'kuehlschrank', 'frisch', 3, null, null),
  ('Salat',                '{Kopfsalat,Eisbergsalat,Römersalat,Blattsalat}', 'Gemüse', '🥬', 'kuehlschrank', 'frisch', 5, null, null),
  ('Brokkoli',             '{Broccoli,Brocoli}',                        'Gemüse', '🥦', 'kuehlschrank', 'frisch', 5, null, null),
  ('Blumenkohl',           '{Karfiol,Cauliflower}',                     'Gemüse', '🥦', 'kuehlschrank', 'frisch', 7, null, null),
  ('Zucchini',             '{}',                                        'Gemüse', '🥒', 'kuehlschrank', 'frisch', 7, null, null),
  ('Gurke',                '{Salatgurke}',                              'Gemüse', '🥒', 'kuehlschrank', 'frisch', 7, null, null),
  ('Tomaten',              '{Cherrytomaten,Rispentomaten}',             'Gemüse', '🍅', 'vorrat',       'frisch', 7, null, null),
  ('Möhren',               '{Karotten,Mohrrüben}',                      'Gemüse', '🥕', 'kuehlschrank', 'frisch', 21, null, null),
  ('Kohlrabi',             '{}',                                        'Gemüse', '🥬', 'kuehlschrank', 'frisch', 10, null, null),
  ('Lauch',                '{Porree}',                                  'Gemüse', '🥬', 'kuehlschrank', 'frisch', 10, null, null),
  ('Champignons',          '{Pilze,Champions}',                         'Gemüse', '🍄', 'kuehlschrank', 'frisch', 5, null, null),
  ('Spinat',               '{Babyspinat,Blattspinat}',                  'Gemüse', '🥬', 'kuehlschrank', 'frisch', 3, null, null),
  ('Frühlingszwiebeln',    '{Lauchzwiebeln}',                           'Gemüse', '🧅', 'kuehlschrank', 'frisch', 7, null, null),
  ('Avocado',              '{}',                                        'Gemüse', '🥑', 'vorrat',       'frisch', 4, null, null),
  ('Kürbis',               '{Hokkaido}',                                'Gemüse', '🎃', 'vorrat',       'frisch', 30, null, null),
  ('Kartoffeln',           '{Kartoffel}',                               'Gemüse', '🥔', 'vorrat',       'frisch', 30, null, null),
  ('Süßkartoffeln',        '{Süsskartoffel,Süßkartoffel}',              'Gemüse', '🍠', 'vorrat',       'frisch', 21, null, null),
  ('Weißkrautsalat',       '{Krautsalat}',                              'Gemüse', '🥗', 'kuehlschrank', 'frisch', 7, 400, 'g'),
  ('Sellerie',             '{Knollensellerie}',                         'Gemüse', '🥬', 'kuehlschrank', 'frisch', 21, null, null),
  -- Obst
  ('Zitronen',             '{Zitrone,Limette}',                         'Obst', '🍋', 'vorrat',       'frisch', 21, null, null),
  ('Bananen',              '{Banane}',                                  'Obst', '🍌', 'vorrat',       'frisch', 5, null, null),
  ('Äpfel',                '{Apfel}',                                   'Obst', '🍎', 'vorrat',       'frisch', 21, null, null),
  ('Himbeeren',            '{}',                                        'Obst', '🫐', 'kuehlschrank', 'frisch', 3, null, null),
  -- Brot & Backwaren
  ('Brötchen',             '{Semmeln,Aufbackbrötchen}',                 'Brot & Backwaren', '🥖', 'vorrat',       'frisch', 2, null, null),
  ('Brot',                 '{Vollkornbrot,Toast}',                      'Brot & Backwaren', '🍞', 'vorrat',       'frisch', 5, null, null),
  ('Wraps',                '{Tortillas,Tortilla Wraps,Fladen}',         'Brot & Backwaren', '🌯', 'vorrat',       'frisch', 30, null, null),
  ('Burger Buns',          '{Hamburger Brötchen,Buns}',                 'Brot & Backwaren', '🍔', 'vorrat',       'frisch', 7, 4, 'stk'),
  ('Bagels',               '{}',                                        'Brot & Backwaren', '🥯', 'vorrat',       'frisch', 7, 4, 'stk'),
  ('Pizzateig',            '{Pizza Teig}',                              'Brot & Backwaren', '🍕', 'kuehlschrank', 'frisch', 14, null, null),
  ('Blätterteig',          '{}',                                        'Brot & Backwaren', '🥐', 'kuehlschrank', 'frisch', 14, null, null),
  ('Flammkuchenteig',      '{}',                                        'Brot & Backwaren', '🫓', 'kuehlschrank', 'frisch', 14, null, null),
  -- Nudeln & Getreide
  ('Nudeln',               '{Pasta,Spaghetti,Penne,Fusilli}',           'Nudeln & Getreide', '🍝', 'vorrat',       'vorrat', null, null, null),
  ('Linsennudeln',         '{Rote Linsen Fusilli}',                     'Nudeln & Getreide', '🍝', 'vorrat',       'vorrat', null, 250, 'g'),
  ('Spätzle',              '{Spaetzle}',                                'Nudeln & Getreide', '🍝', 'vorrat',       'vorrat', null, null, null),
  ('Gnocchi',              '{Kartoffelgnocchi}',                        'Nudeln & Getreide', '🥟', 'kuehlschrank', 'frisch', 30, null, null),
  ('Reis',                 '{Basmati,Jasminreis}',                      'Nudeln & Getreide', '🍚', 'vorrat',       'vorrat', null, null, null),
  ('Couscous',             '{Coucous,Cous Cous}',                       'Nudeln & Getreide', '🍚', 'vorrat',       'vorrat', null, null, null),
  ('Quinoa',               '{}',                                        'Nudeln & Getreide', '🍚', 'vorrat',       'vorrat', null, null, null),
  ('Haferflocken',         '{Oats,Porridge}',                           'Nudeln & Getreide', '🥣', 'vorrat',       'vorrat', null, null, null),
  -- Konserven & Vorrat
  ('Gehackte Tomaten',     '{Tomaten Dose,Stückige Tomaten}',           'Konserven & Vorrat', '🥫', 'vorrat', 'vorrat', null, 400, 'g'),
  ('Passierte Tomaten',    '{Passata}',                                 'Konserven & Vorrat', '🥫', 'vorrat', 'vorrat', null, 500, 'g'),
  ('Kichererbsen',         '{Kichererbsen Dose}',                       'Konserven & Vorrat', '🫘', 'vorrat', 'vorrat', null, null, null),
  ('Kidneybohnen',         '{Kidney Bohnen,Rote Bohnen}',               'Konserven & Vorrat', '🫘', 'vorrat', 'vorrat', null, null, null),
  ('Weiße Bohnen',         '{Cannellini}',                              'Konserven & Vorrat', '🫘', 'vorrat', 'vorrat', null, null, null),
  ('Mais',                 '{Mais Dose}',                               'Konserven & Vorrat', '🌽', 'vorrat', 'vorrat', null, null, null),
  ('Kokosmilch',           '{Kokos Milch}',                             'Konserven & Vorrat', '🥥', 'vorrat', 'vorrat', null, null, null),
  ('Rote Linsen',          '{Linsen}',                                  'Konserven & Vorrat', '🫘', 'vorrat', 'vorrat', null, null, null),
  ('Rotkohl',              '{Apfelrotkohl,Blaukraut}',                  'Konserven & Vorrat', '🥬', 'vorrat', 'vorrat', null, 700, 'g'),
  ('Erdnussbutter',        '{Erdnussmus}',                              'Konserven & Vorrat', '🥜', 'vorrat', 'vorrat', null, null, null),
  ('Preiselbeeren',        '{}',                                        'Konserven & Vorrat', '🫙', 'vorrat', 'vorrat', null, null, null),
  -- Gewürze & Basics: gelten als da, bis jemand „fast alle“ oder „leer“ sagt
  ('Salz',                 '{}',                     'Gewürze & Basics', '🧂', 'vorrat', 'basic', null, null, null),
  ('Pfeffer',              '{}',                     'Gewürze & Basics', '🧂', 'vorrat', 'basic', null, null, null),
  ('Olivenöl',             '{Öl}',                   'Gewürze & Basics', '🫒', 'vorrat', 'basic', null, null, null),
  ('Rapsöl',               '{Sonnenblumenöl,Bratöl}','Gewürze & Basics', '🫗', 'vorrat', 'basic', null, null, null),
  ('Zwiebeln',             '{Zwiebel,Rote Zwiebeln}','Gewürze & Basics', '🧅', 'vorrat', 'basic', null, null, null),
  ('Knoblauch',            '{}',                     'Gewürze & Basics', '🧄', 'vorrat', 'basic', null, null, null),
  ('Gemüsebrühe',          '{Brühe}',                'Gewürze & Basics', '🍲', 'vorrat', 'basic', null, null, null),
  ('Tomatenmark',          '{}',                     'Gewürze & Basics', '🍅', 'vorrat', 'basic', null, null, null),
  ('Sojasauce',            '{Soja Sauce,Shoyu}',     'Gewürze & Basics', '🫙', 'vorrat', 'basic', null, null, null),
  ('Teriyakisauce',        '{Teriyaki Sauce}',       'Gewürze & Basics', '🫙', 'vorrat', 'basic', null, null, null),
  ('Senf',                 '{}',                     'Gewürze & Basics', '🫙', 'vorrat', 'basic', null, null, null),
  ('Ketchup',              '{Curry Ketchup}',        'Gewürze & Basics', '🫙', 'vorrat', 'basic', null, null, null),
  ('Essig',                '{Balsamico}',            'Gewürze & Basics', '🫙', 'vorrat', 'basic', null, null, null),
  ('Mehl',                 '{}',                     'Gewürze & Basics', '🌾', 'vorrat', 'basic', null, null, null),
  ('Zucker',               '{}',                     'Gewürze & Basics', '🍬', 'vorrat', 'basic', null, null, null),
  ('Puderzucker',          '{}',                     'Gewürze & Basics', '🍬', 'vorrat', 'basic', null, null, null),
  ('Speisestärke',         '{Stärke,Maisstärke}',    'Gewürze & Basics', '🌾', 'vorrat', 'basic', null, null, null),
  ('Paniermehl',           '{Semmelbrösel}',         'Gewürze & Basics', '🌾', 'vorrat', 'basic', null, null, null),
  ('Paprikapulver',        '{Paprika edelsüß,Paprika geräuchert}', 'Gewürze & Basics', '🌶️', 'vorrat', 'basic', null, null, null),
  ('Currypulver',          '{Curry Gewürz}',         'Gewürze & Basics', '🌶️', 'vorrat', 'basic', null, null, null),
  ('Kreuzkümmel',          '{Cumin}',                'Gewürze & Basics', '🌿', 'vorrat', 'basic', null, null, null),
  ('Oregano',              '{}',                     'Gewürze & Basics', '🌿', 'vorrat', 'basic', null, null, null),
  ('Thymian',              '{}',                     'Gewürze & Basics', '🌿', 'vorrat', 'basic', null, null, null),
  ('Italienische Kräuter', '{Kräuter der Provence}', 'Gewürze & Basics', '🌿', 'vorrat', 'basic', null, null, null),
  ('Chiliflocken',         '{Chili}',                'Gewürze & Basics', '🌶️', 'vorrat', 'basic', null, null, null),
  -- TK (Plan B)
  ('TK-Pizza',             '{Tiefkühlpizza,Pizza TK}',       'TK', '🍕', 'tk', 'vorrat', null, null, null),
  ('Vegane Nuggets',       '{Nuggets,Chicken Nuggets}',      'TK', '🍗', 'tk', 'vorrat', null, null, null),
  ('Pommes',               '{Pommes frites,Wedges}',         'TK', '🍟', 'tk', 'vorrat', null, null, null),
  ('Bistro Baguette',      '{Baguette TK}',                  'TK', '🥖', 'tk', 'vorrat', null, null, null),
  ('TK-Erbsen',            '{Erbsen}',                       'TK', '🟢', 'tk', 'vorrat', null, null, null),
  ('TK-Spinat',            '{Rahmspinat}',                   'TK', '🥬', 'tk', 'vorrat', null, null, null),
  ('Himbeersorbet',        '{Sorbet,Eis}',                   'TK', '🍧', 'tk', 'vorrat', null, null, null),
  -- Fertiggerichte
  ('Maultaschen',          '{Maultasche}',                   'Fertiggerichte', '🥟', 'kuehlschrank', 'frisch', 21, null, null),
  -- Haushalt/Non-Food: nur für die Einkaufsliste
  ('Küchentücher',         '{Küchenrolle,Zewa}',             'Haushalt/Non-Food', '🧻', 'vorrat', 'nicht_tracken', null, null, null),
  ('Taschentücher',        '{Tempo}',                        'Haushalt/Non-Food', '🤧', 'vorrat', 'nicht_tracken', null, null, null),
  ('Toilettenpapier',      '{Klopapier}',                    'Haushalt/Non-Food', '🧻', 'vorrat', 'nicht_tracken', null, null, null),
  ('Spülmittel',           '{}',                             'Haushalt/Non-Food', '🧴', 'vorrat', 'nicht_tracken', null, null, null),
  ('Müllbeutel',           '{Mülltüten}',                    'Haushalt/Non-Food', '🗑️', 'vorrat', 'nicht_tracken', null, null, null),
  ('Alufolie',             '{Backpapier}',                   'Haushalt/Non-Food', '🧻', 'vorrat', 'nicht_tracken', null, null, null)
) as i(name, aliases, category, emoji, location, tracking, days, size, unit)
join public.category c on c.household_id = '00000000-0000-0000-0000-000000000001' and c.name = i.category
left join (values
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
) as w(name, unit) on w.name = i.name
on conflict (household_id, name) do nothing;
