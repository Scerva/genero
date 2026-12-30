import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import { makeDictionary, parseLabel, parseTyped } from '../js/parse.js';
import { compare, identify, rank, readClues, kind, unpack, guessType } from '../js/match.js';

const load = (f) => JSON.parse(fs.readFileSync(new URL(`../data/${f}`, import.meta.url)));
const products = load('products.json'), dict = makeDictionary(load('inci.json'));
const names = (t) => parseLabel(t, dict).map((x) => x.name);

// Text as the reader really returns it, mistakes included.
const biossance = `INGREDIENTS: WATER/AQUAEAU, CAPRYLIC/CAPRIC TRIGLYCERIDE, SQUALANE*,
GLYCERIN, SORBITAN OLIVATE, CETEARYL OLIVATE, JOJOBA ESTERS, GLYCERYL
STEARATE SE, CETYL PALMITATE, PHENOXYETHANOL, HYDROXYETHYL ACRYLATE
SODIUM ACRYLOYLDIMETHYL TAURATE COPOLYMER, SORBITAN PALMITATE,
| PANTHENOL, TOCOPHEROL, ETHYLHEXYLGLYCERIN, SODIUM HYALURONATE,
PENTYLENE GLYCOL, ACMELLA OLERACEA EXTRACT, SORBITAN ISOSTEARATE,
DUNALIELLA SALINA EXTRACT, CITRIC ACID, ASTAXANTHIN, PALMITOYL TRIPEP-
TIDE-S.
*SUGARCANE-DERIVED SQUALANE / SQUALANE DERIVE DE LA CANNE A SUCRE
Crema Contorno Occhi + Augencreme * Crema de 0jos : Creme de`;

test('reads a label with misread letters, a broken word and a footnote', () => {
  const got = names(biossance);
  assert.equal(got.length, 23);
  assert.equal(got[0], 'Water');
  assert.equal(got.at(-1), 'Palmitoyl Tripeptide-5');
});
test('full stops in place of commas, and 1,2-hexanediol, split correctly', () => {
  assert.deepEqual(names('Ingredients / Ingrédients: AQUA/WATER/EAU. GLYCERIN. SODIUM DNA, 1.2-HEXANEDIOL, CHLORPHENESIN. EN: Eye Cream.'),
    ['Water', 'Glycerin', 'Sodium DNA', '1,2-Hexanediol', 'Chlorphenesin']);
});
test('typed lists keep names it does not know', () => {
  assert.deepEqual(parseTyped('Water, Moonrock Zest, Glycerin', dict).map((x) => [x.name, x.known]), [['Water', true], ['Moonrock Zest', false], ['Glycerin', true]]);
});
test('numbers in names are never quietly swapped', () => {
  const [x] = parseLabel('Polysorbate 85, Water', dict);
  assert.ok(x.name !== 'Polysorbate 80' || !x.sure);
});
test('names the product and does not offer it as its own match', () => {
  const list = names(biossance), id = identify(list, readClues(biossance), products);
  assert.equal(id.product.id, 'biossance-algae-eye');
  const top = rank(list, products, { type: id.product.type, exclude: id.product.id });
  assert.ok(top.every((r) => r.product.budget !== false && r.product.id !== id.product.id));
  assert.equal(top[0].product.id, 'naturium-peptide-eye');
});
test('a different brand on the label blocks a wrong name', () => {
  assert.equal(identify(names(biossance), { brand: 'Tatcha' }, products), null);
});
test('store-brand copy of CeraVe cream scores as a close formula', () => {
  const p = (id) => products.find((x) => x.id === id).ingredients;
  assert.ok(compare(p('cerave-moisturizing-cream'), p('equate-moisturizing-cream')).score > 0.9);
  assert.ok(compare(p('cerave-moisturizing-cream'), p('ordinary-argireline')).score < 0.3);
});
test('polymers are not treated as active ingredients', () => {
  assert.equal(kind('Sodium Acrylates Copolymer'), 'utility');
  assert.equal(kind('Niacinamide'), 'active');
});
test('every product has a usable list and https links', () => {
  for (const p of products) {
    assert.ok(p.ingredients.length >= 8, p.id);
    for (const u of [p.url, p.source]) assert.ok(!u || u === 'label photo' || u.startsWith('https://'), p.id);
  }
});

test('imported products are complete, unique and typed', () => {
  const file = load('obf.json'), more = unpack(file), { license } = file;
  assert.ok(more.length >= 10000);
  assert.match(license, /Open Database License/);
  assert.equal(new Set([...products, ...more].map((p) => p.id)).size, products.length + more.length);
  for (const p of more) assert.ok(p.name && p.brand && p.type && p.ingredients.length >= 8 && p.ingredients.every(Boolean), p.id);
});
test('a face product is never swapped for a cleanser, sunscreen or body cream', () => {
  const all = [...products, ...unpack(load('obf.json'))];
  const list = products.find((p) => p.id === 'biossance-algae-eye').ingredients;
  for (const type of ['eye', null]) assert.ok(rank(list, all, { type }).every((r) => ['eye', 'moisturizer', 'serum'].includes(r.product.type)));
});
test('stars after names do not end the list, even when the comma is lost', () => {
  const got = names(`Ingredients: HELIANTHUS ANNUUS (SUNFLOWER)
SEED OIL* PERSEA GRATISSIMA (AVOCADO) OiL*,
CAPRYUIC/CAPRIC TRIGLYCERIDE®*, UMNANTHES
ALEA (MEADOWFOAM) SEED OIL,
TETRAHEXYLDECYL ASCORBATE* CURCUMA
LONGA (TURMERIC) ROOT EXTRACT*, SQUALANE® GLYCYRRHIZA GLABRA
(LICORICE) ROOT EXTRACT®, TOCOPHEROL
* Plant-Based / A base de plantes`);
  assert.deepEqual(got, ['Helianthus Annuus Seed Oil', 'Persea Gratissima Oil', 'Caprylic/Capric Triglyceride', 'Limnanthes Alba Seed Oil', 'Tetrahexyldecyl Ascorbate', 'Curcuma Longa Root Extract', 'Squalane', 'Glycyrrhiza Glabra Root Extract', 'Tocopherol']);
});
test('an unlabelled toothpaste list is recognised and only matched with mouth care', () => {
  const all = [...products, ...unpack(load('obf.json'))];
  const list = parseTyped('Aqua, Sorbitol, Hydrated Silica, Glycerin, Sodium Lauryl Sulfate, Aroma, Cellulose Gum, Sodium Fluoride, Sodium Saccharin, CI 77891', makeDictionary([...load('inci.json'), 'Sodium Fluoride', 'Sodium Saccharin', 'Hydrated Silica'])).map((x) => x.name);
  assert.equal(guessType(list, all), 'oral');
  assert.ok(rank(list, all, { type: 'oral' }).every((r) => r.product.type === 'oral'));
});
