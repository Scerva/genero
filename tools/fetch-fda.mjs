// Downloads US over-the-counter skin product labels from openFDA (public domain, CC0).
// Usage: node tools/fetch-fda.mjs <out.json>
import fs from 'node:fs';
const FOR = ['sunburn', 'acne', 'eczema', '(chapped cracked)', '"dry skin"', '"skin discoloration"'];
const list = (x) => (x ?? []).join(' ').replace(/\s+/g, ' ').trim();
const got = new Map();
async function page(url, tries = 4) {
  for (let i = 1; ; i++) {
    const r = await fetch(url).catch(() => null);
    if (r?.ok) return r.json();
    if (r?.status === 404) return { results: [], meta: { results: { total: 0 } } };
    if (i === tries) throw new Error(`${r?.status ?? 'network'} ${url}`);
    await new Promise((ok) => setTimeout(ok, i * 3000));
  }
}
await Promise.all(FOR.map(async (use) => {
  const search = `_exists_:inactive_ingredient AND _exists_:openfda.brand_name AND openfda.route:TOPICAL AND openfda.product_type:"HUMAN OTC DRUG" AND indications_and_usage:${use}`;
  for (let skip = 0; skip < 25000; skip += 500) {
    const d = await page(`https://api.fda.gov/drug/label.json?search=${encodeURIComponent(search)}&limit=500&skip=${skip}`);
    for (const r of d.results) got.set(r.set_id, { id: r.set_id, name: r.openfda.brand_name[0], maker: r.openfda.manufacturer_name?.[0] ?? '', when: r.effective_time, use, active: list(r.active_ingredient), inactive: list(r.inactive_ingredient) });
    if (skip + 500 >= d.meta.results.total) { console.log(use, d.meta.results.total); break; }
  }
}));
fs.writeFileSync(process.argv[2], JSON.stringify([...got.values()]));
console.log(got.size, 'labels');
