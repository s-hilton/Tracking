-- The Manavault (js/apps/card-tracking): cards in any language.
-- lang  '' or 'en' = English; otherwise the language's code: ja, fr, de, it, es, pt, ko,
--       zh-tw, zh-cn, th, id, es-mx, pt-br, ru, nl, pl. For a Pokémon card in another
--       language, scryfall_id has the language in front (e.g. ja:SV2a-025).
alter table public.card_slots add column if not exists lang text not null default '';
