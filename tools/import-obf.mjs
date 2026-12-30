// Turns the full Open Beauty Facts export into data/obf.json.
// Usage: node tools/import-obf.mjs <en.openbeautyfacts.org.products.csv.gz>
import fs from 'node:fs';
import zlib from 'node:zlib';
import { key } from '../js/match.js';
import { load, parseAll, learn, dedupe, save, clean, plain, typeOf, tierOf, shortName, BRANDS, COMPANY, SKIP } from './shared.mjs';

const mine = load('products.json'), base = load('inci.json');

// Export: tab separated, no quoting.
const lines = zlib.gunzipSync(fs.readFileSync(process.argv[2])).toString().split('\n');
const head = lines[0].split('\t'), at = Object.fromEntries(head.map((h, i) => [h, i]));
const counts = { all: lines.length - 1, listed: 0, readable: 0, branded: 0, typed: 0 }, raw = [];
for (const line of lines.slice(1)) {
  const c = line.split('\t'), text = plain(clean(c[at.ingredients_text])), name = clean(c[at.product_name]);
  if (name.length < 3 || (text.match(/[,•·;]/g) ?? []).length < 7) continue;
  raw.push({ code: c[at.code], name, text, quantity: c[at.quantity] ?? '', brands: clean(c[at.brands_en]).split(',').map((b) => b.trim()).filter(Boolean), cats: c[at.categories_tags] ?? '', us: (c[at.countries_tags] ?? '').includes('en:united-states'), when: +c[at.last_modified_t] || 0 });
}
counts.listed = raw.length;

const first = await parseAll(raw.map((p) => p.text), base);
const second = await parseAll(raw.map((p) => p.text), [...base, ...learn(first, 5)]);
raw.forEach((p, i) => { p.items = second[i]; });

// Brand spellings used by several entries, for finding the brand inside a name.
const slug = (b) => key(b), spelt = new Map();
for (const p of raw) for (const b of p.brands) if (!COMPANY.test(b)) { const s = spelt.get(slug(b)) ?? new Map(); s.set(b, (s.get(b) ?? 0) + 1); spelt.set(slug(b), s); }
const pretty = (b) => { const s = [...(spelt.get(slug(b)) ?? [[b, 1]])].sort((x, y) => /[A-Z]/.test(y[0]) - /[A-Z]/.test(x[0]) || /-/.test(x[0]) - /-/.test(y[0]) || y[1] - x[1])[0][0]; return /[A-Z]/.test(s) ? s : s.replace(/-/g, ' ').replace(/(^|\s)(\p{L})/gu, (_, a, c) => a + c.toUpperCase()); };
const common = [...spelt].filter(([k, s]) => k.length >= 4 && [...s.values()].reduce((a, b) => a + b, 0) >= 5).map(([k]) => k).sort((a, b) => b.length - a.length);
// L'Oréal owns several of these and is often entered as the only brand.
const INSIDE = [['Garnier', /garnier|fructis|skin.?active|ultra.doux|ambre.solaire|ultimate blends/i], ['Maybelline', /maybelline/i], ['CeraVe', /cerave/i], ['Mixa', /\bmixa\b/i], ['La Roche-Posay', /roche.?posay/i], ['Vichy', /\bvichy\b/i]];
function brandOf(p) {
  if (p.brands.some((b) => /or[eé]al/i.test(b))) { const f = INSIDE.find(([, re]) => re.test(p.name) || p.brands.some((b) => re.test(b))); if (f) return { brand: f[0], tier: +!/Roche|Vichy/.test(f[0]) }; }
  for (const b of p.brands) { const f = BRANDS.find(([, , re]) => re.test(b)); if (f) return { brand: f[0], tier: f[1] }; }
  let b = p.brands.find((x) => !COMPANY.test(x) && /\p{L}{2}/u.test(x));
  if (!b) {
    const f = BRANDS.find(([, , re]) => re.test(p.name)); if (f) return { brand: f[0], tier: f[1] };
    const words = p.name.split(' ').map((w) => key(w)), start = common.find((k) => [1, 2, 3].some((n) => words.slice(0, n).join('') === k));
    if (!start) return null;
    b = [...spelt.get(start).keys()][0];
  }
  const name = pretty(b); if (!/[A-Za-z]{2}/.test(name)) return null;
  return { brand: name, tier: tierOf(name) };
}

const out = [];
for (const p of raw) {
  if (SKIP.test(p.name) || !/[A-Za-z]{3}/.test(p.name) || /en:(perfumes|nail|hair-dyes|eau-de|laundry|dish|diapers|tampons)|non-(open-)?(beauty|products)/.test(p.cats)) continue;
  const items = p.items, known = items.filter((i) => i.known).length;
  // Community entries can be half-typed. Keep only lists we can mostly read.
  if (items.length < 8 || items.length > 90 || known / items.length < 0.8) continue;
  counts.readable++;
  const brand = brandOf(p); if (!brand) continue;
  counts.branded++;
  const type = typeOf(p.name, brand.brand, p.cats.replace(/[-:]/g, ' '));
  if (!type) continue;
  counts.typed++;
  out.push({ code: p.code, ...brand, name: shortName(brand.brand, p.name), type, us: p.us, when: p.when, share: known / items.length, ingredients: items.map((i) => i.name), good: items.map((i) => i.known), clear: items.every((i) => i.known && i.sure) });
}
console.log(counts);
save('obf.json', { source: 'Open Beauty Facts, https://world.openbeautyfacts.org', license: 'Open Database License 1.0, https://opendatacommons.org/licenses/odbl/1-0/', link: 'https://world.openbeautyfacts.org/product/', prefix: 'obf' }, dedupe(out, mine));
