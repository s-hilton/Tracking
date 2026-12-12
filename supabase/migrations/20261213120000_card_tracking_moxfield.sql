-- Card Tracking: the extra card fields Moxfield keeps, plus card facts used for
-- searching and grouping (type, colours, mana value).
alter table public.card_items
  add column if not exists trade_qty  integer not null default 0,   -- Moxfield "Tradelist Count"
  add column if not exists is_alter   boolean not null default false,
  add column if not exists is_proxy   boolean not null default false,
  add column if not exists type_line  text    not null default '',  -- "Legendary Creature — Monkey Pirate", "Pokémon — Stage 2"
  add column if not exists colors     text    not null default '',  -- Magic: WUBRG letters; Pokémon: energy types
  add column if not exists mana_cost  text    not null default '',
  add column if not exists cmc        numeric;
