-- The Manavault (js/apps/card-tracking): Pokémon alongside Magic.
-- game  '' or 'mtg' = Magic: The Gathering (cards from Scryfall); 'pokemon' = Pokémon
--       (cards from TCGdex). A binder holds one game; each card says its own game too,
--       since the graded case holds both. card_slots.scryfall_id is the card's id at its
--       source: Scryfall's for Magic, TCGdex's for Pokémon (e.g. sv03.5-151).
alter table public.card_binders add column if not exists game text not null default '';
alter table public.card_slots add column if not exists game text not null default '';
