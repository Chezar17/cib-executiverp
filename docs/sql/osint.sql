-- ============================================================
--  OSINT — city map (places, gang locations, photos)
--  Run once in Supabase → SQL Editor → New query → paste → Run.
--  Safe to run again (it only adds what is missing).
--
--  The old Gang Intel data stays in the "gangs" table. A gang place
--  on the OSINT map points to its gangs row (gang_id), so deleting a
--  place never deletes the gang itself.
-- ============================================================

-- Categories (Gang, Restaurant, Gas Station, …) — CIB can add / edit them on the page
create table if not exists osint_categories (
  id            bigserial primary key,
  name          text not null,
  icon          text not null default 'pin',
  color         text not null default '#C9A84C',
  is_gang       boolean not null default false,
  restricted    boolean not null default false,   -- new places in this category start "restricted"
  template      jsonb not null default '[]'::jsonb, -- detail fields offered for new places, e.g. ["Opening hours","Phone"]
  sort          int not null default 100,
  created_at    timestamptz not null default now(),
  updated_at    timestamptz not null default now()
);

-- Places on the map
create table if not exists osint_places (
  id            bigserial primary key,
  category_id   bigint references osint_categories(id) on delete set null,
  gang_id       bigint,                              -- gangs.id for gang places
  name          text not null,
  area          text,
  description   text,
  details       jsonb not null default '[]'::jsonb,  -- [{ "k": "Opening hours", "v": "24/7" }, …]
  tags          text[] not null default '{}',
  photos        jsonb not null default '[]'::jsonb,  -- [{ "url": "https://…", "caption": "…" }, …]
  pos           jsonb,                               -- point on the 3D map { x, y, z }
  eye           jsonb,                               -- camera position used to fly to it { x, y, z }
  pin_icon      text,                                -- optional small picture shown as the pin
  visibility    text not null default 'public',      -- 'public' | 'restricted'
  verified_at   date,
  is_deleted    boolean not null default false,
  created_by    text,
  created_by_name text,
  created_at    timestamptz not null default now(),
  updated_by    text,
  updated_by_name text,
  updated_at    timestamptz not null default now()
);
-- (for databases set up with the first version of this file)
alter table osint_places add column if not exists pin_icon text;

create index if not exists osint_places_cat on osint_places(category_id) where is_deleted = false;
create index if not exists osint_places_gang on osint_places(gang_id) where is_deleted = false;

-- Change history (one line per save; saves by the same person within 15 minutes are merged)
create table if not exists osint_history (
  id            bigserial primary key,
  report_id     text not null,                       -- the place id
  actor_badge   text,
  actor_name    text,
  action        text not null,
  changes       jsonb not null default '[]'::jsonb,
  save_count    int not null default 1,
  created_at    timestamptz not null default now(),
  updated_at    timestamptz not null default now()
);
create index if not exists osint_history_place on osint_history(report_id, id desc);

-- Small site settings: osint_public (open to public?), osint_view (starting view), osint_water (colour around the map)
create table if not exists site_settings (
  key           text primary key,
  value         jsonb,
  updated_at    timestamptz not null default now(),
  updated_by    text
);
insert into site_settings (key, value) values ('osint_public', 'true'::jsonb) on conflict (key) do nothing;

-- Only the server (service key) may touch these tables
alter table osint_categories enable row level security;
alter table osint_places     enable row level security;
alter table osint_history    enable row level security;
alter table site_settings    enable row level security;

-- Starting categories (only added when the table is still empty)
insert into osint_categories (name, icon, color, is_gang, restricted, template, sort)
select * from (values
  ('Gang',           'gang',       '#B5443A', true,  true,  '[]'::jsonb, 10),
  ('Restaurant',     'restaurant', '#C8763A', false, false, '["Opening hours","Phone","Owner","Cuisine"]'::jsonb, 20),
  ('Gas Station',    'gas',        '#B89B55', false, false, '["Opening hours","Brand"]'::jsonb, 30),
  ('Store',          'store',      '#6E9A6A', false, false, '["Opening hours","Phone","Owner"]'::jsonb, 40),
  ('Clothing Store', 'clothing',   '#9C7BB5', false, false, '["Opening hours","Owner"]'::jsonb, 50),
  ('Bar / Club',     'bar',        '#5F8FB5', false, false, '["Opening hours","Owner"]'::jsonb, 60),
  ('Hospital',       'hospital',   '#C0574B', false, false, '["Phone","Emergency"]'::jsonb, 70),
  ('Police',         'police',     '#4F7FC9', false, false, '["Phone","Department"]'::jsonb, 80),
  ('Mechanic',       'mechanic',   '#8A95AA', false, false, '["Opening hours","Owner","Phone"]'::jsonb, 90),
  ('Other',          'pin',        '#C9A84C', false, false, '[]'::jsonb, 999)
) as v(name, icon, color, is_gang, restricted, template, sort)
where not exists (select 1 from osint_categories);

-- Photo uploads (public pictures, like the autopsy photos)
insert into storage.buckets (id, name, public)
values ('osint-photos', 'osint-photos', true)
on conflict (id) do nothing;


-- ============================================================
--  v12 additions: drawn zones + homicide incident pins
-- ============================================================

-- Homicide incident pins point at an Investigation Report
alter table osint_places     add column if not exists report_id text;
-- (first v12 version made it a number column; report ids are text, so make sure it's text)
alter table osint_places     alter column report_id type text using report_id::text;
alter table osint_categories add column if not exists is_incident boolean not null default false;
create index if not exists osint_places_report on osint_places(report_id) where is_deleted = false;

-- The Homicide category (only added once)
insert into osint_categories (name, icon, color, is_gang, is_incident, restricted, template, sort)
select 'Homicide', 'skull', '#9E2B3A', false, true, true, '[]'::jsonb, 15
where not exists (select 1 from osint_categories where is_incident = true);

-- Drawn zones: gang territory, jurisdiction, other
create table if not exists osint_areas (
  id              bigserial primary key,
  name            text not null,
  kind            text not null default 'other',      -- 'gang' | 'jurisdiction' | 'other'
  color           text not null default '#C9A84C',
  gang_id         bigint,                              -- gangs.id for gang territory
  notes           text,
  points          jsonb not null default '[]'::jsonb,  -- corners on the map [[x,y,z], …]
  closed          boolean not null default true,       -- true = shaded zone, false = border line
  visibility      text not null default 'public',      -- 'public' | 'restricted'
  is_deleted      boolean not null default false,
  created_by      text,
  created_by_name text,
  created_at      timestamptz not null default now(),
  updated_by      text,
  updated_by_name text,
  updated_at      timestamptz not null default now()
);
alter table osint_areas enable row level security;


-- ============================================================
--  v19 additions: Lore & Sightings pins
-- ============================================================
alter table osint_categories add column if not exists is_lore boolean not null default false;
alter table osint_places     add column if not exists lore_type text;          -- sighting | ghost | legend | ufo | cryptid | other
alter table osint_places     add column if not exists lore_seen_at timestamptz; -- last sighted

insert into osint_categories (name, icon, color, is_gang, is_incident, is_lore, restricted, template, sort)
select 'Lore & Sightings', 'eye', '#9B6BFF', false, false, true, false, '[]'::jsonb, 16
where not exists (select 1 from osint_categories where is_lore = true);


-- ── Intelligence Briefings ─────────────────────────────────────
create table if not exists osint_briefs (
  id          bigserial primary key,
  code        text not null unique,
  title       text not null,
  data        jsonb not null default '{}'::jsonb,
  pass_hash   text,
  expires_at  timestamptz,
  closed      boolean not null default false,
  open_count  integer not null default 0,
  created_by  text,
  updated_by  text,
  created_at  timestamptz not null default now(),
  updated_at  timestamptz not null default now(),
  is_deleted  boolean not null default false
);
create index if not exists osint_briefs_live on osint_briefs (is_deleted, updated_at desc);
create table if not exists osint_brief_tries (
  key         text primary key,
  count       integer not null default 0,
  until       timestamptz,
  updated_at  timestamptz not null default now()
);
alter table osint_briefs enable row level security;
alter table osint_brief_tries enable row level security;
