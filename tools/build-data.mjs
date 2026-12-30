// Builds data/products.json and data/inci.json from the two hand-kept lists here.
import fs from 'node:fs';
const read = (f) => fs.readFileSync(new URL(f, import.meta.url), 'utf8').split('\n').filter((l) => l.trim() && !l.startsWith('#'));
const split = (s) => s.split(/,(?!\d)/).map((x) => x.trim()).filter(Boolean);
const lines = read('products.txt'), products = [];
for (let i = 0; i < lines.length; i += 2) {
  const [id, brand, name, type, price, ml, tier, store, url, source, checked] = lines[i].split('|');
  if (!lines[i + 1] || !checked) throw new Error(`Bad entry near: ${lines[i]}`);
  products.push({ id, brand, name, type, price: +price || null, ml: +ml || null, budget: tier === 'budget', store: store || null, url: url || null, source, checked, ingredients: split(lines[i + 1]) });
}
if (new Set(products.map((p) => p.id)).size !== products.length) throw new Error('Duplicate id');
const names = [...new Set([...products.flatMap((p) => p.ingredients), ...read('inci-names.txt')])].sort();
const out = (f, d) => fs.writeFileSync(new URL(`../data/${f}`, import.meta.url), JSON.stringify(d, null, f === 'products.json' ? 1 : 0) + '\n');
out('products.json', products); out('inci.json', names);
console.log(`${products.length} products, ${names.length} ingredient names`);
