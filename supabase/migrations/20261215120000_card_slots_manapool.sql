-- Card Tracking app (js/apps/card-tracking): Mana Pool prices alongside TCGplayer's.
-- mp_prices    { nonfoil, foil, etched } in dollars: Mana Pool's near-mint price for each
--              finish at the last refresh (empty when none were listed)
-- manapool_url the card's page on Mana Pool
alter table public.card_slots add column if not exists mp_prices    jsonb not null default '{}';
alter table public.card_slots add column if not exists manapool_url text  not null default '';
