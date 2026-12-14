-- Collectibles app (js/apps/collectibles): a log of everything you collect besides the
-- trading cards in The Manavault. One row per item, private to the signed-in user.
-- Money is for the whole line (all of its quantity). The photo is a small JPEG data URL.
create table if not exists public.collectibles (
  user_id    uuid        not null default auth.uid() references auth.users (id) on delete cascade,
  id         text        not null,
  name       text        not null default '',
  category   text        not null default '',      -- Coins, Comics, LEGO ... (anything)
  status     text        not null default 'owned', -- owned | wanted | sold
  qty        integer     not null default 1,
  condition  text        not null default '',
  grading    text        not null default '',      -- e.g. PSA 9, CGC 9.8
  paid       numeric(12,2),
  paid_on    text        not null default '',      -- yyyy-mm-dd
  value      numeric(12,2),                        -- what it's worth now
  valued_on  text        not null default '',
  sold_for   numeric(12,2),
  sold_on    text        not null default '',
  location   text        not null default '',      -- where it's kept
  photo      text        not null default '',
  link       text        not null default '',
  notes      text        not null default '',
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  primary key (user_id, id)
);
alter table public.collectibles enable row level security;
create policy "Users manage their own collectibles"
  on public.collectibles for all
  to authenticated
  using ((select auth.uid()) = user_id)
  with check ((select auth.uid()) = user_id);
grant select, insert, update, delete on public.collectibles to authenticated;
