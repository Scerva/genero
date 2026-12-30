// Turns the raw Open Beauty Facts cache into data/obf.json.
// Usage: node tools/import-obf.mjs <cache folder>
import fs from 'node:fs';
import { makeDictionary, parseTyped } from '../js/parse.js';
import { key, compare } from '../js/match.js';

const dir = process.argv[2];
const load = (f) => JSON.parse(fs.readFileSync(new URL(`../data/${f}`, import.meta.url)));
const mine = load('products.json'), base = load('inci.json');
let dict = makeDictionary(base);

// [name shown, budget?, pattern on the brand field]
const BRANDS = [
  ['The Ordinary', 1, /the ordinary/i], ['CeraVe', 1, /cera ?ve/i], ['Cetaphil', 1, /cetaphil/i], ['Neutrogena', 1, /neutrogena/i],
  ['e.l.f.', 1, /^e\.?l\.?f\b/i], ['The INKEY List', 1, /inkey list/i], ['Good Molecules', 1, /good molecules/i], ['Naturium', 1, /naturium/i],
  ['Versed', 1, /^versed/i], ['BYOMA', 1, /byoma/i], ['Equate (Walmart)', 1, /equate/i], ['up&up (Target)', 1, /^up ?(&|and) ?up/i],
  ['Walgreens', 1, /walgreens/i], ['CVS Health', 1, /^cvs/i], ["Trader Joe's", 1, /trader joe/i], ['Kirkland Signature', 1, /kirkland/i],
  ['Aveeno', 1, /aveeno/i], ['Olay', 1, /^olay/i], ['Eucerin', 1, /eucerin/i], ['Simple', 1, /^simple$/i], ['Garnier', 1, /garnier/i],
  ['Nivea', 1, /nivea/i], ['Vanicream', 1, /vanicream/i], ['Pacifica', 1, /^pacifica/i], ['Hada Labo', 1, /hada labo/i], ['COSRX', 1, /cosrx/i],
  ['Beauty of Joseon', 1, /beauty of joseon/i], ['Purito', 1, /purito/i], ['Isntree', 1, /isntree/i], ['TONYMOLY', 1, /tony ?moly/i], ['innisfree', 1, /innisfree/i],
  ['La Roche-Posay', 0, /roche.?posay/i], ['Vichy', 0, /^vichy/i], ['Avène', 0, /av[eè]ne/i], ['Bioderma', 0, /bioderma/i], ['Clinique', 0, /clinique/i],
  ['Estée Lauder', 0, /est[eé]e lauder/i], ['Drunk Elephant', 0, /drunk elephant/i], ['Tatcha', 0, /tatcha/i], ['Glow Recipe', 0, /glow recipe/i],
  ['Biossance', 0, /biossance/i], ["Kiehl's", 0, /kiehl/i], ['Laneige', 0, /laneige/i], ['SkinCeuticals', 0, /skinceuticals/i], ["Paula's Choice", 0, /paula.?s choice/i],
  ['First Aid Beauty', 0, /first aid beauty/i], ['Summer Fridays', 0, /summer fridays/i], ['Sunday Riley', 0, /sunday riley/i], ['Ole Henriksen', 0, /ole ?henriksen/i],
  ['Fresh', 0, /^fresh$/i], ['Origins', 0, /^origins/i], ['Caudalie', 0, /caudalie/i], ['La Mer', 0, /^la mer$/i], ['Lancôme', 0, /lanc[oô]me/i], ['Shiseido', 0, /^shiseido/i], ['Rhode', 0, /^rhode$/i],
];
const SKIP = /fructis|leave.?in|sanitizer|body wash|serum mask|\bmask\b|amber soldier|ultra doux|bb cream|outlast|handcreme|hautklar|^mizellen|d[eé]sincrustant|whitening|^garnier$|styling|^lotion$|herbal essences|pore strip|patch|sheet mask|tissue|shampoo|conditioner|\bhair|cheveux|cabello|deodorant|d[eé]o\b|anti.?perspirant|toothpaste|mouthwash|mascara|foundation|lipstick|\blip|l[eè]vre|concealer|powder|poudre|blush|perfume|shower|douche|duschgel|bath|soap|savon|wipes|lingettes|nail|makeup|make-up|fond de teint|rouge|eyeliner|brow|primer|shav|rasage|baby|b[eé]b[eé]|bronz|tint|intim|tattoo|\bkit\b|\bset\b/i;
const TYPES = [
  ['body', /\bhands?\b|\bfoot|\bfeet|\bbody|mains|pieds|corps|handcr|k[oö]rper/i],
  ['eye', /\beyes?\b|yeux|augen|ojos|contour des/i],
  ['sunscreen', /\bspf|\bfps\b|\blsf\b|\buv\b|sunscreen|sun-?care|solaire|sonnen|\bsun\b/i],
  ['cleanser', /cleans|wash|foam|mousse|gel nettoyant|micell|nettoyant|reinig|d[eé]maqu|limpia|make.?up remov/i],
  ['serum', /s[eé]rum|ampoule|essence|solution|booster|niacinamide \d|acid \d|\d ?% ?\+|concentrate|drops/i],
  ['moisturizer', /cream|cr[eè]me|creme|moistur|lotion|hydrat|balm|baume|gel|milk|lait|milch|crema|pflege/i],
];

const files = fs.readdirSync(dir).filter((f) => f.endsWith('.json')), seen = new Map();
for (const f of files) for (const p of JSON.parse(fs.readFileSync(`${dir}/${f}`)).products) seen.set(p.code, p);

// Names the base list lacks, if at least 4 products spell them the same way.
const tally = new Map();
for (const p of seen.values()) {
  const text = (p.ingredients_text_en || p.ingredients_text || '').replace(/_/g, '');
  for (const i of new Map(parseTyped(text, dict).filter((x) => !x.known).map((x) => [key(x.name), x.name])).values()) {
    if (i.length < 5 || i.length > 60 || /^(lists|parfum|fenox|mel)\b|[^A-Za-z0-9 \/,.()&'-]|\d{3}|\b(may contain|and|with|de|ingredients?|active|inactive|from|et|\d+ ?%)\b/i.test(i)) continue;
    const t = tally.get(key(i)) ?? { n: 0, name: i }; t.n++; tally.set(key(i), t);
  }
}
const names = [...tally.values()].filter((t) => t.n >= 4).map((t) => t.name).sort();
dict = makeDictionary([...base, ...names]);

// Entries written in other languages are mostly products not sold in the US.
const FOREIGN = /[^\x00-\x7f\u2010-\u2122é]|\b(cr[eè]me|gel de|gel creme|creme|crema|lait|nettoyant|visage|peaux?|soin|mit|f[uü]r|haut|gesicht\w*|pflege|dag|nacht|voor|para|pele|facial neutrogena|limpeza|hidratante|protetor|esfoliante|sonnen\w*|anti pickel|handcreme?|handcr[eè]me|salicylique|clarifiante|matifiant|hydratante?|jour|nuit|masque|eau|latte|viso|lozione|agua|agua micelar|limpiador|leche|solaire|soleil|tegen|reinig\w*|feuchtig\w*|sensitiv|crem|protector|locion|loción|krem|kr[eé]m|solar|desmaquillant\w*|micellaire|fluide|pure active gel|tagespflege|nachtpflege|augen\w*)\b/i;

const counts = { all: seen.size, brand: 0, kept: 0 }, out = [];
for (const p of seen.values()) {
  const brand = BRANDS.find(([, , re]) => (p.brands ?? '').split(',').some((b) => re.test(b.trim())));
  if (!brand) continue;
  counts.brand++;
  let name = (p.product_name ?? '').replace(/&amp;/g, '&').replace(/&quot;/g, '"').replace(/&#39;/g, "'").replace(/\s+/g, ' ').trim();
  if (FOREIGN.test(name)) continue;
  if (name.length < 4 || /[^\x00-\u024f\u2010-\u2122]/.test(name) || SKIP.test(`${name} ${(p.categories_tags ?? []).filter((c) => /^en:(hair|shampoos|toothpastes|makeup|deodorants|soaps|shower-gels|lip)/.test(c)).join(' ')}`)) continue;
  const text = p.ingredients_text_en || p.ingredients_text || '';
  if (text.length < 60 || !/(water|aqua|eau)/i.test(text.slice(0, 90))) continue;
  const items = parseTyped(text.replace(/_/g, ''), dict), known = items.filter((i) => i.known).length;
  // Community entries can be half-typed. Keep only lists we can mostly read.
  if (items.length < 8 || items.length > 80 || known / items.length < 0.8) continue;
  const type = TYPES.find(([, re]) => re.test(name))?.[0] ?? TYPES.find(([, re]) => re.test((p.categories_tags ?? []).join(' ')))?.[0];
  if (!type) continue;
  const lead = new RegExp(`^${brand[0].replace(/ \(.*/, '').replace(/[.*+?^${}()|[\]\\]/g, '\\$&')}\\s*[-:,]?\\s*`, 'i');
  name = name.replace(lead, '').trim() || name;
  if (name === name.toUpperCase() || name === name.toLowerCase()) name = name.toLowerCase().replace(/(^|[\s(+-])([a-zà-ý])/g, (_, a, b) => a + b.toUpperCase());
  out.push({ id: `obf-${p.code}`, brand: brand[0], name, type, budget: !!brand[1], us: (p.countries_tags ?? []).includes('en:united-states'), at: p.last_modified_t ?? 0, share: known / items.length, ingredients: items.map((i) => i.name) });
}
// One entry per brand and formula, best-read and US-listed first. Hand-checked products win.
out.sort((a, b) => b.us - a.us || b.share - a.share || b.at - a.at);
const kept = [];
for (const p of out) {
  const rivals = [...mine, ...kept].filter((q) => q.brand === p.brand);
  if (rivals.some((q) => key(q.name) === key(p.name) || (q.type === p.type && compare(p.ingredients, q.ingredients).likeness > 0.93))) continue;
  kept.push(p);
}
counts.kept = kept.length;
kept.sort((a, b) => a.brand.localeCompare(b.brand) || a.name.localeCompare(b.name));
fs.writeFileSync(new URL('../data/obf.json', import.meta.url), JSON.stringify({
  source: 'Open Beauty Facts, https://world.openbeautyfacts.org', license: 'Open Database License 1.0, https://opendatacommons.org/licenses/odbl/1-0/',
  fetched: new Date().toISOString().slice(0, 7), names, products: kept.map(({ at, share, ...p }) => p),
}, null, 0).replace(/\{"id"/g, '\n{"id"') + '\n');
console.log(counts, 'new names', names.length, 'budget', kept.filter((p) => p.budget).length, 'us', kept.filter((p) => p.us).length);
