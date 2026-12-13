-- Card Tracking app (js/apps/card-tracking): shipping as part of what a card cost you.
-- shipping_each  this card's share of the postage on the order it came in, per copy.
--                Its cost = purchase_price + shipping_each. Filled in by the sales & trades
--                ledger (postage on a buy or trade is split across the cards that came in,
--                by their price), or typed in by hand.
alter table public.card_slots add column if not exists shipping_each numeric(12,2);
