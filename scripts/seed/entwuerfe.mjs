// Rezept-Entwürfe für die häufigsten Gerichte – bewusst grob und als „ungeprüft“ importiert.
// Tobi und Sarah korrigieren sie in der App auf ihre Version. Mengen für 2 Portionen.
// Zutat: [Artikel, Menge, Einheit, Schritt (1-basiert), Optionen]; Optionen: { optional, note, slot }
//   slot: true → Name ist eine Kategorie („irgendein Protein“) statt eines Artikels.

// Artikel, die im Startkatalog fehlen und für die Entwürfe gebraucht werden
export const EXTRA_ITEMS = [
  { name: 'Veganes Schnitzel', category: 'Protein', emoji: '🍖', location: 'kuehlschrank', tracking: 'frisch', days: 14, count: 'packung' },
  { name: 'Dino-Nuggets', category: 'TK', emoji: '🦕', location: 'tk', tracking: 'vorrat', days: null, count: 'packung' },
  { name: 'Schmelzkäse', category: 'Milchprodukte & Käse', emoji: '🧀', location: 'kuehlschrank', tracking: 'frisch', days: 30, count: 'packung' },
  { name: 'Tortilla-Chips', category: 'Snacks', emoji: '🌽', location: 'vorrat', tracking: 'vorrat', days: null, count: 'packung' },
  { name: 'Getrocknete Tomaten', category: 'Konserven & Vorrat', emoji: '🍅', location: 'vorrat', tracking: 'vorrat', days: null, count: 'glas' },
  { name: 'Gewürzgurken', category: 'Konserven & Vorrat', emoji: '🥒', location: 'vorrat', tracking: 'vorrat', days: null, count: 'glas' },
  { name: 'Bratensoße', category: 'Gewürze & Basics', emoji: '🍲', location: 'vorrat', tracking: 'basic', days: null, count: 'packung' },
  // Pizzateig macht Tobi jeden Freitag selbst
  { name: 'Mehl Tipo 00', category: 'Gewürze & Basics', emoji: '🌾', location: 'vorrat', tracking: 'basic', days: null, count: 'packung' },
  { name: 'Hefe', category: 'Gewürze & Basics', emoji: '🫧', location: 'vorrat', tracking: 'basic', days: null, count: 'packung' },
  { name: 'Wasser', category: 'Gewürze & Basics', emoji: '💧', location: 'vorrat', tracking: 'nicht_tracken', days: null, count: 'packung' }
];

const E = 'Entwurf aus dem Import – bitte auf eure Version anpassen.';

export const DRAFTS = [
  {
    name: 'Pizza', minutes: 40, tags: ['vegetarisch'], note: E + ' Freitag ist Pizzatag. Teig selbst gemacht.',
    steps: [
      'Teig: Mehl, Wasser, Hefe und eine Prise Salz verkneten, etwa 10 Min kneten, bis er glatt ist. Zugedeckt gehen lassen, mind. 2 Std.',
      'Ofen auf 250 °C vorheizen. Teig halbieren, dünn ausrollen und aufs Blech legen.',
      'Passierte Tomaten mit Salz, Oregano und etwas Olivenöl verrühren und auf dem Teig verteilen.',
      'Mozzarella zupfen, Belag nach Wunsch verteilen (Tobi: + Salami).',
      'Etwa 12 Min backen, bis der Rand goldbraun ist.'
    ],
    ingredients: [
      ['Mehl Tipo 00', 250, 'g', 1], ['Wasser', 160, 'ml', 1], ['Hefe', 3, 'g', 1], ['Salz', 1, 'Prise', 1],
      ['Passierte Tomaten', 200, 'g', 3], ['Oregano', 1, 'TL', 3], ['Olivenöl', 1, 'EL', 3],
      ['Mozzarella', 2, 'Stk', 4], ['Champignons', 100, 'g', 4, { optional: true }], ['Paprika', 1, 'Stk', 4, { optional: true }],
      ['Salami', 40, 'g', 4, { optional: true, note: 'für Tobi' }]
    ]
  },
  {
    name: 'Greek Bowl', minutes: 30, tags: ['vegetarisch', '≤30 Min'], note: E,
    steps: [
      'Reis nach Packung kochen, etwa 15 Min.',
      'Für das Tzatziki Gurke reiben, mit Sojajoghurt, Knoblauch, Salz und Pfeffer verrühren.',
      'Veganes Gyros in Öl ca. 6 Min knusprig braten.',
      'Tomaten, restliche Gurke und Zwiebel schneiden. Alles in Schalen anrichten, Feta darüberbröseln.'
    ],
    ingredients: [
      ['Reis', 150, 'g', 1], ['Gurke', 1, 'Stk', 2], ['Sojajoghurt', 200, 'g', 2], ['Knoblauch', 1, 'Zehe', 2], ['Salz', 1, 'Prise', 2], ['Pfeffer', 1, 'Prise', 2],
      ['Veganes Gyros', 180, 'g', 3], ['Rapsöl', 1, 'EL', 3],
      ['Tomaten', 200, 'g', 4], ['Zwiebeln', 1, 'Stk', 4], ['Feta', 100, 'g', 4]
    ]
  },
  {
    name: 'Teriyaki-Tofu mit Brokkoli & Reis', minutes: 30, tags: ['vegan', '≤30 Min'], note: E + ' Geht auch mit Satay-Soße.',
    steps: [
      'Reis nach Packung kochen, etwa 15 Min.',
      'Tofu würfeln, in Speisestärke wenden und in Öl ca. 8 Min rundum knusprig braten.',
      'Brokkoli in Röschen teilen und 4 Min dämpfen oder mitbraten.',
      'Teriyakisauce dazugeben, kurz einkochen lassen. Mit Reis und Frühlingszwiebeln servieren.'
    ],
    ingredients: [
      ['Reis', 150, 'g', 1], ['Tofu natur', 200, 'g', 2], ['Speisestärke', 1, 'EL', 2], ['Rapsöl', 2, 'EL', 2],
      ['Brokkoli', 1, 'Stk', 3], ['Teriyakisauce', 4, 'EL', 4], ['Frühlingszwiebeln', 0.5, 'Bund', 4, { optional: true }]
    ]
  },
  {
    name: 'Taco-Salat', minutes: 25, tags: ['vegetarisch', '≤30 Min'], note: E,
    steps: [
      'Veganes Hack in Öl ca. 6 Min krümelig braten, mit Kreuzkümmel, Paprikapulver und Salz würzen.',
      'Salat, Tomaten und Paprika schneiden. Kidneybohnen und Mais abspülen.',
      'Alles in einer großen Schüssel mischen, Hack darauf, mit Reibekäse, Sojajoghurt und zerbröselten Tortilla-Chips toppen.'
    ],
    ingredients: [
      ['Veganes Hack', 180, 'g', 1], ['Rapsöl', 1, 'EL', 1], ['Kreuzkümmel', 1, 'TL', 1], ['Paprikapulver', 1, 'TL', 1], ['Salz', 1, 'Prise', 1],
      ['Salat', 1, 'Stk', 2], ['Tomaten', 200, 'g', 2], ['Paprika', 1, 'Stk', 2], ['Kidneybohnen', 1, 'Dose', 2], ['Mais', 0.5, 'Dose', 2],
      ['Reibekäse', 50, 'g', 3], ['Sojajoghurt', 100, 'g', 3], ['Tortilla-Chips', 0.5, 'Packung', 3]
    ]
  },
  {
    name: 'Feta-Nudeln', minutes: 35, tags: ['vegetarisch', 'resteauglich'], note: E,
    steps: [
      'Ofen auf 200 °C vorheizen. Tomaten in eine Auflaufform, Feta in die Mitte, mit Olivenöl, Knoblauch und Kräutern würzen.',
      'Etwa 25 Min backen. In der Zeit die Nudeln nach Packung kochen.',
      'Feta und Tomaten zerdrücken, Nudeln untermischen, nach Wunsch Spinat oder Rucola unterheben.'
    ],
    ingredients: [
      ['Tomaten', 400, 'g', 1], ['Feta', 200, 'g', 1], ['Olivenöl', 3, 'EL', 1], ['Knoblauch', 2, 'Zehen', 1], ['Italienische Kräuter', 1, 'TL', 1], ['Salz', 1, 'Prise', 1],
      ['Nudeln', 250, 'g', 2], ['Spinat', 100, 'g', 3, { optional: true }]
    ]
  },
  {
    name: 'Hackbällchen Toskana', minutes: 35, tags: ['vegetarisch'], note: E,
    steps: [
      'Veganes Hack mit Paniermehl, Salz und Pfeffer verkneten und kleine Bällchen formen.',
      'Bällchen in Öl ca. 8 Min rundum braten, herausnehmen.',
      'Zwiebel, Knoblauch und getrocknete Tomaten anbraten, mit Soja Cuisine ablöschen, Spinat zufallen lassen, 5 Min köcheln.',
      'Nudeln nach Packung kochen. Bällchen in die Soße geben und mit den Nudeln servieren.'
    ],
    ingredients: [
      ['Veganes Hack', 180, 'g', 1], ['Paniermehl', 2, 'EL', 1], ['Salz', 1, 'Prise', 1], ['Pfeffer', 1, 'Prise', 1], ['Rapsöl', 2, 'EL', 2],
      ['Zwiebeln', 1, 'Stk', 3], ['Knoblauch', 1, 'Zehe', 3], ['Getrocknete Tomaten', 50, 'g', 3], ['Soja Cuisine', 200, 'ml', 3], ['Spinat', 100, 'g', 3],
      ['Nudeln', 200, 'g', 4]
    ]
  },
  {
    name: 'Schnitzel', minutes: 40, tags: ['vegetarisch'], note: E + ' Gern am Sonntag, aber kein fester Termin. Beilagen wechseln (Püree, Kartoffeln, Knödel).',
    steps: [
      'Kartoffeln schälen und in Salzwasser ca. 20 Min weich kochen.',
      'Kohlrabi schälen, in Stifte schneiden und 8 Min garen. Mit Margarine, Soja-Drink und etwas Speisestärke zu einer hellen Soße binden.',
      'Schnitzel in Öl von jeder Seite ca. 4 Min braten.',
      'Kartoffeln abgießen, nach Wunsch zu Püree stampfen. Alles zusammen servieren.'
    ],
    ingredients: [
      ['Kartoffeln', 500, 'g', 1], ['Salz', 1, 'TL', 1],
      ['Kohlrabi', 1, 'Stk', 2], ['Margarine', 20, 'g', 2], ['Soja-Drink', 200, 'ml', 2], ['Speisestärke', 1, 'EL', 2],
      ['Veganes Schnitzel', 2, 'Stk', 3], ['Rapsöl', 2, 'EL', 3]
    ]
  },
  {
    name: 'Halloumi-Wraps', minutes: 20, tags: ['vegetarisch', '≤30 Min'], note: E,
    steps: [
      'Sojajoghurt mit Knoblauch, Salz und Zitrone zu einer Soße verrühren.',
      'Halloumi in Scheiben schneiden und ohne Öl ca. 3 Min pro Seite goldbraun braten.',
      'Salat, Tomaten, Gurke und Paprika schneiden. Wraps kurz erwärmen, füllen, Soße darauf, einrollen.'
    ],
    ingredients: [
      ['Sojajoghurt', 150, 'g', 1], ['Knoblauch', 1, 'Zehe', 1], ['Zitronen', 0.5, 'Stk', 1], ['Salz', 1, 'Prise', 1],
      ['Halloumi', 225, 'g', 2],
      ['Wraps', 4, 'Stk', 3], ['Salat', 0.5, 'Stk', 3], ['Tomaten', 150, 'g', 3], ['Gurke', 0.5, 'Stk', 3], ['Paprika', 1, 'Stk', 3, { optional: true }]
    ]
  },
  {
    name: 'Käse-Lauch-Suppe', minutes: 30, tags: ['vegetarisch', 'resteauglich', '≤30 Min'], note: E,
    steps: [
      'Zwiebel würfeln, Lauch in Ringe schneiden.',
      'Veganes Hack in Öl ca. 5 Min anbraten, Zwiebel und Lauch 5 Min mitdünsten.',
      'Mit Gemüsebrühe ablöschen und 10 Min köcheln lassen.',
      'Schmelzkäse und Soja Cuisine einrühren, bis alles geschmolzen ist. Mit Salz und Pfeffer abschmecken, Brot dazu.'
    ],
    ingredients: [
      ['Zwiebeln', 1, 'Stk', 1], ['Lauch', 2, 'Stk', 1],
      ['Veganes Hack', 180, 'g', 2], ['Rapsöl', 1, 'EL', 2],
      ['Gemüsebrühe', 750, 'ml', 3],
      ['Schmelzkäse', 200, 'g', 4], ['Soja Cuisine', 200, 'ml', 4], ['Salz', 1, 'Prise', 4], ['Pfeffer', 1, 'Prise', 4], ['Brot', 1, 'Stk', 4, { optional: true }]
    ]
  },
  {
    name: 'Burger', minutes: 25, tags: ['vegetarisch', '≤30 Min'], note: E,
    steps: [
      'Patties nach Packung braten, ca. 4 Min pro Seite. Kurz vor Schluss Käse darauflegen.',
      'Buns aufschneiden und in der Pfanne oder im Ofen kurz anrösten.',
      'Salat, Tomaten, Zwiebel und Gewürzgurken schneiden. Burger mit Ketchup und Senf belegen.'
    ],
    ingredients: [
      ['Vegane Burger-Patties', 2, 'Stk', 1], ['Käsescheiben', 2, 'Scheiben', 1],
      ['Burger Buns', 2, 'Stk', 2],
      ['Salat', 0.25, 'Stk', 3], ['Tomaten', 1, 'Stk', 3], ['Zwiebeln', 0.5, 'Stk', 3], ['Gewürzgurken', 4, 'Stk', 3, { optional: true }], ['Ketchup', 2, 'EL', 3], ['Senf', 1, 'TL', 3]
    ]
  },
  {
    name: 'Käsespätzle', minutes: 30, tags: ['vegetarisch', '≤30 Min'], note: E,
    steps: [
      'Zwiebeln in Ringe schneiden und in Margarine ca. 10 Min langsam goldbraun braten.',
      'Spätzle nach Packung erhitzen.',
      'Spätzle und Reibekäse abwechselnd in eine Pfanne oder Form schichten, bis der Käse geschmolzen ist. Röstzwiebeln darüber, dazu Salat.'
    ],
    ingredients: [
      ['Zwiebeln', 2, 'Stk', 1], ['Margarine', 20, 'g', 1],
      ['Spätzle', 400, 'g', 2],
      ['Reibekäse', 150, 'g', 3], ['Pfeffer', 1, 'Prise', 3], ['Salat', 0.5, 'Stk', 3, { optional: true }]
    ]
  },
  {
    name: 'Paprikageschnetzeltes', minutes: 30, tags: ['vegetarisch', '≤30 Min'], note: E + ' Protein nach Lust: Crispies, Soja-Medaillons …',
    steps: [
      'Reis nach Packung kochen, etwa 15 Min.',
      'Protein in Streifen schneiden und in Öl ca. 5 Min scharf anbraten.',
      'Zwiebel und Paprika in Streifen dazugeben, 5 Min mitbraten. Tomatenmark und Paprikapulver kurz mitrösten.',
      'Mit Gemüsebrühe und Soja Cuisine ablöschen und 5 Min köcheln lassen.'
    ],
    ingredients: [
      ['Reis', 150, 'g', 1],
      ['Protein', null, null, 2, { slot: true, note: 'z. B. Vegane Crispies' }], ['Rapsöl', 1, 'EL', 2],
      ['Zwiebeln', 1, 'Stk', 3], ['Paprika', 2, 'Stk', 3], ['Tomatenmark', 1, 'EL', 3], ['Paprikapulver', 2, 'TL', 3],
      ['Gemüsebrühe', 100, 'ml', 4], ['Soja Cuisine', 200, 'ml', 4]
    ]
  },
  {
    name: 'Burger & Wedges', minutes: 45, tags: ['vegetarisch'], note: E,
    steps: [
      'Ofen auf 220 °C vorheizen. Kartoffeln in Spalten schneiden, mit Öl, Paprikapulver und Salz mischen und ca. 30 Min backen.',
      'Patties nach Packung braten, ca. 4 Min pro Seite, Käse darauflegen.',
      'Buns anrösten, mit Salat, Tomate, Zwiebel, Ketchup und Senf belegen. Mit den Wedges servieren.'
    ],
    ingredients: [
      ['Kartoffeln', 600, 'g', 1], ['Olivenöl', 2, 'EL', 1], ['Paprikapulver', 1, 'TL', 1], ['Salz', 1, 'TL', 1],
      ['Vegane Burger-Patties', 2, 'Stk', 2], ['Käsescheiben', 2, 'Scheiben', 2],
      ['Burger Buns', 2, 'Stk', 3], ['Salat', 0.25, 'Stk', 3], ['Tomaten', 1, 'Stk', 3], ['Zwiebeln', 0.5, 'Stk', 3], ['Ketchup', 2, 'EL', 3], ['Senf', 1, 'TL', 3]
    ]
  },
  {
    name: 'Burritos', minutes: 35, tags: ['vegetarisch', 'resteauglich'], note: E,
    steps: [
      'Reis nach Packung kochen, etwa 15 Min.',
      'Zwiebel und Paprika würfeln, mit veganem Hack ca. 8 Min braten. Tomatenmark, Kreuzkümmel und Paprikapulver dazu.',
      'Kidneybohnen und Mais untermischen und 3 Min mitwärmen.',
      'Wraps mit Reis, Füllung, Reibekäse und Sojajoghurt füllen und einrollen. Nach Wunsch kurz in der Pfanne anrösten.'
    ],
    ingredients: [
      ['Reis', 100, 'g', 1],
      ['Zwiebeln', 1, 'Stk', 2], ['Paprika', 1, 'Stk', 2], ['Veganes Hack', 180, 'g', 2], ['Tomatenmark', 1, 'EL', 2], ['Kreuzkümmel', 1, 'TL', 2], ['Paprikapulver', 1, 'TL', 2],
      ['Kidneybohnen', 1, 'Dose', 3], ['Mais', 0.5, 'Dose', 3],
      ['Wraps', 4, 'Stk', 4], ['Reibekäse', 80, 'g', 4], ['Sojajoghurt', 100, 'g', 4]
    ]
  },
  {
    name: 'Süßkartoffel-Gnocchi', minutes: 25, tags: ['vegetarisch', '≤30 Min'], note: E + ' Oft mit Ziegenkäse.',
    steps: [
      'Gnocchi in Margarine ca. 8 Min goldbraun braten.',
      'Knoblauch dazugeben, Spinat zufallen lassen, mit Salz und Pfeffer würzen.',
      'Ziegenkäse darüberbröseln und servieren.'
    ],
    ingredients: [
      ['Gnocchi', 500, 'g', 1, { note: 'Süßkartoffel-Gnocchi' }], ['Margarine', 20, 'g', 1],
      ['Knoblauch', 1, 'Zehe', 2], ['Spinat', 150, 'g', 2], ['Salz', 1, 'Prise', 2], ['Pfeffer', 1, 'Prise', 2],
      ['Ziegenkäse', 100, 'g', 3]
    ]
  },
  {
    name: 'Ofenkartoffel', minutes: 60, tags: ['vegetarisch', 'Lunch'], note: E + ' Oft mit Soße vom Vortag (Curry, Gravy, Suppe).',
    steps: [
      'Ofen auf 200 °C vorheizen. Kartoffeln waschen, mehrmals einstechen, mit Öl und Salz einreiben.',
      'Etwa 50 Min backen, bis sie weich sind.',
      'Quark mit Salz, Pfeffer und Frühlingszwiebeln verrühren. Kartoffeln aufschneiden und füllen.'
    ],
    ingredients: [
      ['Kartoffeln', 2, 'große', 1], ['Olivenöl', 1, 'EL', 1], ['Salz', 1, 'TL', 1],
      ['Quark', 250, 'g', 3], ['Frühlingszwiebeln', 0.5, 'Bund', 3, { optional: true }], ['Pfeffer', 1, 'Prise', 3]
    ]
  },
  {
    name: 'Jurassic Park', minutes: 30, tags: ['vegetarisch', '≤30 Min'], note: E + ' Dino-Nuggets mit Kartoffelbrei, Brokkoli und Gravy.',
    steps: [
      'Kartoffeln schälen und in Salzwasser ca. 20 Min weich kochen.',
      'Dino-Nuggets nach Packung im Ofen backen, meist ca. 15 Min.',
      'Brokkoli in Röschen 5 Min dämpfen. Bratensoße nach Packung anrühren.',
      'Kartoffeln mit Soja-Drink und Margarine zu Brei stampfen. Alles anrichten, Gravy darüber.'
    ],
    ingredients: [
      ['Kartoffeln', 600, 'g', 1], ['Salz', 1, 'TL', 1],
      ['Dino-Nuggets', 1, 'Packung', 2],
      ['Brokkoli', 1, 'Stk', 3], ['Bratensoße', 1, 'Packung', 3],
      ['Soja-Drink', 150, 'ml', 4], ['Margarine', 20, 'g', 4]
    ]
  }
];
