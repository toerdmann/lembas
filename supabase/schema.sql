-- LEMBAS – Datenbank-Setup
-- Einmal komplett im Supabase SQL Editor ausführen (New query → einfügen → Run).
-- Kann gefahrlos mehrfach ausgeführt werden. Vorher die beiden Mail-Platzhalter unten ersetzen
-- (echte Adressen nie ins öffentliche Repo committen).

-- ---------------------------------------------------------------------------
-- Haushalt und Mitglieder
-- ---------------------------------------------------------------------------
create table if not exists public.household (
  id         uuid primary key default gen_random_uuid(),
  name       text not null,
  settings   jsonb not null default '{}'::jsonb,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

-- Vorerst genau ein Haushalt mit fester ID
insert into public.household (id, name) values ('00000000-0000-0000-0000-000000000001', 'Unser Haushalt')
on conflict (id) do nothing;

-- Gästeliste: nur diese Adressen sehen überhaupt Daten
create table if not exists public.member (
  email        text primary key,
  household_id uuid not null references public.household (id) on delete cascade,
  name         text not null,
  role         text not null check (role in ('owner', 'partner')),
  user_id      uuid unique
);

insert into public.member (email, household_id, name, role) values
  ('__TOBI_EMAIL__',  '00000000-0000-0000-0000-000000000001', 'Tobi',  'owner'),
  ('__SARAH_EMAIL__', '00000000-0000-0000-0000-000000000001', 'Sarah', 'partner')
on conflict (email) do update set name = excluded.name, role = excluded.role, household_id = excluded.household_id;

-- Haushalt der eingeloggten Person (null = nicht verknüpft → sieht nichts)
create or replace function public.my_household() returns uuid
language sql stable security definer set search_path = public as $$
  select household_id from public.member where user_id = auth.uid()
$$;

-- Verknüpft die eingeloggte Person über ihre Mail-Adresse mit ihrem Gästelisten-Eintrag
create or replace function public.claim_member() returns json
language plpgsql security definer set search_path = public as $$
declare
  m public.member;
begin
  update public.member set user_id = auth.uid()
   where lower(email) = lower(coalesce(auth.jwt() ->> 'email', ''))
     and (user_id is null or user_id = auth.uid())
  returning * into m;
  if not found then
    return null;
  end if;
  return json_build_object('name', m.name, 'role', m.role, 'household_id', m.household_id);
end
$$;

-- ---------------------------------------------------------------------------
-- Katalog und Vorrat
-- ---------------------------------------------------------------------------
-- Kategorien; sort = Laufweg im Laden (Gruppierung der Einkaufsliste)
create table if not exists public.category (
  id           uuid primary key default gen_random_uuid(),
  household_id uuid not null default public.my_household() references public.household (id) on delete cascade,
  name         text not null,
  emoji        text,
  sort         integer not null default 0,
  created_at   timestamptz not null default now(),
  updated_at   timestamptz not null default now(),
  unique (household_id, name)
);

-- Artikelkatalog
create table if not exists public.item (
  id              uuid primary key default gen_random_uuid(),
  household_id    uuid not null default public.my_household() references public.household (id) on delete cascade,
  name            text not null,
  aliases         text[] not null default '{}',
  category_id     uuid references public.category (id) on delete set null,
  emoji           text,
  location        text not null default 'kuehlschrank' check (location in ('kuehlschrank', 'tk', 'vorrat')),
  tracking        text not null default 'vorrat' check (tracking in ('frisch', 'vorrat', 'basic', 'nicht_tracken')),
  shelf_life_days integer check (shelf_life_days > 0),
  pack_size       numeric check (pack_size > 0),
  pack_unit       text check (pack_unit in ('g', 'ml', 'stk')),
  basic_status    text check (basic_status in ('ok', 'fast_alle', 'leer')),
  count_unit      text not null default 'packung' check (count_unit in ('packung', 'stueck', 'bund', 'glas', 'dose')),
  archived        boolean not null default false,
  created_at      timestamptz not null default now(),
  updated_at      timestamptz not null default now(),
  check (basic_status is null or tracking = 'basic'),
  unique (household_id, name)
);

-- Zählwort (M2): gezählt wird weiter in ganzen/halben Einheiten, nur das Wort ändert sich (2 Stück Paprika, 1 Bund).
alter table public.item add column if not exists count_unit text not null default 'packung'
  check (count_unit in ('packung', 'stueck', 'bund', 'glas', 'dose'));

-- Bestand in Chargen. Tiefkühlen pausiert die Haltbarkeit:
-- beim Einfrieren days_left_at_freeze merken, beim Auftauen expires_on = heute + days_left_at_freeze.
create table if not exists public.stock (
  id                  uuid primary key default gen_random_uuid(),
  household_id        uuid not null default public.my_household() references public.household (id) on delete cascade,
  item_id             uuid not null references public.item (id) on delete cascade,
  packs               numeric(6,1) not null default 1 check (packs > 0 and packs * 2 = trunc(packs * 2)),
  expires_on          date,
  frozen              boolean not null default false,
  days_left_at_freeze integer,
  created_at          timestamptz not null default now(),
  updated_at          timestamptz not null default now()
);

-- ---------------------------------------------------------------------------
-- Rezepte
-- ---------------------------------------------------------------------------
create table if not exists public.recipe (
  id           uuid primary key default gen_random_uuid(),
  household_id uuid not null default public.my_household() references public.household (id) on delete cascade,
  name         text not null,
  aliases      text[] not null default '{}',
  tags         text[] not null default '{}',
  cuisine      text,
  servings     integer not null default 2 check (servings > 0),
  minutes      integer check (minutes > 0),
  note         text,
  reviewed     boolean not null default false,   -- false = „ungeprüft“ (z. B. Entwurf aus dem Seed-Import)
  archived     boolean not null default false,
  created_at   timestamptz not null default now(),
  updated_at   timestamptz not null default now(),
  unique (household_id, name)
);

create table if not exists public.recipe_step (
  id           uuid primary key default gen_random_uuid(),
  household_id uuid not null default public.my_household() references public.household (id) on delete cascade,
  recipe_id    uuid not null references public.recipe (id) on delete cascade,
  pos          integer not null,
  text         text not null,
  created_at   timestamptz not null default now(),
  updated_at   timestamptz not null default now()
);

-- Zutat = konkreter Artikel ODER Kategorie-Slot („irgendein Protein“)
create table if not exists public.recipe_ingredient (
  id           uuid primary key default gen_random_uuid(),
  household_id uuid not null default public.my_household() references public.household (id) on delete cascade,
  recipe_id    uuid not null references public.recipe (id) on delete cascade,
  item_id      uuid references public.item (id) on delete restrict,
  category_id  uuid references public.category (id) on delete restrict,
  amount       numeric check (amount > 0),
  unit         text,
  optional     boolean not null default false,
  step_id      uuid references public.recipe_step (id) on delete set null,
  pos          integer not null default 0,
  note         text,
  created_at   timestamptz not null default now(),
  updated_at   timestamptz not null default now(),
  check ((item_id is null) <> (category_id is null))
);

-- ---------------------------------------------------------------------------
-- Plan
-- ---------------------------------------------------------------------------
-- Fixtermine, z. B. Freitag → Pizza. weekday nach ISO: 1 = Montag … 7 = Sonntag.
create table if not exists public.fixed_slot (
  id            uuid primary key default gen_random_uuid(),
  household_id  uuid not null default public.my_household() references public.household (id) on delete cascade,
  weekday       smallint not null check (weekday between 1 and 7),
  meal          text not null default 'abend' check (meal in ('abend', 'mittag')),
  recipe_id     uuid references public.recipe (id) on delete cascade,
  tag           text,                              -- statt Rezept: Rezept-Tag (z. B. „neu“ für Etappe 3)
  every_n_weeks smallint not null default 1 check (every_n_weeks >= 1),
  anchor_date   date not null default current_date, -- Bezugswoche für „alle n Wochen“
  active        boolean not null default true,
  created_at    timestamptz not null default now(),
  updated_at    timestamptz not null default now(),
  check (recipe_id is not null or tag is not null)
);

create table if not exists public.plan_entry (
  id            uuid primary key default gen_random_uuid(),
  household_id  uuid not null default public.my_household() references public.household (id) on delete cascade,
  date          date not null,
  meal          text not null default 'abend' check (meal in ('abend', 'mittag')),
  kind          text not null default 'kochen' check (kind in ('kochen', 'reste', 'fertig', 'nicht_kochen')),
  recipe_id     uuid references public.recipe (id) on delete set null,
  item_id       uuid references public.item (id) on delete set null,   -- bei „fertig“: z. B. TK-Pizza aus dem Vorrat
  leftover_of   uuid references public.plan_entry (id) on delete set null,
  servings      integer check (servings > 0),
  status        text not null default 'geplant' check (status in ('geplant', 'gegessen', 'uebersprungen')),
  note          text,
  deviations    jsonb not null default '{}'::jsonb,  -- {"Tobi": "+ Salami"}
  fixed_slot_id uuid references public.fixed_slot (id) on delete set null,
  source        text not null default 'app' check (source in ('app', 'historie')),
  raw_text      text,
  created_at    timestamptz not null default now(),
  updated_at    timestamptz not null default now()
);
create index if not exists plan_entry_date on public.plan_entry (household_id, date);

-- ---------------------------------------------------------------------------
-- Einkauf
-- ---------------------------------------------------------------------------
-- Artikel ODER Freitext. Wird aus Plan minus Vorrat berechnet, aber gespeichert (offline + Realtime).
create table if not exists public.shopping_item (
  id           uuid primary key default gen_random_uuid(),
  household_id uuid not null default public.my_household() references public.household (id) on delete cascade,
  item_id      uuid references public.item (id) on delete cascade,
  text         text,
  packs        numeric(6,1) not null default 1 check (packs > 0),
  source       text not null default 'manuell' check (source in ('plan', 'fast_alle', 'leer', 'manuell')),
  needed_by    date,
  checked_by   uuid,
  checked_at   timestamptz,
  confirmed_at timestamptz,
  created_at   timestamptz not null default now(),
  updated_at   timestamptz not null default now(),
  check ((item_id is null) <> (nullif(btrim(text), '') is null))
);

-- Zuordnung externer Produktnamen (Picnic, Barcode, Angebote) → Artikel oder „ignorieren“. Ab Etappe 2 genutzt.
create table if not exists public.external_mapping (
  id            uuid primary key default gen_random_uuid(),
  household_id  uuid not null default public.my_household() references public.household (id) on delete cascade,
  source        text not null check (source in ('picnic', 'barcode', 'angebot')),
  external_key  text not null,
  external_name text,
  item_id       uuid references public.item (id) on delete cascade,
  ignore        boolean not null default false,
  pack_size     numeric check (pack_size > 0),
  pack_unit     text check (pack_unit in ('g', 'ml', 'stk')),
  created_at    timestamptz not null default now(),
  updated_at    timestamptz not null default now(),
  check (not (ignore and item_id is not null)),
  unique (household_id, source, external_key)
);

-- ---------------------------------------------------------------------------
-- Protokoll (für „Rückgängig“): zusammengehörige Buchungen teilen eine batch_id
-- ---------------------------------------------------------------------------
create table if not exists public.event_log (
  id           uuid primary key default gen_random_uuid(),
  household_id uuid not null default public.my_household() references public.household (id) on delete cascade,
  batch_id     uuid not null,
  at           timestamptz not null default now(),
  user_id      uuid default auth.uid(),
  kind         text not null,
  payload      jsonb not null default '{}'::jsonb,   -- vorher/nachher
  undone_at    timestamptz
);
create index if not exists event_log_batch on public.event_log (household_id, batch_id);

-- ---------------------------------------------------------------------------
-- updated_at setzt immer die Datenbank
-- ---------------------------------------------------------------------------
create or replace function public.touch_updated() returns trigger
language plpgsql as $$
begin
  new.updated_at := now();
  return new;
end
$$;

do $$
declare t text;
begin
  foreach t in array array['household', 'category', 'item', 'stock', 'recipe', 'recipe_step', 'recipe_ingredient',
                           'fixed_slot', 'plan_entry', 'shopping_item', 'external_mapping'] loop
    execute format('drop trigger if exists %1$s_touch on public.%1$I', t);
    execute format('create trigger %1$s_touch before update on public.%1$I for each row execute function public.touch_updated()', t);
  end loop;
end
$$;

-- ---------------------------------------------------------------------------
-- Zugriffsregeln (Row Level Security): alles auf den eigenen Haushalt beschränkt
-- ---------------------------------------------------------------------------
alter table public.household enable row level security;
alter table public.member    enable row level security;

drop policy if exists household_read on public.household;
create policy household_read on public.household
  for select to authenticated using (id = public.my_household());
drop policy if exists household_update on public.household;
create policy household_update on public.household
  for update to authenticated using (id = public.my_household()) with check (id = public.my_household());

drop policy if exists member_read on public.member;
create policy member_read on public.member
  for select to authenticated using (household_id = public.my_household());

do $$
declare t text;
begin
  foreach t in array array['category', 'item', 'stock', 'recipe', 'recipe_step', 'recipe_ingredient',
                           'fixed_slot', 'plan_entry', 'shopping_item', 'external_mapping', 'event_log'] loop
    execute format('alter table public.%I enable row level security', t);
    execute format('drop policy if exists %1$s_household on public.%1$I', t);
    execute format('create policy %1$s_household on public.%1$I for all to authenticated
                      using (household_id = public.my_household())
                      with check (household_id = public.my_household())', t);
  end loop;
end
$$;

-- ---------------------------------------------------------------------------
-- Rechte (explizite Grants für die Data API – nur eingeloggte Personen, nie anonym)
-- ---------------------------------------------------------------------------
grant usage on schema public to authenticated;
revoke all on all tables in schema public from anon;
grant select, update on public.household to authenticated;
grant select on public.member to authenticated;
grant select, insert, update, delete on
  public.category, public.item, public.stock, public.recipe, public.recipe_step, public.recipe_ingredient,
  public.fixed_slot, public.plan_entry, public.shopping_item, public.external_mapping
  to authenticated;
grant select, insert, update on public.event_log to authenticated;
revoke execute on function public.my_household(), public.claim_member() from anon, public;
grant execute on function public.my_household(), public.claim_member() to authenticated;

-- ---------------------------------------------------------------------------
-- Live-Updates zwischen den Handys
-- ---------------------------------------------------------------------------
do $$
declare t text;
begin
  foreach t in array array['item', 'stock', 'plan_entry', 'shopping_item'] loop
    execute format('alter table public.%I replica identity full', t);
    begin
      execute format('alter publication supabase_realtime add table public.%I', t);
    exception when duplicate_object then null;
    end;
  end loop;
end
$$;

-- ===========================================================================
-- M3.5 Rezepte-Umbau: Slots, Optionen, Varianten, Unterrezepte, Personen
-- In sich geschlossen und mehrfach ausführbar. scripts/umbau.mjs schneidet den Block ab hier für bestehende Datenbanken aus.
-- ===========================================================================
-- Personen = Mitglieder. Eigene ID, damit die Mail-Adresse nicht als Schlüssel in anderen Tabellen steht.
alter table public.member add column if not exists id uuid not null default gen_random_uuid();
create unique index if not exists member_id_key on public.member (id);

-- Unterrezept (z. B. Pizzateig). Basismenge nur, wenn nicht in Portionen gerechnet wird (480 g Teig); sonst gilt servings.
alter table public.recipe add column if not exists is_sub boolean not null default false;
alter table public.recipe add column if not exists base_amount numeric check (base_amount > 0);
alter table public.recipe add column if not exists base_unit text;

-- Schritt: wie viel Aufmerksamkeit er braucht, dazu ein optionaler Tipp
alter table public.recipe_step add column if not exists kind text not null default 'aktiv' check (kind in ('aktiv', 'dranbleiben', 'nebenbei'));
alter table public.recipe_step add column if not exists tip text;

-- Variante = benannte Vorauswahl unter einem Basisgericht. Keine eigenen Schritte.
create table if not exists public.recipe_variant (
  id           uuid primary key default gen_random_uuid(),
  household_id uuid not null default public.my_household() references public.household (id) on delete cascade,
  recipe_id    uuid not null references public.recipe (id) on delete cascade,
  name         text not null,
  note         text,
  reviewed     boolean not null default false,
  pos          integer not null default 0,
  created_at   timestamptz not null default now(),
  updated_at   timestamptz not null default now(),
  unique (recipe_id, name)
);

-- Zutatenzeile = Slot. Einfache Zutat: ohne Namen, genau eine Option. variant_id gesetzt = nur in dieser Variante.
alter table public.recipe_ingredient add column if not exists name text;
alter table public.recipe_ingredient add column if not exists required boolean not null default true;
alter table public.recipe_ingredient add column if not exists per_person boolean not null default false;
alter table public.recipe_ingredient add column if not exists variant_id uuid references public.recipe_variant (id) on delete cascade;

-- Option = Artikel ODER Kategorie ODER Unterrezept. member_id: für wen (nur bei pro-Person-Zeilen).
create table if not exists public.ingredient_option (
  id            uuid primary key default gen_random_uuid(),
  household_id  uuid not null default public.my_household() references public.household (id) on delete cascade,
  ingredient_id uuid not null references public.recipe_ingredient (id) on delete cascade,
  item_id       uuid references public.item (id) on delete restrict,
  category_id   uuid references public.category (id) on delete restrict,
  recipe_id     uuid references public.recipe (id) on delete restrict,
  amount        numeric check (amount > 0),
  unit          text,
  role          text not null default 'bevorzugt' check (role in ('bevorzugt', 'geht_auch', 'extra')),
  member_id     uuid references public.member (id) on delete cascade,
  hint          text,
  pos           integer not null default 0,
  created_at    timestamptz not null default now(),
  updated_at    timestamptz not null default now(),
  check (num_nonnulls(item_id, category_id, recipe_id) = 1)
);
create index if not exists ingredient_option_row on public.ingredient_option (ingredient_id);

-- Welche Optionen eine Variante vorauswählt (die Zeile ergibt sich aus der Option)
create table if not exists public.variant_choice (
  id           uuid primary key default gen_random_uuid(),
  household_id uuid not null default public.my_household() references public.household (id) on delete cascade,
  variant_id   uuid not null references public.recipe_variant (id) on delete cascade,
  option_id    uuid not null references public.ingredient_option (id) on delete cascade,
  created_at   timestamptz not null default now(),
  updated_at   timestamptz not null default now(),
  unique (variant_id, option_id)
);

alter table public.plan_entry add column if not exists variant_id uuid references public.recipe_variant (id) on delete set null;

-- Bisherige Zutaten umziehen: Artikel/Kategorie, Menge und Einheit in eine Option, „optional“ wird „nicht Pflicht“
do $$
begin
  if exists (select 1 from information_schema.columns where table_schema = 'public' and table_name = 'recipe_ingredient' and column_name = 'item_id') then
    insert into public.ingredient_option (household_id, ingredient_id, item_id, category_id, amount, unit)
      select household_id, id, item_id, category_id, amount, unit from public.recipe_ingredient;
    update public.recipe_ingredient set required = not optional;
    alter table public.recipe_ingredient drop column item_id, drop column category_id, drop column amount, drop column unit, drop column optional;
  end if;
end
$$;

do $$
declare t text;
begin
  foreach t in array array['recipe_variant', 'ingredient_option', 'variant_choice'] loop
    execute format('drop trigger if exists %1$s_touch on public.%1$I', t);
    execute format('create trigger %1$s_touch before update on public.%1$I for each row execute function public.touch_updated()', t);
    execute format('alter table public.%I enable row level security', t);
    execute format('drop policy if exists %1$s_household on public.%1$I', t);
    execute format('create policy %1$s_household on public.%1$I for all to authenticated
                      using (household_id = public.my_household())
                      with check (household_id = public.my_household())', t);
    execute format('revoke all on public.%I from anon', t);
    execute format('grant select, insert, update, delete on public.%I to authenticated', t);
  end loop;
end
$$;
