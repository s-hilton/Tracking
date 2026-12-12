-- Card Tracking app (js/apps/card-tracking): Pokémon and Magic cards.
-- Every row is private to the signed-in user.

-- Places on the shelves: deck boxes (by format), binders and bulk boxes.
create table if not exists public.card_places (
  user_id    uuid        not null default auth.uid() references auth.users (id) on delete cascade,
  id         text        not null,
  kind       text        not null default 'binder',   -- deck | binder | bulk
  name       text        not null default '',
  game       text        not null default '',         -- mtg | pokemon | '' (both)
  format     text        not null default '',         -- decks: commander, modern, pokemon_standard, ...
  color      text        not null default '',
  notes      text        not null default '',
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  primary key (user_id, id)
);
alter table public.card_places enable row level security;
create policy "Users manage their own card places"
  on public.card_places for all
  to authenticated
  using ((select auth.uid()) = user_id)
  with check ((select auth.uid()) = user_id);
grant select, insert, update, delete on public.card_places to authenticated;

-- Cards: one row per exact printing + finish + condition/grade, with a quantity.
-- status 'owned' is the collection, 'want' is the wantlist.
create table if not exists public.card_items (
  user_id    uuid        not null default auth.uid() references auth.users (id) on delete cascade,
  id         text        not null,
  status           text        not null default 'owned',
  game             text        not null default 'mtg',
  name             text        not null default '',
  set_code         text        not null default '',
  set_name         text        not null default '',
  release_year     text        not null default '',
  collector_number text        not null default '',
  rarity           text        not null default '',
  finish           text        not null default '',  -- nonfoil, foil, etched, holofoil, reverseHolofoil, ...
  variant          text        not null default '',  -- parallel / variant, e.g. Borderless, Showcase, Alt art
  language         text        not null default 'en',
  serial           text        not null default '',  -- e.g. 23/99
  condition        text        not null default 'NM',
  grader           text        not null default '',  -- PSA, BGS, SGC, TAG, CGC ('' = raw)
  grade            text        not null default '',
  cert             text        not null default '',
  quantity         integer     not null default 1,
  placements       jsonb       not null default '[]', -- [{ placeId, qty }]; the rest are unsorted
  paid             numeric(12,2),                     -- per copy
  acquired_on      date,
  target_price     numeric(12,2),                     -- wantlist: buy at or under
  value_override   numeric(12,2),                     -- your own value per copy, beats market prices
  prices           jsonb       not null default '{}', -- { tcgplayer, manapool, ebay } snapshots
  prices_at        timestamptz,
  scryfall_id      text        not null default '',
  ptcg_id          text        not null default '',
  tcgplayer_id     text        not null default '',
  image_url        text        not null default '',
  photo            text        not null default '',  -- storage path in card-photos, or a small data: URL
  tags             text        not null default '',
  notes            text        not null default '',
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  primary key (user_id, id)
);
alter table public.card_items enable row level security;
create policy "Users manage their own card items"
  on public.card_items for all
  to authenticated
  using ((select auth.uid()) = user_id)
  with check ((select auth.uid()) = user_id);
grant select, insert, update, delete on public.card_items to authenticated;
create index if not exists card_items_status_idx on public.card_items (user_id, status);

-- Ledger: buys, sells and trades, with what changed hands and the profit/loss.
create table if not exists public.card_deals (
  user_id    uuid        not null default auth.uid() references auth.users (id) on delete cascade,
  id         text        not null,
  kind         text          not null default 'buy',  -- buy | sell | trade
  happened_on  date,
  counterparty text          not null default '',
  platform     text          not null default '',
  cash_in      numeric(12,2) not null default 0,
  cash_out     numeric(12,2) not null default 0,
  fees         numeric(12,2) not null default 0,
  giving       jsonb         not null default '[]', -- [{ itemId, label, qty, cost, value }]
  getting      jsonb         not null default '[]', -- [{ itemId, label, qty, value }]
  pnl          numeric(12,2) not null default 0,
  notes        text          not null default '',
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  primary key (user_id, id)
);
alter table public.card_deals enable row level security;
create policy "Users manage their own card deals"
  on public.card_deals for all
  to authenticated
  using ((select auth.uid()) = user_id)
  with check ((select auth.uid()) = user_id);
grant select, insert, update, delete on public.card_deals to authenticated;

-- Photos of your own cards (slabs, serials, condition). Private: each user's
-- files live under a folder named after their user id.
insert into storage.buckets (id, name, public)
values ('card-photos', 'card-photos', false)
on conflict (id) do nothing;

create policy "Users manage their own card photos"
  on storage.objects for all
  to authenticated
  using (bucket_id = 'card-photos' and (storage.foldername(name))[1] = (select auth.uid())::text)
  with check (bucket_id = 'card-photos' and (storage.foldername(name))[1] = (select auth.uid())::text);
