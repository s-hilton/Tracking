// Collection search with Scryfall/Moxfield-style keywords, e.g.
//   bolt                     name, set, type, tags or notes contain "bolt"
//   "lightning bolt"         exact phrase
//   s:mh3  set:mh3           set code (or set name: s:"modern horizons")
//   r:m  rarity:rare         rarity (c, u, r, m / common … mythic; Pokémon rarities by word)
//   t:creature  t:legendary  type line
//   c:ur  c=u  c:c           colours: includes all of / exactly / colourless (Pokémon: c:fire)
//   mv>=4  cmc=2             mana value
//   usd>5  price<1           value per copy  ·  total>20 (qty × value)
//   qty>1  trade>0           copies / tradelist copies
//   is:foil is:etched is:holo is:graded is:raw is:proxy is:alter is:serial is:unpriced is:trade
//   cond:nm  lang:ja  grade:10  grader:psa  tag:pc  in:"trade binder"  game:pokemon  year:1999  paid>10
//   -t:land                  anything can be negated with "-"
import { isShiny } from './config.js';
import { valueOf, whereIs, isGraded } from './data.js';

const RARITY = { c: 'common', u: 'uncommon', r: 'rare', m: 'mythic', s: 'special', b: 'bonus' };

function tokens(text) {
  const out = [];
  const re = /(-?)(?:(\w+)(:|=|!=|>=|<=|>|<))?(?:"([^"]*)"|(\S+))/g;
  let m;
  while ((m = re.exec(text))) out.push({ neg: m[1] === '-', key: m[2]?.toLowerCase() ?? '', op: m[3] ?? '', value: (m[4] ?? m[5] ?? '').toLowerCase() });
  return out;
}

const cmp = (a, op, b) => {
  if (a == null || Number.isNaN(a)) return false;
  switch (op) {
    case '>': return a > b; case '<': return a < b; case '>=': return a >= b; case '<=': return a <= b;
    case '!=': return a !== b; default: return a === b;
  }
};

const text = (i) => [i.name, i.setName, i.setCode, i.collectorNumber, i.typeLine, i.variant, i.rarity, i.serial, i.tags, i.notes].join(' ').toLowerCase();

function test(i, { key, op, value }) {
  const v = value;
  switch (key) {
    case '': return text(i).includes(v);
    case 's': case 'set': case 'e': case 'edition': return i.setCode.toLowerCase() === v || i.setName.toLowerCase().includes(v);
    case 'r': case 'rarity': return (i.rarity || '').toLowerCase().startsWith(RARITY[v] ?? v);
    case 't': case 'type': return (i.typeLine || '').toLowerCase().includes(v);
    case 'c': case 'color': case 'colour': case 'ci': {
      const have = (i.colors || '').toLowerCase();
      if (i.game === 'pokemon') return have.includes(v);
      if (v === 'c' || v === 'colorless') return !have;
      if (v === 'm' || v === 'multicolor') return have.length > 1;
      const want = [...v].filter((x) => 'wubrg'.includes(x));
      return op === '=' ? want.length === have.length && want.every((x) => have.includes(x)) : want.every((x) => have.includes(x));
    }
    case 'mv': case 'cmc': return cmp(i.cmc, op || '=', Number(v));
    case 'usd': case 'price': case 'value': return cmp(valueOf(i).value, op || '=', Number(v));
    case 'total': return cmp((valueOf(i).value ?? 0) * i.quantity, op || '=', Number(v));
    case 'paid': case 'cost': return cmp(i.paid, op || '=', Number(v));
    case 'qty': case 'count': return cmp(i.quantity, op || '=', Number(v));
    case 'trade': return cmp(i.tradeQty ?? 0, op || '=', Number(v));
    case 'year': return cmp(Number(i.releaseYear), op || '=', Number(v));
    case 'cond': case 'condition': return i.condition.toLowerCase() === v;
    case 'lang': case 'language': return i.language === v;
    case 'grade': return cmp(Number(i.grade), op || '=', Number(v)) || i.grade.toLowerCase() === v;
    case 'grader': return i.grader.toLowerCase() === v;
    case 'tag': case 'tags': return (i.tags || '').toLowerCase().split(/\s*,\s*/).some((t) => t.includes(v));
    case 'in': return whereIs(i).list.some((p) => p.place.name.toLowerCase().includes(v)) || (v === 'unsorted' && whereIs(i).unsorted > 0);
    case 'game': return i.game.startsWith(v === 'magic' ? 'mtg' : v === 'pkmn' ? 'pokemon' : v);
    case 'is': case 'not': {
      const yes = (() => {
        switch (v) {
          case 'foil': return isShiny(i.finish);
          case 'nonfoil': return !isShiny(i.finish);
          case 'etched': return i.finish === 'etched';
          case 'holo': return i.finish === 'holofoil';
          case 'reverse': return i.finish === 'reverseHolofoil';
          case 'graded': case 'slab': return isGraded(i);
          case 'raw': return !isGraded(i);
          case 'proxy': return Boolean(i.proxy);
          case 'alter': return Boolean(i.alter);
          case 'serial': return Boolean(i.serial);
          case 'unpriced': return valueOf(i).value == null;
          case 'trade': return (i.tradeQty ?? 0) > 0;
          case 'photo': return Boolean(i.photo);
          default: return false;
        }
      })();
      return key === 'not' ? !yes : yes;
    }
    default: return text(i).includes(`${key}${op}${v}`);
  }
}

// A function that says whether a card matches the search text.
export function matcher(query) {
  const list = tokens(query.trim());
  if (!list.length) return () => true;
  return (i) => list.every((t) => test(i, t) !== t.neg);
}
