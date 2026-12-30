// Downloads skincare entries from Open Beauty Facts (ODbL) into a raw cache folder.
// Usage: node tools/fetch-obf.mjs <cache folder>. Paced to respect their limit of 10 searches a minute.
import fs from 'node:fs';
import { execFileSync } from 'node:child_process';
const dir = process.argv[2];
if (!dir) throw new Error('Give a cache folder');
fs.mkdirSync(dir, { recursive: true });
const FIELDS = 'code,product_name,brands,ingredients_text,ingredients_text_en,categories_tags,countries_tags,quantity,last_modified_t';
// Brands sold in the US. Whether a brand counts as "budget" is decided in import-obf.mjs.
const BRANDS = ['the-ordinary', 'cerave', 'cetaphil', 'neutrogena', 'e-l-f', 'the-inkey-list', 'good-molecules', 'naturium', 'versed', 'byoma', 'equate', 'up-up', 'walgreens', 'cvs-health', 'trader-joe-s', 'kirkland-signature', 'aveeno', 'olay', 'eucerin', 'simple', 'garnier', 'nivea', 'vanicream', 'pacifica', 'hada-labo', 'cosrx', 'beauty-of-joseon', 'purito', 'isntree', 'tonymoly', 'innisfree', 'la-roche-posay', 'vichy', 'avene', 'bioderma', 'clinique', 'estee-lauder', 'drunk-elephant', 'tatcha', 'glow-recipe', 'biossance', 'kiehl-s', 'laneige', 'skinceuticals', 'paula-s-choice', 'first-aid-beauty', 'summer-fridays', 'sunday-riley', 'ole-henriksen', 'fresh', 'origins', 'caudalie', 'la-mer', 'lancome', 'shiseido', 'rhode'];
const jobs = [...BRANDS.map((b) => ['brands_tags', b]), ...['facial-creams', 'eyes', 'cleansers'].map((c) => ['categories_tags', `en:${c}`])];
const wait = (ms) => new Promise((r) => setTimeout(r, ms));
for (const [field, value] of jobs) {
  for (let page = 1, pages = 1; page <= pages; page++) {
    const file = `${dir}/${value.replace(/\W+/g, '_')}-${page}.json`;
    if (!fs.existsSync(file)) {
      const url = `https://world.openbeautyfacts.org/api/v2/search?${field}=${encodeURIComponent(value)}&page_size=100&page=${page}&fields=${FIELDS}`;
      for (let go = 1; ; go++) {
        try { execFileSync('curl', ['-sf', '-m', '60', '-A', 'Genero/1.0', '-o', `${file}.part`, url]); JSON.parse(fs.readFileSync(`${file}.part`)); fs.renameSync(`${file}.part`, file); break; } catch (e) { if (go === 4) throw e; await wait(20000 * go); }
      }
      await wait(6500);
    }
    // The site answers at most 10 pages of any search to visitors who are not signed in.
    pages = Math.min(10, Math.ceil(JSON.parse(fs.readFileSync(file)).count / 100));
    if (page === 1) console.log(value, pages);
  }
}
console.log('done');
