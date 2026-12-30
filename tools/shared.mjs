// Shared by the two importers: brand and type lists, name cleaning, and the compact file format.
import fs from 'node:fs';
import os from 'node:os';
import { Worker } from 'node:worker_threads';
import { key, compare } from '../js/match.js';

export const load = (f) => JSON.parse(fs.readFileSync(new URL(`../data/${f}`, import.meta.url)));
export async function parseAll(texts, names) {
  const n = os.availableParallelism(), size = Math.ceil(texts.length / n);
  const parts = await Promise.all(Array.from({ length: n }, (_, i) => new Promise((ok, no) => new Worker(new URL('parse-worker.mjs', import.meta.url), { workerData: { names, texts: texts.slice(i * size, (i + 1) * size) } }).on('message', ok).on('error', no))));
  return parts.flat().map((l) => l.map(([name, known, sure]) => ({ name, known, sure })));
}

// [name shown, cheaper brand?, pattern on the brand field]. Brands not listed here or below have an unknown price level.
export const BRANDS = [
  ['The Ordinary', 1, /the ordinary/i], ['CeraVe', 1, /cera ?ve/i], ['Cetaphil', 1, /cetaphil/i], ['Neutrogena', 1, /neutrogena/i],
  ['e.l.f.', 1, /^e\.?l\.?f\b/i], ['The INKEY List', 1, /inkey list/i], ['Good Molecules', 1, /good molecules/i], ['Naturium', 1, /naturium/i],
  ['Versed', 1, /^versed/i], ['BYOMA', 1, /byoma/i], ['Equate (Walmart)', 1, /equate/i], ['up&up (Target)', 1, /^up ?(&|and) ?up/i],
  ['Walgreens', 1, /walgreens/i], ['CVS Health', 1, /^cvs/i], ["Trader Joe's", 1, /trader joe/i], ['Kirkland Signature', 1, /kirkland/i],
  ['Aveeno', 1, /aveeno/i], ['Olay', 1, /^olay/i], ['Eucerin', 1, /eucerin/i], ['Simple', 1, /^simple$/i], ['Garnier', 1, /garnier/i],
  ['Nivea', 1, /nivea/i], ['Vanicream', 1, /vanicream/i], ['Pacifica', 1, /^pacifica/i], ['Hada Labo', 1, /hada labo/i], ['COSRX', 1, /cosrx/i],
  ['Beauty of Joseon', 1, /beauty of joseon/i], ['Purito', 1, /purito/i], ['Isntree', 1, /isntree/i], ['TONYMOLY', 1, /tony ?moly/i], ['innisfree', 1, /innisfree/i],
  ["L'Oréal", 1, /^l.?or[eé]al(?!.*prof)/i], ['Head & Shoulders', 1, /head.*shoulders/i], ["Johnson's", 1, /^johnson/i], ["Burt's Bees", 1, /burt.?s.bees/i], ['Old Spice', 1, /old.spice/i], ['Balea', 1, /^balea/i],
  ['Herbal Essences', 1, /herbal.essences/i], ['Maybelline', 1, /maybelline/i], ['Rimmel', 1, /^rimmel/i], ['SheaMoisture', 1, /shea.?moisture/i], ['TRESemmé', 1, /tresemm/i], ['Yves Rocher', 1, /yves.rocher/i], ['Le Petit Marseillais', 1, /petit.marseillais/i], ['trend !t up', 1, /trend.*t up/i], ["Trader Joe's", 1, /trader.joe/i],
  ["Dr. Bronner's", 0, /bronner/i], ['Dr. Squatch', 0, /squatch/i],
  ['La Roche-Posay', 0, /roche.?posay/i], ['Vichy', 0, /^vichy/i], ['Avène', 0, /av[eè]ne/i], ['Bioderma', 0, /bioderma/i], ['Clinique', 0, /clinique/i],
  ['Estée Lauder', 0, /est[eé]e lauder/i], ['Drunk Elephant', 0, /drunk elephant/i], ['Tatcha', 0, /tatcha/i], ['Glow Recipe', 0, /glow recipe/i],
  ['Biossance', 0, /biossance/i], ["Kiehl's", 0, /kiehl/i], ['Laneige', 0, /laneige/i], ['SkinCeuticals', 0, /skinceuticals/i], ["Paula's Choice", 0, /paula.?s choice/i],
  ['First Aid Beauty', 0, /first aid beauty/i], ['Summer Fridays', 0, /summer fridays/i], ['Sunday Riley', 0, /sunday riley/i], ['Ole Henriksen', 0, /ole ?henriksen/i],
  ['Fresh', 0, /^fresh$/i], ['Origins', 0, /^origins/i], ['Caudalie', 0, /caudalie/i], ['La Mer', 0, /^la mer$/i], ['Lancôme', 0, /lanc[oô]me/i], ['Shiseido', 0, /^shiseido/i], ['Rhode', 0, /^rhode$/i],
];

export const CHEAP = /^(h\.?e\.?b|meijer|wegmans|walmart|target|topco.*|signature care|amazon.*|big lots|whole foods.*|family dollar|dollar general|publix|kroger|rite aid|harmon.*|good ?sense|australian gold|blue lizard|coppertone|differin|oxy|stridex|acnefree|proactiv.*|no-ad|cerave|dove|axe|lynx|rexona|degree|suave|pantene|colgate|palmolive|softsoap|irish spring|dial|crest|oral-?b|listerine|aquafresh|sensodyne|arm & hammer|tom.?s of maine|hello|elmex|sanex|cosmia.*|cien.*|deliplus|isana.*|alverde.*|alterra.*|lacura.*|carrefour.*|auchan.*|marque rep[eè]re|labell|u|hema|dm|sun-?dance|kruidvat|superdrug|boots|asda|tesco|aldi|lidl|biocura|ombia|today|rival de loop|elkos|kirkland|great value|cvs.*|walgreens|target|mixa|lavera|weleda|ziaja|himalaya|ogx|aussie|vo5|dop|franck provost|gillette|schick|barbasol|jergens|lubriderm|aquaphor|vaseline|gold bond|curel|cur[eé]l|st\.? ives|pond'?s|noxzema|clean & clear|clearasil|biore|bior[eé]|sebamed|mustela|babylove|pampers|huggies|essence|catrice|wet n wild|nyx.*|covergirl|revlon|flormar|eos|blistex|carmex|chapstick|labello|coppertone|banana boat|hawaiian tropic|sun bum|sukin|babaria|instituto espa[nñ]ol|evoluderm|natura siberica|mamaearth|plum|minimalist|dot & key|the derma co\.?|acure|alba botanica|avalon organics|jason|desert essence|tree hut|palmer'?s|native|secret|mitchum|sure|arrid|ban|brut|adidas|williams|mennen|ushua[iï]a|monsavon|cadum|corine de farme|l'arbre vert|klorane|bourjois|avon|nair|veet|dettol|lifebuoy|lux|irish spring|caress|zest|ivory|safeguard|cantu|garnier.*|skin1004|some by mi|round lab|anua|mizon|missha|etude.*|the face shop|nature republic|holika holika|skinfood|iunik|haruharu.*|numbuzin|medicube|torriden|mediheal|dr\.? ?jart|benton|klairs|pyunkang yul)$/i;
export const DEAR = /^(colorescience|bluemercury|isdin|coola|dior|chanel|guerlain|clarins|sisley|la prairie|givenchy|ysl|yves saint laurent|tom ford|jo malone|aesop|l.occitane.*|nuxe|darphin|filorga|dermalogica|murad|perricone.*|peter thomas roth|dr\.? ?dennis gross|charlotte tilbury|augustinus bader|olaplex|k[eé]rastase|redken|aveda|oribe|moroccanoil|bumble.*|living proof|sol de janeiro|tata harper|elemis|decl[eé]or|sulwhasoo|sk-?ii|cl[eé] de peau.*|esthederm|institut esthederm|lierac|svr|uriage|esteelauder|bobbi brown|mac|nars|hourglass|fenty.*|rare beauty|kate somerville|philosophy|eve lom|rituals|youth to the people|supergoop!?|kosas|milk makeup|ilia|merit|saie|topicals|osea|herbivore.*|korres|apivita|diptyque|byredo|le labo|hermes|herm[eè]s|burberry|gucci|prada|lush)$/i;
// Parent companies sit in the brand field of many entries; the real brand is usually in the name.
export const COMPANY = /^(unilever.*|henkel.*|beiersdorf.*|procter.*|p&g|colgate-palmolive.*|l-oreal-norge.*|lilleborg.*|brynild.*|swiss-toniq.*|conaxess.*|haleon|johnson & johnson|johnson-johnson.*|les cosm[eé]tiques design paris|orkla.*|null|unknown|none|n\/?a|bio|coop norge.*|gsk.*|coty.*|kenvue|galderma.*|dm|.*rossmann.*|pierre fabre.*|frank-leblond|eugene-perma|.*-norge.*|.* gmbh|.*-as)$/i;

// Not skin, hair or mouth care, or a scent whose list says nothing about its formula.
export const SKIP = /detergent|lessive|waschmittel|vaisselle|dish|laundry|fabric|adoucissant|nettoyant (sol|multi|menager)|multi.?surface|candle|bougie|tampon|\bpads?\b|serviette|prot[eè]ge|culotte|diaper|couches|nappies|gumm(y|ies)|vitamin[es]* (tabl|caps)|multivitamin|capsules|tablets|protein|supplement|compl[eé]ment|mehl|tea\b|th[eé]\b|eau de (toilette|parfum|cologne)|\bparfum(s)?$|perfume|cologne|fragrance mist|body mist|aftershave$|nail|vernis|ongles|nagel|condom|lubrica|toothbrush|brosse|razor|rasoir|pet\b|\bdog|\bcat\b|chien|coloration|hair.?(colou?r|dye)|haarfarbe|teinture|nutrisse|excellence|\bkit\b|\bset\b|coffret|calendar|papier|papel|tissue|coton|cotton|batter(y|ies)|chewing|candy|bonbon|chocolat|biscuit|\bsoup|sinupret|vulva|vagin|paracetamol|ibuprofen|casting|blonde? \d|\d[.,]\d+ .*(blond|brun|ch[aâ]tain)|colou?r strong|d[eé]color|bleach/i;
// First match wins. Names are checked before categories.
export const TYPES = [
  ['cleanser', /d[eé]maquill|micell|make.?up.?(remov|entfern)|desmaquill|abschmink|make.?up reinig|cleansing (wipes|oil|balm)/i],
  ['oral', /signal|fluocaril|mundsp|zahn|oral.?b\b|colgate|sensodyne|parodontax|elmex|crest\b|blend.a.med|meridol|zendium|splat\b/i],
  ['shampoo', /shampo|champ[uú]|xampu|sjampo|schampo|head.?&.?shoulders|szampon/i],
  ['conditioner', /condition|apr[eè]s.?shamp|(\b|haar)sp[uü]lung|acondicionador|balsam(o|e)?\b(?!.*(lip|labbra|corps|body))|d[eé]m[eê]lant|leave.?in|detangl/i],
  ['hair', /elvital|elvive|elseve|fructis|pantene|herbal essences|\bogx|tresemm|aussie|schwarzkopf|wella|syoss|gliss|dessange|k[eé]rastase|redken|matrix|biolage|schauma|sunsilk|timotei|olaplex|john frieda|clairol|\bhair|haar|capill|cheveux|cabello|capelli|peinar|keratin(?!oc)/i],
  ['oral', /tooth|dentif|mouth|zahn|dental|bain.de.bouche|tandpasta|tannkrem|tandkr|colgate|oral.?b\b|listerine|sensodyne|parodontax|elmex|enjuague|colluttorio|mundsp/i],
  ['deodorant', /deod|d[eé]o\b|perspir|d[eé]sodor|antitranspir|transpirant|roll.?on/i],
  ['lip', /\blips?\b|l[eè]vres|lippen|labial|labbra|leppe|chapstick|labello/i],
  ['makeup', /mascara|foundation|fond.de.teint|make.?up(?!.?remov)|concealer|anti.?cernes|blush|eye.?(liner|shadow)|brow|sourcils|maquill(?!an)|highlighter|bronz|primer|lidschatten|augenbrau|shadow|kajal|rouge|teint[eé]?\b|bb.cream|cc.cream|powder|poudre|puder|setting spray/i],
  ['shave', /shav|rasage|rasier|raser|afeitar|barba|barbe|beard|depil|[eé]pil/i],
  ['hair', /\bhair|cheveux|cabello|capelli|haar|capill|coiff|curl|boucles|\bpomade|styling|laque|hairspray|scalp/i],
  ['eye', /\beyes?\b(?!.?(make|shadow|liner))|\byeux|\baugen|\bojos|occhi|contour des|\beye-/i],
  ['sunscreen', /\bspf|\bfps\b|\blsf\b|\buv\b|sun.?(screen|care|cream|milk|lotion|protect|block)|solaire|solare?\b|sonnen|solkrem|zonne|suncare|in-sun/i],
  ['wash', /shower|douche|dusch|dusj|\bbath|\bbain|soap|savon|seife|jab[oó]n|sapone|s[aå]pe|body.?wash|hand.?wash|gel.?(de.)?(ducha|bano|ba[nñ]o|doccia)|bagno|intim/i],
  ['cleanser', /cleans|face.?wash|facial.?wash|foaming|micell|nettoyant|reinig|d[eé]maqu|limpia|make.?up.remov|waschgel|detergente|scrub|exfoli|gommage|peeling|wash/i],
  ['mask', /\bmask|masque|maske|mascarilla|maschera/i],
  ['toner', /\btoner|tonic\b|tonique|t[oó]nico|tonik|gesichtswasser|\bmist\b|eau thermale|thermal/i],
  ['body', /\bhands?\b|\bfoot|\bfeet|\bbody|mains|pieds|corps|hand.?(cr|kr|balm)|k[oö]rper|corpo|cuerpo|manos|\bpies\b|fu[sß]+|melkfett|liniment|after.?sun|apr[eè]s.?soleil|massage|stretch/i],
  ['serum', /s[eé]rum|siero|ampoule|essence\b|niacinamide|acid \d|\d ?% ?\+|concentrate/i],
  ['oil', /\boil\b(?!.?(free|control|balance))|huile|öl\b|\bol\b|aceite|\bolio\b/i],
  ['moisturizer', /cr[eèé]me?m?e?\b|cream|creme|moistur|lotion|hydrat|balm|baume|\bgel\b|milk|\blait\b|lait |milch|crema|pflege|fluid|emulsion|feucht|krem|creem|face|visage|gesicht|\bsoin|skin.?care|butter|beurre|salve|ointment|vaseline/i],
];

// These two patterns also list brands that only make hair or mouth care.
export const HAIR_ORAL = new Set([TYPES[1][1], TYPES[4][1]]);

export const clean = (s = '') => s.replace(/&(quot|#34);/g, '"').replace(/&(#39|apos);/g, "'").replace(/&lt;/g, '<').replace(/&gt;/g, '>').replace(/&amp;/g, '&').replace(/_/g, '').replace(/\s+/g, ' ').trim();
// Scents and colours are written in dozens of ways that mean the same thing.
const SCENT = '(?:parfum|fragrance|perfume|profumo|fragancia|fragrância|perfum|duft)';
export const plain = (t) => t.replace(new RegExp(`\\b${SCENT}\\s*[\\/(,]\\s*${SCENT}\\b\\)?`, 'gi'), 'Parfum').replace(new RegExp(`\\b${SCENT}\\b`, 'gi'), 'Parfum')
  .replace(/[^,;[]*\bC\.?\s?I\.?\s*(\d{5})\b[^,;[]*/gi, ' CI $1').replace(/\b(água|agua|acqua|wasser|vatten|vann)\b/gi, 'Aqua');
// Names the base list lacks, if at least `min` products spell them the same way.
const JUNK = /^(lists|fenox|mel|vitamin|organic|natural|contains?|ingred|may|peut|ne pas|agua|fragrance|parfum|perfume|aroma|colou?r|farbst|citrus|other|inactive|active|alcohol denat|soja|milk|sucre|sel)\b.{0,12}$|[^A-Za-z0-9 \/,.()&'-]|\d{4}|\b(may contain|and|with|de|des|du|ingredients?|active|inactive|from|et|und|aus|avec|mit|\d+ ?%)\b|farm|\bno$|[()]$|\b(acide|acido|sorbato|benzo?ato|alcol|cire|glicerol|citrato|liquidum)\b|^(citrate|acetate|coconut|propylene|jojoba|stevia|extract|acid|ext|sulfate|chloride|oil|butter|butylcarbamate)$/i;
const title = (s) => (s === s.toUpperCase() || s === s.toLowerCase() ? s.toLowerCase().replace(/(^|[\s\/(-])([a-z])/g, (_, a, b) => a + b.toUpperCase()) : s).replace(/\b(peg|ppg|edta|dea|mea|tea|va|vp|bht|bha|pvp|hcl)\b/gi, (m) => m.toUpperCase());
export function learn(lists, min) {
  const tally = new Map();
  for (const list of lists) {
    const got = new Map(list.filter((x) => !x.known).map((x) => [key(x.name), x.name.replace(/\s*\([^)]*\)/g, '').trim()]));
    for (const [k, n] of got) if (k.length >= 5 && n.length <= 70 && !JUNK.test(n)) { const t = tally.get(k) ?? { n: 0, name: title(n) }; t.n++; tally.set(k, t); }
  }
  return [...tally.values()].filter((t) => t.n >= min).map((t) => t.name);
}
export const typeOf = (name, brand, cats = '') => TYPES.find(([, re]) => re.test(name) || (HAIR_ORAL.has(re) && re.test(brand)))?.[0] ?? TYPES.find(([t, re]) => t !== 'oil' && re.test(cats))?.[0];
export const tierOf = (name) => { const f = BRANDS.find(([n]) => n === name); return f ? f[1] : CHEAP.test(name) ? 1 : DEAR.test(name) ? 0 : null; };
export function shortName(brand, full) {
  const lead = new RegExp(`^${brand.replace(/ \(.*/, '').replace(/[.*+?^${}()|[\]\\]/g, '\\$&')}(?![\\p{L}])\\s*[-:,]?\\s*`, 'iu');
  let name = full.replace(lead, '').trim();
  // "LOreal Paris Revitalift", "La Roche Posay Effaclar": the same brand, spelled without its marks.
  for (const n of [4, 3, 2, 1]) { const w = name.split(' '); if (w.length > n && key(w.slice(0, n).join(' ')) === key(brand.replace(/ \(.*/, ''))) { name = w.slice(n).join(' ').replace(/^paris /i, ''); break; } } if (name.length < 3) name = full;
  if (name === name.toUpperCase() || name === name.toLowerCase()) name = name.toLowerCase().replace(/(^|[\s(+-])(\p{L})/gu, (_, a, b) => a + b.toUpperCase());
  return name.slice(0, 110);
}

// One entry per brand and formula, best-read and US-listed first. Products in `others` win.
export function dedupe(out, others) {
  out.sort((a, b) => b.us - a.us || b.share - a.share || b.when - a.when);
  const kept = [], byBrand = new Map(), codes = new Set();
  for (const p of others) { if (!byBrand.has(key(p.brand))) byBrand.set(key(p.brand), []); byBrand.get(key(p.brand)).push(p); }
  for (const p of out) {
    const b = key(p.brand); if (!byBrand.has(b)) byBrand.set(b, []);
    const rivals = byBrand.get(b);
    if (codes.has(p.code) || rivals.some((q) => (q.type === p.type && key(q.name) === key(p.name)) || (q.type === p.type && compare(p.ingredients, q.ingredients).likeness > 0.93))) continue;
    codes.add(p.code); rivals.push(p); kept.push(p);
  }
  kept.sort((a, b) => a.brand.localeCompare(b.brand) || a.name.localeCompare(b.name));
  return kept;
}

// Compact file: every list is a row of positions in `words`. The first `sure` words are
// checked names that also help the label reader; the rest are kept only as written.
export function save(file, about, kept) {
  const uses = new Map(), sureOf = new Set();
  for (const p of kept) p.ingredients.forEach((n, i) => { uses.set(n, (uses.get(n) ?? 0) + 1); if (p.good[i]) sureOf.add(n); });
  const words = [...uses.keys()].sort((a, b) => sureOf.has(b) - sureOf.has(a) || uses.get(b) - uses.get(a) || (a < b ? -1 : 1)), pos = new Map(words.map((w, i) => [w, i]));
  const types = [...new Set(TYPES.map(([t]) => t))].sort(), brands = [...new Set(kept.map((p) => p.brand))], bpos = new Map(brands.map((b, i) => [b, i]));
  fs.writeFileSync(new URL(`../data/${file}`, import.meta.url), JSON.stringify({
    ...about,
    fetched: new Date().toISOString().slice(0, 7), columns: ['code', 'brand', 'name', 'type', 'cheaper brand (1 yes, 0 no, null unknown)', 'sold in US', 'ingredients', 'whole list read with confidence'], types, brands, sure: sureOf.size, words,
    rows: kept.map((p) => [p.code, bpos.get(p.brand), p.name, types.indexOf(p.type), p.tier, +p.us, p.ingredients.map((n) => pos.get(n)), +p.clear]),
  }).replace(/\],\["/g, '],\n["') + '\n');
  const by = (f) => kept.reduce((o, p) => { const k = f(p); o[k] = (o[k] ?? 0) + 1; return o; }, {});
  console.log('kept', kept.length, by((p) => p.type), 'tier', by((p) => p.tier), 'us', by((p) => p.us), 'clear', by((p) => p.clear), 'words', words.length, sureOf.size);
}
