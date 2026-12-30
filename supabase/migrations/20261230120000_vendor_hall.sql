-- Vendor Hall app (js/apps/vendor-hall): planning a hall of permanent and temporary
-- vendors with plenty of seating. Vendors, possible locations, a timeline for both,
-- to-dos, and notes. Every row is private to the signed-in user.
-- (The plan itself, its name, vision, and targets, is a row in user_settings.)

-- Vendors: who they are, what they need, and where the conversation stands
create table if not exists public.hall_vendors (
  user_id    uuid        not null default auth.uid() references auth.users (id) on delete cascade,
  id         text        not null,
  name              text not null default '',           -- the business
  contact_name      text not null default '',
  category          text not null default '',           -- Food, Coffee, Vintage ... (anything)
  spot              text not null default 'permanent',  -- permanent | temporary | either
  email             text not null default '',
  phone             text not null default '',
  social            text not null default '',
  website           text not null default '',
  based_in          text not null default '',           -- where they sell now
  source            text not null default '',           -- how you found them
  needs             text not null default '',           -- space, power, water, venting ...
  monthly_rent      numeric(12,2),
  notes             text not null default '',
  status            text not null default 'not_contacted', -- not_contacted | contacted | meeting_set | interested | not_interested | signed
  status_entered_at timestamptz,
  meeting_on        date,
  meeting_time      text not null default '',           -- hh:mm
  last_contacted    date,
  next_follow_up    date,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  primary key (user_id, id)
);
alter table public.hall_vendors enable row level security;
create policy "Users manage their own hall vendors"
  on public.hall_vendors for all
  to authenticated
  using ((select auth.uid()) = user_id)
  with check ((select auth.uid()) = user_id);
grant select, insert, update, delete on public.hall_vendors to authenticated;

-- Locations: buildings that could become the hall
create table if not exists public.hall_locations (
  user_id    uuid        not null default auth.uid() references auth.users (id) on delete cascade,
  id         text        not null,
  name              text not null default '',
  address           text not null default '',
  area              text not null default '',           -- neighborhood
  kind              text not null default '',           -- Warehouse, Storefront ... (anything)
  sqft              numeric(12,0),
  monthly_rent      numeric(12,2),
  seats             numeric(8,0),                       -- how many would fit
  permanent_spots   numeric(8,0),
  temporary_spots   numeric(8,0),
  rating            numeric(2,0),                       -- 1 to 5
  features          jsonb not null default '[]',        -- ["Parking", ...]
  contact_name      text not null default '',           -- broker or landlord
  email             text not null default '',
  phone             text not null default '',
  link              text not null default '',           -- the listing
  pros              text not null default '',
  cons              text not null default '',
  notes             text not null default '',
  status            text not null default 'found',      -- found | contacted | tour_set | shortlisted | negotiating | chosen | ruled_out
  status_entered_at timestamptz,
  tour_on           date,
  tour_time         text not null default '',           -- hh:mm
  last_contacted    date,
  next_follow_up    date,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  primary key (user_id, id)
);
alter table public.hall_locations enable row level security;
create policy "Users manage their own hall locations"
  on public.hall_locations for all
  to authenticated
  using ((select auth.uid()) = user_id)
  with check ((select auth.uid()) = user_id);
grant select, insert, update, delete on public.hall_locations to authenticated;

-- Timeline for a vendor or a location: emails, calls, meetings, tours, notes, and status changes
create table if not exists public.hall_activities (
  user_id    uuid        not null default auth.uid() references auth.users (id) on delete cascade,
  id         text        not null,
  record_id   text not null default '',                 -- the vendor's or location's id
  happened_on date,
  kind        text not null default 'note',
  text        text not null default '',
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  primary key (user_id, id)
);
alter table public.hall_activities enable row level security;
create policy "Users manage their own hall activities"
  on public.hall_activities for all
  to authenticated
  using ((select auth.uid()) = user_id)
  with check ((select auth.uid()) = user_id);
grant select, insert, update, delete on public.hall_activities to authenticated;

-- To-dos for the project
create table if not exists public.hall_tasks (
  user_id    uuid        not null default auth.uid() references auth.users (id) on delete cascade,
  id         text        not null,
  text       text        not null default '',
  area       text        not null default '',           -- Permits, Money, Design ... (anything)
  due        date,
  done_on    date,                                      -- empty until it's done
  notes      text        not null default '',
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  primary key (user_id, id)
);
alter table public.hall_tasks enable row level security;
create policy "Users manage their own hall tasks"
  on public.hall_tasks for all
  to authenticated
  using ((select auth.uid()) = user_id)
  with check ((select auth.uid()) = user_id);
grant select, insert, update, delete on public.hall_tasks to authenticated;

-- Notes
create table if not exists public.hall_notes (
  user_id    uuid        not null default auth.uid() references auth.users (id) on delete cascade,
  id         text        not null,
  title      text        not null default '',
  body       text        not null default '',
  topic      text        not null default '',
  pinned     boolean     not null default false,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  primary key (user_id, id)
);
alter table public.hall_notes enable row level security;
create policy "Users manage their own hall notes"
  on public.hall_notes for all
  to authenticated
  using ((select auth.uid()) = user_id)
  with check ((select auth.uid()) = user_id);
grant select, insert, update, delete on public.hall_notes to authenticated;
