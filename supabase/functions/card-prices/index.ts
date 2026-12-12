// card-prices: prices the browser can't fetch on its own, for the Card Tracking app.
//
//   POST { action: 'manapool', ids: [scryfallId, ...] }
//     → { prices: { [scryfallId]: { nonfoil, foil, etched } } }   (US dollars, Near Mint)
//     Mana Pool publishes one big price list of every Magic single; it's downloaded
//     here (cached for 6 hours) and only the cards asked for are sent back.
//
//   POST { action: 'ebay', query: 'Charizard Base Set 4 PSA 9' }
//     → { median, low, high, count, items: [{ title, price, url }] }
//     Active fixed-price eBay listings in Collectible Card Games (asking prices; eBay's
//     sold-price data isn't open to most developers). Needs the secrets EBAY_CLIENT_ID
//     and EBAY_CLIENT_SECRET (an eBay developer "production" keyset).
//
// Optional secret: MANAPOOL_EMAIL + MANAPOOL_TOKEN if Mana Pool ever requires sign-in for prices.
// Set secrets in Supabase → Edge Functions → Secrets (or `supabase secrets set NAME=value`).
// Only signed-in dashboard users can call it (Supabase checks the JWT).

const CORS = {
  'Access-Control-Allow-Origin': '*',
  'Access-Control-Allow-Headers': 'authorization, x-client-info, apikey, content-type',
  'Access-Control-Allow-Methods': 'POST, OPTIONS',
};
const json = (body: unknown, status = 200) => new Response(JSON.stringify(body), { status, headers: { ...CORS, 'Content-Type': 'application/json' } });

// ---- Mana Pool -------------------------------------------------------------------------
type MpPrice = { nonfoil: number | null; foil: number | null; etched: number | null };
let mpCache: { at: number; byId: Map<string, MpPrice> } | null = null;
const dollars = (cents: unknown) => (typeof cents === 'number' && cents > 0 ? Math.round(cents) / 100 : null);

async function manapoolPrices(): Promise<Map<string, MpPrice>> {
  if (mpCache && Date.now() - mpCache.at < 6 * 3600_000) return mpCache.byId;
  const headers: Record<string, string> = { Accept: 'application/json' };
  const email = Deno.env.get('MANAPOOL_EMAIL');
  const token = Deno.env.get('MANAPOOL_TOKEN');
  if (email && token) { headers['X-ManaPool-Email'] = email; headers['X-ManaPool-Access-Token'] = token; }
  const res = await fetch('https://manapool.com/api/v1/prices/singles', { headers });
  if (!res.ok) throw new Error(`Mana Pool said ${res.status}`);
  const body = await res.json();
  const byId = new Map<string, MpPrice>();
  for (const row of body.data ?? []) {
    if (!row.scryfall_id) continue;
    byId.set(row.scryfall_id, {
      nonfoil: dollars(row.price_cents_nm ?? row.price_cents),
      foil: dollars(row.price_cents_nm_foil ?? row.price_cents_foil),
      etched: dollars(row.price_cents_nm_etched ?? row.price_cents_etched),
    });
  }
  mpCache = { at: Date.now(), byId };
  return byId;
}

// ---- eBay ------------------------------------------------------------------------------
let ebayToken: { value: string; until: number } | null = null;

async function ebayAuth(): Promise<string> {
  if (ebayToken && ebayToken.until > Date.now()) return ebayToken.value;
  const id = Deno.env.get('EBAY_CLIENT_ID');
  const secret = Deno.env.get('EBAY_CLIENT_SECRET');
  if (!id || !secret) throw new Error('eBay isn\'t set up yet: add EBAY_CLIENT_ID and EBAY_CLIENT_SECRET to the Edge Function secrets.');
  const res = await fetch('https://api.ebay.com/identity/v1/oauth2/token', {
    method: 'POST',
    headers: { 'Content-Type': 'application/x-www-form-urlencoded', Authorization: `Basic ${btoa(`${id}:${secret}`)}` },
    body: 'grant_type=client_credentials&scope=https%3A%2F%2Fapi.ebay.com%2Foauth%2Fapi_scope',
  });
  if (!res.ok) throw new Error(`eBay sign-in failed (${res.status})`);
  const body = await res.json();
  ebayToken = { value: body.access_token, until: Date.now() + (body.expires_in - 120) * 1000 };
  return ebayToken.value;
}

async function ebaySearch(query: string) {
  const token = await ebayAuth();
  const params = new URLSearchParams({
    q: query,
    category_ids: '2536', // Collectible Card Games
    filter: 'buyingOptions:{FIXED_PRICE},priceCurrency:USD',
    limit: '50',
  });
  const res = await fetch(`https://api.ebay.com/buy/browse/v1/item_summary/search?${params}`, {
    headers: { Authorization: `Bearer ${token}`, 'X-EBAY-C-MARKETPLACE-ID': 'EBAY_US' },
  });
  if (!res.ok) throw new Error(`eBay search failed (${res.status})`);
  const body = await res.json();
  const items = (body.itemSummaries ?? [])
    .map((i: any) => ({ title: i.title as string, price: Number(i.price?.value), url: i.itemWebUrl as string }))
    .filter((i: any) => Number.isFinite(i.price) && i.price > 0);
  // Drop obvious lots/proxies, then use the middle of what's left.
  const clean = items.filter((i: any) => !/\b(lot|proxy|custom|digital|reprint|empty slab)\b/i.test(i.title));
  const prices = clean.map((i: any) => i.price).sort((a: number, b: number) => a - b);
  const median = prices.length ? (prices.length % 2 ? prices[(prices.length - 1) / 2] : (prices[prices.length / 2 - 1] + prices[prices.length / 2]) / 2) : null;
  return {
    median: median == null ? null : Math.round(median * 100) / 100,
    low: prices[0] ?? null,
    high: prices[prices.length - 1] ?? null,
    count: prices.length,
    items: clean.sort((a: any, b: any) => Math.abs(a.price - (median ?? 0)) - Math.abs(b.price - (median ?? 0))).slice(0, 5),
  };
}

// ---- Handler ------------------------------------------------------------------------------
Deno.serve(async (req) => {
  if (req.method === 'OPTIONS') return new Response('ok', { headers: CORS });
  try {
    const body = await req.json();
    if (body.action === 'manapool') {
      const ids: string[] = Array.isArray(body.ids) ? body.ids.slice(0, 20000) : [];
      const all = await manapoolPrices();
      const prices: Record<string, MpPrice> = {};
      for (const id of ids) { const p = all.get(id); if (p) prices[id] = p; }
      return json({ prices });
    }
    if (body.action === 'ebay') {
      const query = String(body.query ?? '').slice(0, 200).trim();
      if (!query) return json({ error: 'Nothing to search for' }, 400);
      return json(await ebaySearch(query));
    }
    return json({ error: 'Unknown action' }, 400);
  } catch (err) {
    return json({ error: (err as Error).message ?? 'Something went wrong' });
  }
});
