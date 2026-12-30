// Formula comparison. Pure functions: no DOM, so tests can run them in Node.

export const key = (s) => s.toLowerCase().normalize('NFKD').replace(/[\u0300-\u036f]/g, '')
  .replace(/\([^)]*\)/g, ' ').replace(/[^a-z0-9]+/g, '');

// Different label names for the same ingredient.
const SAME = Object.fromEntries(Object.entries({
  Water: ['Aqua', 'Eau', 'Aqua/Water/Eau', 'Water/Aqua/Eau', 'Water/Aqua', 'Aqua/Water', 'Purified Water'],
  'Acmella Oleracea Extract': ['Spilanthes Acmella Flower Extract', 'Spilanthes Acmella Extract'],
  Parfum: ['Fragrance', 'Parfum/Fragrance', 'Fragrance/Parfum'],
  'Butyrospermum Parkii Butter': ['Shea Butter'],
  'Simmondsia Chinensis Seed Oil': ['Jojoba Oil', 'Jojoba Seed Oil'],
  'Ascorbic Acid': ['Vitamin C'],
  'Aloe Barbadensis Leaf Juice': ['Aloe Vera Leaf Juice'],
  Beeswax: ['Cera Alba'],
  // Sunscreen filters have a US name and an ingredient-list name.
  'Butyl Methoxydibenzoylmethane': ['Avobenzone'],
  'Ethylhexyl Salicylate': ['Octisalate'],
  'Ethylhexyl Methoxycinnamate': ['Octinoxate', 'Octyl Methoxycinnamate'],
  'Benzophenone-3': ['Oxybenzone'],
  'Phenylbenzimidazole Sulfonic Acid': ['Ensulizole'],
}).flatMap(([to, from]) => from.map((f) => [key(f), key(to)])));
// Thousands of lists repeat the same names, so each name is worked out once.
const once = (fn) => { const seen = new Map(); return (s) => { let v = seen.get(s); if (v === undefined) { v = fn(s); seen.set(s, v); } return v; }; };
export const canon = once((s) => { const k = key(s); return SAME[k] ?? k; });

// Closely related ingredients earn partial credit.
const FAMILIES = [
  [/hyaluron/, 'hyaluronic acid', 0.8],
  [/^tocopher/, 'vitamin E', 0.8],
  [/^ceramide/, 'ceramides', 0.8],
  [/^(jojobaesters|hydrolyzedjojobaesters|simmondsia)/, 'jojoba', 0.7],
  [/^butyrospermum/, 'shea', 0.8],
  [/retin(ol|al|yl)|retinoate/, 'retinoids', 0.6],
  [/peptide/, 'peptides', 0.35],
  [/ascorb/, 'vitamin C', 0.6],
];
const family = once((k) => FAMILIES.find(([re]) => re.test(k)) ?? null);

const ACTIVE = /peptide|niacinamide|nicotinamide|retin(ol|al|yl)|retinoate|bakuchiol|ascorb|caffeine|ceramide|squalane|hyaluron|panthenol|salicylic|glycolicacid|lacticacid|mandelic|azelaic|tranexamic|kojic|arbutin|sodiumdna|\bdna|ferment|astaxanthin|ubiquinone|resveratrol|ferulic|centella|asiatic|madecass|allantoin|adenosine|dunaliella|phytonadione|collagen|zincoxide|titaniumdioxide|homosalate|octocrylene|butylmethoxydibenzoylmethane|ethylhexylsalicylate|ethylhexylmethoxycinnamate|benzophenone3|benzoylperoxide|sulfur|urea$|folicacid|glucosamine|epigallocatechin|bisabolol|colloidaloat|avenasativa/;
const UTILITY = /^(phenoxyethanol|ethylhexylglycerin|chlorphenesin|caprylylglycol|hydroxyacetophenone|caprylhydroxamicacid|citricacid|sodiumcitrate|sodiumhydroxide|potassiumhydroxide|triethanolamine|tromethamine|sodiumchloride|sodiumbenzoate|potassiumsorbate|benzylalcohol|dehydroaceticacid|sodiumdehydroacetate|phenethylalcohol|phenylpropanol|hexyleneglycol|chlorhexidinedigluconate|sodiumgluconate|maltodextrin|parfum|silica|boronnitride|mannitol|glycol|12hexanediol|sodiumphytate|phyticacid)$|edta|disuccinate|paraben|carbomer|gum$|polymer|polysorbate|polyacryl|laureth|ceteareth|steareth|isoceteth|peg\d|cellulose|ironoxides|^ci\d/;

export const kind = once((name) => {
  const k = canon(name);
  if (k === 'water') return 'water';
  // Actives first, except polymers that merely contain an active's name.
  if (ACTIVE.test(k) && !/polymer/.test(k)) return 'active';
  return UTILITY.test(k) ? 'utility' : 'base';
});
const VALUE = { water: 0.15, utility: 0.35, base: 1, active: 1.8 };

// Labels run from most to least, so early ingredients count more. Actives work
// at low doses, so their weight does not fall as far.
const weighed = new WeakMap();
const weigh = (list) => {
  if (weighed.has(list)) return weighed.get(list);
  const seen = new Set();
  const rows = list.flatMap((name, i) => {
    const k = canon(name);
    if (!k || seen.has(k)) return [];
    seen.add(k);
    const type = kind(name);
    const place = Math.max(type === 'active' ? 0.75 : 0.45, 1 - i * 0.055);
    return [{ name, k, kind: type, w: VALUE[type] * place }];
  });
  rows.at = new Map(rows.map((r) => [r.k, r]));
  weighed.set(list, rows);
  return rows;
};

const link = (a, others) => {
  const exact = others.at.get(a.k);
  if (exact) return { credit: 1, to: exact };
  const f = family(a.k);
  const near = f && others.find((b) => family(b.k) === f);
  return near ? { credit: f[2], to: near } : { credit: 0, to: null };
};

const cover = (from, to) => {
  let got = 0, total = 0;
  const rows = from.map((a) => {
    const l = link(a, to);
    got += a.w * l.credit; total += a.w;
    return { ...a, credit: l.credit, via: l.to?.name ?? null };
  });
  return { share: total ? got / total : 0, rows };
};

export function compare(source, candidate) {
  const a = weigh(source), b = weigh(candidate);
  const mine = cover(a, b), theirs = cover(b, a);
  return {
    score: 0.65 * mine.share + 0.35 * theirs.share,
    likeness: Math.min(mine.share, theirs.share),
    shared: mine.rows.filter((r) => r.credit === 1),
    similar: mine.rows.filter((r) => r.credit > 0 && r.credit < 1),
    missing: mine.rows.filter((r) => r.credit === 0),
    extra: theirs.rows.filter((r) => r.credit === 0),
    sourceRows: mine.rows,
    candidateRows: theirs.rows,
  };
}

// Company names and web addresses printed on labels.
const BRANDS = [
  ['Biossance', /biossance/i], ['Glow Recipe', /g?low\s?recipe|aramara/i],
  ['The Ordinary', /the ordinary|\bdeciem/i], ['Drunk Elephant', /drunk\s?elephant/i],
  ['CeraVe', /cerave/i], ['Neutrogena', /neutrogena/i], ['Olay', /\bolay\b/i],
  ['La Roche-Posay', /roche.?posay/i], ['Cetaphil', /cetaphil/i], ['Tatcha', /tatcha/i],
  ['SkinCeuticals', /skinceuticals/i], ["Kiehl's", /kiehl/i], ['Clinique', /clinique/i],
  ['Estée Lauder', /est[eé]e lauder/i], ['Laneige', /laneige/i], ['Sunday Riley', /sunday\s?riley/i],
  ["Paula's Choice", /paula.?s\s?choice/i], ['Summer Fridays', /summer\s?fridays/i],
  ['First Aid Beauty', /first\s?aid\s?beauty/i], ['Herbivore', /herbivore/i], ['Kate Somerville', /kate\s?somerville/i],
  ['Naturium', /naturium/i], ['Good Molecules', /good\s?molecules/i], ['The INKEY List', /inkey\s?list/i],
  ['e.l.f.', /elfcosmetics|e\.l\.f\./i], ['Versed', /versedskin/i], ['BYOMA', /byoma/i], ['Pacifica', /pacificabeauty/i],
];
const TYPES = [
  ['eye', /eye\s?(cream|gel|serum)|augencreme|contorno occhi|crema (de|para) ojos|cr[eè]me? pour les yeux|crema occhi/i],
  ['sunscreen', /\bspf\s?\d|sunscreen/i],
  ['cleanser', /cleanser|face wash|nettoyant/i],
  ['body', /\b(hand|body|foot) (cream|lotion|butter|balm)/i],
  ['serum', /\bs[eé]rum\b/i],
  ['shampoo', /\bshampoo|shampooing|champ[uú]\b/i],
  ['conditioner', /\bconditioner\b|apr[eè]s-shampo/i],
  ['oral', /toothpaste|dentifrice|mouthwash/i],
  ['deodorant', /deodorant|antiperspirant/i],
  ['wash', /body wash|shower gel|gel douche/i],
  ['lip', /\blip balm/i],
  ['moisturizer', /moistur|hydratante|\blotion\b/i],
];
export const readClues = (text) => ({
  brand: BRANDS.find(([, re]) => re.test(text))?.[0] ?? null,
  type: TYPES.find(([, re]) => re.test(text))?.[0] ?? null,
});

export function identify(ingredients, clues, products) {
  if (ingredients.length < 3) return null;
  const ranked = products
    .map((p) => ({ product: p, likeness: compare(ingredients, p.ingredients).likeness, brandSeen: p.brand === clues.brand }))
    .sort((x, y) => (y.likeness + y.brandSeen * 0.1) - (x.likeness + x.brandSeen * 0.1));
  const best = ranked[0];
  if (!best) return null;
  // A brand printed on the label that disagrees with the match rules it out.
  if (clues.brand && !best.brandSeen) return null;
  // A long list that resembles one product far more than any other can carry a few misread names.
  const alone = ingredients.length >= 12 && best.likeness - (ranked[1]?.likeness ?? 0) >= 0.25;
  return best.likeness >= (best.brandSeen ? 0.75 : alone ? 0.8 : 0.9) ? best : null;
}

export const unitPrice = (p) => (p?.price && p?.ml ? p.price / p.ml : null);

const FACE = new Set(['eye', 'moisturizer', 'serum']);
const swappable = (a, b) => a === b || ((!a || FACE.has(a)) && FACE.has(b));
// What the label's nearest formulas are, when the label does not say.
export function guessType(ingredients, products) {
  // No water and oils up front: a face or body oil.
  if (!ingredients.some((n) => canon(n) === 'water') && ingredients.slice(0, 3).filter((n) => /oil$|triglyceride$|^squalane$/i.test(n)).length >= 2) return 'oil';
  const near = products.map((p) => ({ type: p.type, l: compare(ingredients, p.ingredients).likeness })).sort((a, b) => b.l - a.l).slice(0, 9).filter((x) => x.l >= 0.4);
  const votes = {};
  for (const x of near) votes[x.type] = (votes[x.type] ?? 0) + x.l;
  const [top] = Object.entries(votes).sort((a, b) => b[1] - a[1]);
  return top && near.length >= 4 && top[1] / near.reduce((s, x) => s + x.l, 0) >= 0.6 ? top[0] : null;
}

// data/obf.json and data/fda.json store lists as positions in a shared word list.
export const unpack = (f) => f.rows.map(([code, brand, name, type, tier, us, list, clear]) => ({
  id: `${f.prefix}-${code}`, brand: f.brands[brand], name, type: f.types[type], budget: tier === null ? null : !!tier, us: !!us, clear: !!clear,
  price: null, ml: null, url: null, from: f.prefix, source: f.link + code, ingredients: list.map((i) => f.words[i]),
}));

// Drying alcohols only. Fatty alcohols (cetyl, cetearyl) and preservatives (benzyl alcohol) are different things.
const DRYING = /^alcohol(?! cet)\b|\b(alcohol denat|denatured alcohol|sd[- ]?alcohol|ethanol|ethyl alcohol|isopropyl alcohol|isopropanol|n?-?propyl alcohol|t-butyl alcohol|n-butyl alcohol|alcool(?! (benz|cet|st[eé]ar))|alkohol)\b/i;
// Perfume, the scent components labels must name, and essential oils.
const SCENT = /\b(lavand\w+|lavender|parfum|fragrance|perfume|aroma|flavou?r|profumo|fragancia|essential oils?|linalool|linalyl acetate|d?-?limonene|citral|citronellol|geraniol|geranyl acetate|i?s?o?eugenol|eugenyl acetate|coumarin|farnesol|benzyl (benzoate|salicylate|cinnamate)|cinnamal|cinnamaldehyde|cinnamyl alcohol|(hexyl|amyl) ?cinnamal(dehyde)?|amylcinnamyl alcohol|hydroxycitronellal|hydroxyisohexyl 3-cyclohexene carboxaldehyde|lyral|lilial|butylphenyl methylpropional|(alpha-)?(isomethyl )?ionone|anise alcohol|methyl 2-octynoate|evernia \w+|pinene|(beta-)?caryophyllene|terpin(eol|olene|ene)|carvone|camphor|menthol|vanillin|anethole|methyl salicylate|acetyl cedrene|hexamethylindanopyran|tetramethyl acetyloctahydronaphthalenes|ethylene brassylate|pentadecalactone|hexadecanolactone|trimethylbenzenepropanol|dimethyl phenethyl acetate|rose ketone\S*|damascenone|amyl salicylate|hexyl salicylate|citrus \w+( \w+)* (peel|fruit|flower|leaf)( extract| oil)?)\b/i;
const FRAGRANT = /\b(citrus|lavandula|lavender|rosmarinus|rosemary|mentha|peppermint|spearmint|eucalyptus|melaleuca|tea tree|cananga|pelargonium|rosa damascena|rosa centifolia|rose|santalum|fusanus|cedrus|cedar|pogostemon|cymbopogon|lemongrass|salvia|sage|thymus|juniperus|cupressus|vetiveria|boswellia|commiphora|cinnamomum|eugenia|clove|foeniculum|ocimum|origanum|myrtus|abies|pinus|zingiber|litsea|jasminum|michelia|coriandrum|laurus|gaultheria|wintergreen|amyris|aniba|ormenis|anthemis|chamomilla|tanacetum|helichrysum|illicium|lippia|orange|lemon|bergamot|mandarin|grapefruit|myroxylon|vanilla)\b.*\boil\b/i;
export const AVOID = {
  alcohol: (n) => DRYING.test(n),
  fragrance: (n) => SCENT.test(n) || (FRAGRANT.test(n) && !/\b(seed|canina) oil\b/i.test(n)),
};
// Free of something only if the whole list was read with confidence and nothing on it counts.
export const isFree = (p, what) => p.clear !== false && !p.ingredients.some(AVOID[what]);

export function rank(ingredients, products, { type = null, exclude = null, without = [] } = {}) {
  return products
    // `budget` is true, false or null: null means nobody has checked, so it may still be offered.
    .filter((p) => p.budget !== false && p.id !== exclude)
    .filter((p) => without.every((w) => isFree(p, w)))
    // Only face creams, eye creams and serums stand in for each other. Every other type has its own job.
    .filter((p) => swappable(type, p.type))
    .map((product) => {
      const c = compare(ingredients, product.ingredients);
      return { product, ...c, order: c.score * (type && product.type !== type ? 0.85 : 1) * (product.us === false ? 0.93 : 1) * (product.budget ? 1 : 0.95) };
    })
    .sort((a, b) => b.order - a.order);
}

export const verdict = (score) => (score >= 0.65 ? 'Close formula' : score >= 0.45 ? 'Similar formula' : 'Loose match');
