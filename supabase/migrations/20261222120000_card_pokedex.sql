-- The Manavault (js/apps/card-tracking): Pokédex binders.
-- card_binders.dex_start  0 = an ordinary binder; otherwise the binder is a Pokédex binder whose
--                         pockets hold one Pokémon each, in Pokédex order, starting at this number.
--                         A Pokédex too big for one binder continues in another that starts
--                         where this one ends.
-- card_slots.dex          the Pokédex number of the Pokémon a card stands for (0 = none), so a
--                         card keeps its place in the Pokédex wherever it's moved.
alter table public.card_binders add column if not exists dex_start integer not null default 0;
alter table public.card_slots add column if not exists dex integer not null default 0;
