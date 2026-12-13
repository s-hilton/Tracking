-- Card Tracking app (js/apps/card-tracking): Magic cards kept in binders.
-- Every row is private to the signed-in user.

-- Binders on the shelves, in the order you put them, laid out like the real thing:
-- a grid of rows × cols pockets per page, a number of pages, and whether page 1 sits
-- on the right (as when you open a real binder) or the left.
create table if not exists public.card_binders (
  user_id    uuid        not null default auth.uid() references auth.users (id) on delete cascade,
  id         text        not null,
  name       text        not null default '',
  position   integer     not null default 0,
  rows        integer     not null default 3,
  cols        integer     not null default 3,
  pages       integer     not null default 20,
  first_right boolean     not null default true,
  color      text        not null default '',
  notes      text        not null default '',
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  primary key (user_id, id)
);
alter table public.card_binders enable row level security;
create policy "Users manage their own binders"
  on public.card_binders for all
  to authenticated
  using ((select auth.uid()) = user_id)
  with check ((select auth.uid()) = user_id);
grant select, insert, update, delete on public.card_binders to authenticated;

-- Pockets in a binder: one exact printing each. position is the pocket number in the
-- binder counted from 0 (page = position / (rows × cols)); pockets can be left empty.
-- owned = false means you're still looking for it (shown in grey); copies above 1 are duplicates.
create table if not exists public.card_slots (
  user_id    uuid        not null default auth.uid() references auth.users (id) on delete cascade,
  id         text        not null,
  binder_id        text        not null default '',
  position         integer     not null default 0,
  scryfall_id      text        not null default '',
  oracle_id        text        not null default '',
  name             text        not null default '',
  set_code         text        not null default '',
  set_name         text        not null default '',
  collector_number text        not null default '',
  release_year     text        not null default '',
  rarity           text        not null default '',
  variant          text        not null default '',  -- Borderless, Showcase, Extended art, ...
  finish           text        not null default 'nonfoil', -- nonfoil | foil | etched
  finishes         jsonb       not null default '[]',      -- finishes this printing comes in
  image_url        text        not null default '',
  type_line        text        not null default '',
  mana_cost        text        not null default '',
  scryfall_uri     text        not null default '',
  tcgplayer_url    text        not null default '',
  owned            boolean     not null default false,
  copies           integer     not null default 1,
  purchase_price   numeric(12,2),                     -- what you paid, each
  market_price     numeric(12,2),                     -- TCGplayer market (via Scryfall), or your own
  market_manual    boolean     not null default false, -- true: you typed the market price; refresh leaves it
  prices           jsonb       not null default '{}', -- { nonfoil, foil, etched } from the last refresh
  prices_at        timestamptz,
  grading          text        not null default 'raw', -- raw | submitted | graded
  grader           text        not null default '',    -- PSA, BGS, CGC, SGC, TAG
  grade            text        not null default '',
  signed           boolean     not null default false,
  deck             text        not null default '',    -- the deck it's in, if any
  on_display       boolean     not null default false,
  notes            text        not null default '',
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  primary key (user_id, id)
);
alter table public.card_slots enable row level security;
create policy "Users manage their own binder cards"
  on public.card_slots for all
  to authenticated
  using ((select auth.uid()) = user_id)
  with check ((select auth.uid()) = user_id);
grant select, insert, update, delete on public.card_slots to authenticated;
create index if not exists card_slots_binder_idx on public.card_slots (user_id, binder_id, position);
