-- Card Tracking app (js/apps/card-tracking): the ledger of sales, trades, and buys.
-- Every row is private to the signed-in user.
--
-- One row per deal. The cards that went out and came in are kept as a snapshot
-- (name, printing, finish, quantity, prices at the time) so the ledger still reads
-- right after the binders change:
--   cards_out  [{ slotId, binderId, place, scryfallId, name, setCode, collectorNumber, finish,
--                 imageUrl, qty, basis (what you paid, each), value (market, each), price (sold for, each) }]
--   cards_in   [{ scryfallId, name, setCode, collectorNumber, finish, imageUrl, ..., qty,
--                 value (trade value or price paid, each), dest ('want:<slot id>' | 'binder:<id>' | ''), slotId }]
create table if not exists public.card_deals (
  user_id    uuid        not null default auth.uid() references auth.users (id) on delete cascade,
  id         text        not null,
  kind       text        not null default 'sale',  -- sale | trade | buy
  deal_date  text        not null default '',      -- yyyy-mm-dd
  who        text        not null default '',      -- buyer, seller, or trade partner
  venue      text        not null default '',      -- TCGplayer, eBay, a store, in person ...
  status     text        not null default 'done',  -- done | waiting (payment or cards still to come)
  cash_in    numeric(12,2),                        -- money you got
  cash_out   numeric(12,2),                        -- money you paid
  fees       numeric(12,2),                        -- selling or payment fees
  shipping   numeric(12,2),                        -- postage you paid
  cards_out  jsonb       not null default '[]',
  cards_in   jsonb       not null default '[]',
  when_gone  text        not null default 'empty', -- the last copy of a card leaves: 'empty' its pocket or keep it as a 'want'
  applied    boolean     not null default false,   -- the binders have been updated for this deal
  notes      text        not null default '',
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
