-- Card Tracking app (js/apps/card-tracking): the graded case, and each copy's condition.
-- card_binders.kind     '' for a binder on the shelves; 'case' for the graded case, which
--                       holds graded cards that aren't in a binder (one per person, id
--                       'graded-case'). The Graded cards view shows these and every graded
--                       card in a binder.
-- card_slots.condition  NM, LP, MP, HP, or DMG ('' = not set). Each copy of a card can be a
--                       record of its own (stacked in the same pocket), with its own
--                       condition, price, finish, grading, and signature.
alter table public.card_binders add column if not exists kind text not null default '';
alter table public.card_slots add column if not exists condition text not null default '';
