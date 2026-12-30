// Turns US over-the-counter labels from openFDA into data/fda.json.
// Usage: node tools/import-fda.mjs <file from fetch-fda.mjs>
import fs from 'node:fs';
import { key, unpack } from '../js/match.js';
import { load, parseAll, learn, dedupe, save, clean, plain, typeOf, tierOf, shortName, BRANDS, SKIP } from './shared.mjs';

const mine = load('products.json'), obf = load('obf.json'), base = [...load('inci.json'), ...obf.words.slice(0, obf.sure)];
const counts = { all: 0, usable: 0, readable: 0, typed: 0 };
const ALSO = /homeopath|HPUS|\b\d+[xc]\b|sanitizer|antiseptic|antifungal|wart|first aid|burn (cream|gel|relief)|hemorrhoid|diaper|bruise|pain|itch|hydrocortisone|lidocaine|petroleum jelly|patch|kit\b|trio|duo|\bpack\b|lice|scar gel/i;
const active = (t) => [...t.replace(/drug facts|active ingred\w*|purpose|sunscreen|acne (treatment|medication)|skin protectant|\(in each[^)]*\)/gi, ' ').matchAll(/([A-Za-z][A-Za-z -]{3,40}?)\s*[-:(]*\s*\d+(?:[.,-]\d+)?\s*%/g)].map((m) => m[1].trim());
const raw = [];
for (const r of JSON.parse(fs.readFileSync(process.argv[2]))) {
  counts.all++;
  const body = plain(clean(r.inactive)).replace(/^\W*(other |inactive )?ingred\w*\W*/i, '');
  if (r.when < '2023' || SKIP.test(r.name) || ALSO.test(r.name) || ALSO.test(r.active) || /ingredients?\b.*\bingredients?\b/i.test(body) || (body.match(/,/g) ?? []).length < 6) continue;
  raw.push({ ...r, name: clean(r.name), text: [...active(clean(r.active)), body].join(', ') });
}
counts.usable = raw.length;
const first = await parseAll(raw.map((p) => p.text), base);
const second = await parseAll(raw.map((p) => p.text), [...base, ...learn(first, 5)]);

// The label's name starts with the brand. Known brands first, then words several of a maker's products share, then the maker.
const known = new Map([...BRANDS.map(([n]) => n.replace(/ \(.*/, '')), ...mine.map((p) => p.brand), ...obf.brands].filter((b) => key(b).length >= 4 && !/^(face|daily|mineral|sheer|clear|natural|natura|summer|beauty|skin|skincare|sensitive|protect|sport|ultra|pure|baby|today|broad|spectrum|simple|sunscreen|cream|lotion|organic|perfect|water|extra|derma|purity|retinol|vanilla|royal|luminous|lip balm|innovation)$/i.test(b)).map((b) => [key(b), b]));
const starts = (n) => { const w = n.split(' '); return [4, 3, 2, 1].filter((i) => i <= w.length).map((i) => w.slice(0, i).join(' ')); };
const shares = new Map();
for (const p of raw) for (const s of starts(p.name)) shares.set(p.maker + key(s), (shares.get(p.maker + key(s)) ?? 0) + 1);
const maker = (m) => m.replace(/[,.]?\s*\b(inc|llc|l\.l\.c|corp(oration)?|co|company|ltd|limited|lp|l\.p|usa|us|s\.?a|gmbh|plc|pty|group|holdings|international|products|distribution|brands)\b\.?/gi, '').replace(/[\s,.&]+$/, '').trim();
const plainWord = /^(spf|broad|spectrum|mineral|sheer|daily|face|facial|body|sun|sunscreen|acne|clear|ultra|sport|kids|baby|natural|tinted|invisible|clean|moisturi\w+|salicylic|benzoyl|zinc|the|dr|skin|uv|day|anti|cc|bb|eczema|healing|hydrating|oil|cream|lotion|perfect|age|protect\w*|defen\w+|super|all|pure|dry|sensitive|advanced|total|complete|extra|premium|medicated|lip|eye|luminous|vanilla|mint|made)$/i;
function brandOf(p) {
  if (/^(target )?up ?(&|and) ?up/i.test(p.name) || /^target/i.test(p.maker)) return 'up&up (Target)';
  if (/^(walmart|wal-mart)/i.test(p.maker)) return 'Equate (Walmart)';
  const hit = starts(p.name).find((s) => known.has(key(s))); if (hit) return known.get(key(hit));
  const f = BRANDS.find(([, , re]) => re.test(p.name) || re.test(p.maker)); if (f && !/simple|fresh|origins/i.test(f[0])) return f[0];
  const s = [2, 1].map((i) => p.name.split(' ').slice(0, i).join(' ')).find((x) => !x.split(' ').some((w) => plainWord.test(w) || /\d/.test(w)) && shares.get(p.maker + key(x)) >= 3);
  const b = s ?? maker(p.maker);
  return b === b.toUpperCase() && b.length > 4 ? b.toLowerCase().replace(/(^|[\s.-])([a-z])/g, (_, a, c) => a + c.toUpperCase()) : b;
}
const out = [];
raw.forEach((p, i) => {
  const items = second[i], ok = items.filter((x) => x.known).length;
  if (items.length < 8 || items.length > 90 || ok / items.length < 0.8) return;
  // Some makers list ingredients from A to Z, which hides how much of each there is.
  const names = p.text.split(',').slice(-(items.length - 2)).map((x) => key(x)), rising = names.filter((n, j) => j && n >= names[j - 1]).length / (names.length - 1);
  if (rising > 0.75) { counts.alphabetical = (counts.alphabetical ?? 0) + 1; return; }
  counts.readable++;
  const brand = brandOf(p); if (!brand) return;
  const type = typeOf(p.name, brand) ?? (p.use === 'sunburn' ? 'sunscreen' : p.use === 'acne' ? 'serum' : null); if (!type) return;
  counts.typed++;
  out.push({ code: p.id, brand, tier: tierOf(brand), name: shortName(brand, p.name), type: p.use === 'sunburn' && !['makeup', 'lip'].includes(type) ? 'sunscreen' : type, us: true, when: +p.when, share: ok / items.length, ingredients: items.map((x) => x.name), good: items.map((x) => x.known), clear: items.every((x) => x.known && x.sure) });
});
console.log(counts);
save('fda.json', { source: 'openFDA drug labels, https://open.fda.gov', license: 'Public domain (CC0 1.0), https://open.fda.gov/license/', link: 'https://dailymed.nlm.nih.gov/dailymed/drugInfo.cfm?setid=', prefix: 'fda' }, dedupe(out, [...mine, ...unpack(obf).filter((p) => p.us)]));
