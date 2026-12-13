// Mana Pool prices: the public price list (no key, no account), the same one Mana Pool's
// own example code reads: https://manapool.com/api/v1/prices/singles
//
// It's one list of every single in stock on Mana Pool, keyed by Scryfall ID, with prices
// in cents. We take the near-mint price for each finish (falling back to the lowest
// listing when there's no near-mint one) and keep only the cards in your binders.
// A card that isn't in the list has no Mana Pool listing right now.
const URL = 'https://manapool.com/api/v1/prices/singles';

const dollars = (cents) => (cents == null || cents === '' || Number.isNaN(Number(cents)) ? null : Math.round(Number(cents)) / 100);
const first = (item, keys) => { for (const k of keys) { const v = dollars(item[k]); if (v != null) return v; } return null; };

// One entry of the list → { nonfoil, foil, etched } in dollars.
export function pricesFromEntry(item) {
  return {
    nonfoil: first(item, ['price_cents_nm', 'price_cents']),
    foil: first(item, ['price_cents_nm_foil', 'price_cents_foil']),
    etched: first(item, ['price_cents_nm_etched', 'price_cents_etched']),
  };
}

// Mana Pool prices for these Scryfall IDs: Map(scryfallId → { prices, url }).
export async function manaPoolPrices(ids) {
  let res;
  try {
    res = await fetch(URL, { headers: { Accept: 'application/json' } });
  } catch {
    // The browser blocks the request outright when Mana Pool doesn't allow web pages to read it.
    throw new Error('Mana Pool didn\'t answer (offline, or it doesn\'t let web pages read its prices)');
  }
  if (!res.ok) throw new Error(`Mana Pool said ${res.status}`);
  const body = await res.json();
  const list = Array.isArray(body) ? body : body?.data ?? [];
  const found = new Map();
  for (const item of list) {
    const id = item.scryfall_id ?? item.scryfallId;
    if (!id || !ids.has(id)) continue;
    found.set(id, { prices: pricesFromEntry(item), url: item.url ?? '' });
  }
  return found;
}
