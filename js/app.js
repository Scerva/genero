import { loadPhoto, quarterTurn, findText, flatten } from './image.js';
import { readText, warmUp } from './ocr.js';
import { makeDictionary, parseLabel, parseTyped } from './parse.js';
import { readClues, identify, rank, guessType, unpack, verdict, unitPrice } from './match.js';

const $ = (id) => document.getElementById(id);
const el = (tag, props = {}, ...kids) => {
  const { cls, ...rest } = props, n = Object.assign(document.createElement(tag), rest);
  if (cls) n.className = cls;
  n.append(...kids.flat().filter((k) => k !== null && k !== undefined && k !== false));
  return n;
};
const get = (f) => fetch(new URL(`../data/${f}`, import.meta.url)).then((r) => { if (!r.ok) throw new Error(f); return r.json(); });
const data = Promise.all([get('products.json'), get('obf.json'), get('fda.json'), get('inci.json')]).then(([checked, obf, fda, names]) => {
  const products = [...checked, ...unpack(obf), ...unpack(fda)];
  $('about').replaceChildren(`Compares against ${products.length.toLocaleString('en-US')} products. Most entries come from `, out('https://world.openbeautyfacts.org', 'Open Beauty Facts'), ', a public database anyone can edit, under the ', out('https://opendatacommons.org/licenses/odbl/1-0/', 'Open Database License'), '. US sunscreen and acne labels come from the ', out('https://open.fda.gov', 'FDA'), '.');
  return { products, dict: makeDictionary([...names, ...obf.words.slice(0, obf.sure), ...fda.words.slice(0, fda.sure)]) };
});
data.catch(() => { $('about').textContent = 'The product list did not load. Refresh the page to try again.'; });

const money = (n) => `$${n.toFixed(2).replace(/\.00$/, '')}`;
const month = (s) => new Date(`${s}-15`).toLocaleDateString('en-US', { month: 'short', year: 'numeric' });
const TYPE = { body: 'hand or body cream', eye: 'eye cream', moisturizer: 'moisturizer', serum: 'serum', cleanser: 'cleanser', sunscreen: 'sunscreen', wash: 'soap or body wash', shampoo: 'shampoo', conditioner: 'conditioner', hair: 'hair product', mask: 'mask', toner: 'toner', oil: 'face or body oil', lip: 'lip product', makeup: 'makeup product', deodorant: 'deodorant', oral: 'toothpaste or mouthwash', shave: 'shaving product' };
const shop = (q) => `https://www.google.com/search?udm=28&q=${encodeURIComponent(q)}`;
const web = (q) => `https://www.google.com/search?q=${encodeURIComponent(q)}`;
const out = (href, text, cls) => el('a', { href, cls, target: '_blank', rel: 'noopener noreferrer' }, text);
const listed = (rows, max = 6) => rows.slice(0, max).map((r) => r.name).join(', ') + (rows.length > max ? `, and ${rows.length - max} more` : '');

/* Photo and crop box */
let photo = null, box = null, job = 0;

function drawPhoto() {
  const v = $('view'), s = Math.min(1, 1400 / Math.max(photo.width, photo.height));
  v.width = photo.width * s; v.height = photo.height * s;
  v.getContext('2d').drawImage(photo, 0, 0, v.width, v.height);
  drawBox();
}
function drawBox() {
  Object.assign($('crop').style, { left: `${box.x * 100}%`, top: `${box.y * 100}%`, width: `${box.w * 100}%`, height: `${box.h * 100}%` });
}
$('crop').addEventListener('pointerdown', (e) => {
  e.preventDefault();
  const h = e.target.dataset.h, r = $('view').getBoundingClientRect(), from = { ...box }, x0 = e.clientX, y0 = e.clientY, min = 0.04;
  $('crop').setPointerCapture(e.pointerId);
  const move = (m) => {
    const dx = (m.clientX - x0) / r.width, dy = (m.clientY - y0) / r.height, lim = (v, a, b) => Math.min(b, Math.max(a, v));
    if (!h) { box.x = lim(from.x + dx, 0, 1 - from.w); box.y = lim(from.y + dy, 0, 1 - from.h); } else {
      let l = from.x, t = from.y, R = from.x + from.w, b = from.y + from.h;
      if (h[1] === 'w') l = lim(l + dx, 0, R - min); else R = lim(R + dx, l + min, 1);
      if (h[0] === 'n') t = lim(t + dy, 0, b - min); else b = lim(b + dy, t + min, 1);
      box = { x: l, y: t, w: R - l, h: b - t };
    }
    drawBox();
  };
  const done = () => { $('crop').removeEventListener('pointermove', move); };
  $('crop').addEventListener('pointermove', move);
  $('crop').addEventListener('pointerup', done, { once: true });
  $('crop').addEventListener('pointercancel', done, { once: true });
});

const say = (text, amount = null) => { $('status').textContent = text; $('bar').hidden = amount === null; if (amount !== null) $('bar').value = amount; };
const painted = () => new Promise((r) => requestAnimationFrame(() => setTimeout(r)));

async function openPhoto(file) {
  if (!file) return;
  job++;
  $('typed').hidden = true; $('results').hidden = true; $('home').hidden = true; $('photo').hidden = false;
  try { photo = await loadPhoto(file); } catch {
    photo = null; $('photo').hidden = true; $('typed').hidden = false;
    showMessage('That file could not be opened as a photo. Try a JPEG or PNG, or type the ingredients instead.');
    return;
  }
  box = findText(photo); drawPhoto();
  $('photo').scrollIntoView({ block: 'start' });
  await read();
}

async function read() {
  if (!photo) return;
  const mine = ++job;
  $('again').disabled = $('turn').disabled = true;
  say('Straightening the text', 0.03);
  try {
    await painted();
    const page = flatten(photo, box);
    say('Getting the text reader ready', 0.08);
    const [{ dict }, { text }] = await Promise.all([data, readText(page, (stage, p) => {
      if (mine !== job) return;
      if (stage === 'recognizing text') say('Reading the ingredients', 0.3 + p * 0.7); else say('Getting the text reader ready', 0.08 + p * 0.2);
    })]);
    if (mine !== job) return;
    const items = parseLabel(text, dict), known = items.filter((i) => i.known).length;
    if (known < 3) {
      say('Could not find an ingredient list in the box.');
      showMessage('Move the box over the ingredients and read it again. A closer, sharper photo with the text upright works best. You can also type the list.');
      return;
    }
    say(`Read ${items.length} ingredients.`);
    await show(items, text);
  } catch (e) {
    console.error(e);
    if (mine === job) { say('The text reader did not load.'); showMessage('Check your connection and press Read again, or type the list.'); }
  } finally { if (mine === job) $('again').disabled = $('turn').disabled = false; }
}

function showMessage(text) { $('results').replaceChildren(el('p', {}, text)); $('results').hidden = false; }

/* Alcohol-free and fragrance-free switches: one set in the header, one above the matches. */
const NEED = { alcohol: 'Alcohol-free', fragrance: 'Fragrance-free' };
const MEANS = { alcohol: 'drying alcohol', fragrance: 'fragrance' };
const store = { get: () => { try { return JSON.parse(localStorage.getItem('need')) ?? []; } catch { return []; } }, set: (v) => { try { localStorage.setItem('need', JSON.stringify(v)); } catch { /* private tab */ } } };
let without = store.get().filter((w) => w in NEED), again = null;
const switches = () => Object.entries(NEED).map(([w, text]) => {
  const box = el('input', { type: 'checkbox', checked: without.includes(w) });
  box.setAttribute('role', 'switch'); box.dataset.w = w;
  box.addEventListener('change', async () => {
    without = Object.keys(NEED).filter((x) => (x === w ? box.checked : without.includes(x)));
    store.set(without);
    const inResults = $('results').contains(box);
    document.querySelectorAll('.need input').forEach((b) => { b.checked = without.includes(b.dataset.w); });
    sample();
    if (again && !$('results').hidden) { await again(); if (inResults) $('results').querySelector(`[data-w=${w}]`)?.focus({ preventScroll: true }); }
  });
  return el('label', {}, box, text);
});
document.querySelector('[data-need]').append(...switches());

/* Results */
async function show(items, labelText = '', chosen = null, stay = false) {
  again = () => show(items, labelText, chosen, true);
  const { products } = await data;
  const names = items.map((i) => i.name), clues = readClues(labelText);
  const found = identify(names, clues, products), mine = found?.product ?? null;
  const type = chosen ?? mine?.type ?? clues.type ?? guessType(names, products);
  const ranked = rank(names, products, { type, exclude: mine?.id, without }).slice(0, 5);
  const best = ranked[0], strong = best && best.score >= 0.45;
  if (!strong) ranked.length = Math.min(3, ranked.length);
  const doubts = items.filter((i) => !i.sure).length;

  const area = el('textarea', { rows: 7, value: names.join(', '), spellcheck: false });
  area.setAttribute('aria-label', 'Ingredient list');
  const update = el('button', { cls: 'btn', type: 'button', textContent: 'Update matches' });
  update.addEventListener('click', async () => { const { dict } = await data; const next = parseTyped(area.value, dict); if (next.length) show(next, labelText, pick.value || null); });
  const pick = el('select', { id: 'kind' }, el('option', { value: '' }, 'Not sure'), Object.entries(TYPE).map(([v, t]) => el('option', { value: v, selected: v === type }, t[0].toUpperCase() + t.slice(1))));
  pick.addEventListener('change', () => show(items, labelText, pick.value || null));

  const title = mine ? `${mine.brand} ${mine.name}` : clues.brand ? `A ${clues.brand} product` : 'Your product';
  const intro = mine
    ? `Identified from ${found.brandSeen ? 'the brand on the label and ' : ''}its ingredients (${Math.round(found.likeness * 100)}% match).${mine.price ? ` Sells for ${money(mine.price)}${mine.ml ? ` for ${mine.ml} ml` : ''}.` : ''}`
    : clues.brand ? 'The brand is on the label, but this exact product is not in the list yet.' : 'This exact product is not in the list yet, so it could not be named.';
  const lookup = [clues.brand, type && TYPE[type], ...names.filter((n) => !/^(water|glycerin)$/i.test(n)).slice(-4).map((n) => `"${n}"`)].filter(Boolean).join(' ');

  const yours = el('div', { cls: 'yours' },
    el('h2', {}, title), el('p', {}, intro, ' ', mine?.url ? out(mine.url, `See it at ${mine.store}`) : !mine && out(web(lookup), 'Search the web for it')),
    el('details', { open: doubts > names.length * 0.25 },
      el('summary', {}, `${names.length} ingredients${doubts ? `, ${doubts} to check` : ''}`),
      doubts ? el('p', { cls: 'fine' }, 'Underlined names were hard to read. Fix any that are wrong.') : null,
      el('ul', { cls: 'names' }, items.map((i) => el('li', {}, i.sure ? i.name : el('span', { cls: 'doubt' }, i.name)))),
      area, update),
    el('label', { cls: 'kind' }, 'Compare with ', pick));

  const why = [...new Set(best?.missing.filter((r) => r.kind === 'active').map((r) => r.name) ?? [])];
  const hunt = shop(`${type ? TYPE[type] : 'skincare'} ${names.filter((n) => best?.sourceRows.find((r) => r.name === n)?.kind === 'active').slice(0, 4).join(' ')}`);
  const note = !best ? el('div', { cls: 'note' }, el('p', {}, `No ${type ? TYPE[type] : 'product'} in the list is confirmed ${without.map((w) => NEED[w].toLowerCase()).join(' and ')}. Turn a switch off to see more.`)) : !strong && el('div', { cls: 'note' }, el('p', {}, 'None of the products in the list is a real match for this formula. The nearest ones are below, but they share little beyond the basics', why.length ? `, and the first lacks ${why.slice(0, 3).join(', ')}` : '', '. ', out(hunt, 'Search shops for its key ingredients')));
  const cheapAlready = mine?.budget && el('div', { cls: 'note' }, el('p', {}, `This is already a budget product${mine.price ? ` at ${money(mine.price)}` : ''}, so a cheaper match may not exist.`));

  const need = el('fieldset', { cls: 'need' }, el('legend', {}, 'Only show matches that are'), switches());
  $('results').replaceChildren(yours, el('h2', {}, !strong ? 'Nearest formulas' : ranked.every((r) => r.product.budget) ? 'Closest formulas from cheaper brands' : 'Closest formulas'), need, cheapAlready || '', note || '',
    ...ranked.map((r, i) => card(r, mine, i === 0 && strong, type)));
  $('results').hidden = false;
  if (stay) return;
  $('results').focus({ preventScroll: true });
  $('results').scrollIntoView({ block: 'start', behavior: matchMedia('(prefers-reduced-motion: reduce)').matches ? 'auto' : 'smooth' });
}

const short = (p) => `${p.brand.replace(/ \(.*/, '')} ${p.name}`;

// One slab per ingredient. Slabs found in both products are full height.
function strips(r, mineLabel) {
  const strip = (rows, cls) => el('div', { cls: `strip ${cls}` }, rows.map((x) => el('i', { cls: `${x.kind}${x.credit === 1 ? ' both' : ''}`, title: x.name })));
  const box = el('div', { cls: 'strips' }, el('p', {}, mineLabel), strip(r.sourceRows, ''), strip(r.candidateRows, 'under-one'), el('p', {}, short(r.product)));
  const both = r.shared.length;
  box.setAttribute('role', 'img');
  box.setAttribute('aria-label', `${both} of ${r.sourceRows.length} ingredients are in both products.`);
  return box;
}
const legend = () => el('p', { cls: 'key' }, el('span', { cls: 'active' }, 'Key ingredient'), el('span', { cls: 'base' }, 'Base'), el('span', {}, 'Preservatives and texture'), el('span', { cls: 'both' }, 'Tall: in both'));

function card(r, mine, best, type) {
  const p = r.product, pct = Math.round(r.score * 100);
  const a = unitPrice(p), b = unitPrice(mine);
  const saving = a && b ? (a < b * 0.97 ? `${Math.round((1 - a / b) * 100)}% less per ml` : a > b * 1.03 ? 'Costs more per ml' : 'Same price per ml') : null;
  const act = (x) => x.kind === 'active', key = r.shared.filter(act), near = r.similar.filter(act), gone = r.missing.filter(act);
  const other = r.missing.filter((x) => x.kind === 'base');
  const fact = (t, d) => el('div', {}, el('dt', {}, t), el('dd', {}, d));
  const rows = r.sourceRows.map((x) => el('tr', {}, el('td', {}, x.name), x.credit === 1 ? el('td', {}, 'Yes') : x.credit ? el('td', {}, `Similar: ${x.via}`) : el('td', { cls: 'no' }, 'No')));
  return el('article', { cls: best ? 'match best' : 'match' },
    el('div', { cls: 'panel' },
      el('p', { cls: 'score' }, el('b', {}, `${pct}%`), verdict(r.score).toLowerCase()),
      strips(r, mine ? short(mine) : 'Your product'), best && legend()),
    el('div', { cls: 'body' },
      el('div', {}, el('p', { cls: 'brand' }, p.brand), el('h3', {}, p.name),
        type && p.type !== type ? el('p', {}, `This is ${p.type === 'eye' ? 'an' : 'a'} ${TYPE[p.type]}, not ${type === 'eye' ? 'an' : 'a'} ${TYPE[type]}.`) : null),
      el('div', {}, el('p', { cls: 'cost' }, p.price ? `${money(p.price)}${p.ml ? ` for ${p.ml} ml` : ''} ` : 'Price not checked', saving && el('span', { cls: 'save' }, saving)),
        without.length ? el('p', { cls: 'free' }, `Lists no ${without.map((w) => MEANS[w]).join(' or ')}`) : null,
        p.price ? el('p', { cls: 'fine' }, `Checked ${month(p.checked)}`) : null,
        p.from ? el('p', { cls: 'fine' }, `${p.from === 'fda' ? 'From the US label filed with the FDA.' : `Listed by shoppers on Open Beauty Facts, so check the box.${p.us ? '' : ' It may not be sold in the US.'}`}${p.budget === null ? ' We have not checked whether this brand costs less.' : ''}`) : null),
      el('p', { cls: 'actions' }, p.url ? out(p.url, `See it at ${p.store}`, best ? 'btn main' : 'btn') : null, out(shop(short(p)), p.url ? 'Compare shops' : 'Find it in shops', 'btn')),
      el('dl', { cls: 'facts' },
        key.length ? fact('Shares these key ingredients', listed(key)) : null,
        near.length ? fact('Has a related ingredient, not the same one', near.slice(0, 4).map((x) => `${x.via} instead of ${x.name}`).join('; ')) : null,
        gone.length ? fact('Lacks these key ingredients', listed(gone)) : null,
        !gone.length && other.length ? fact('Lacks', listed(other, 4)) : null),
      el('details', {}, el('summary', {}, 'Compare every ingredient'),
        el('div', { cls: 'scroll' }, el('table', {}, el('thead', {}, el('tr', {}, el('th', {}, 'In yours'), el('th', {}, `In ${short(p)}`))), el('tbody', {}, rows))),
        r.extra.length ? el('p', { cls: 'fine', style: 'margin-top:.7rem' }, `Only in ${short(p)}: ${r.extra.map((x) => x.name).join(', ')}.`) : null,
        /^http/.test(p.source) ? el('p', { cls: 'fine' }, out(p.source, 'Where this ingredient list came from')) : null)));
}

// The front page shows one real result, so people know what to expect.
const sample = () => data.then(({ products }) => {
  const mine = products.find((p) => p.id === 'biossance-algae-eye');
  const top = mine && rank(mine.ingredients, products, { type: mine.type, exclude: mine.id, without })[0];
  if (top) $('demo').replaceChildren(card(top, mine, true, mine.type));
}).catch(() => {});
sample();

/* Inputs */
for (const id of ['camera', 'file']) {
  $(id).addEventListener('change', (e) => { const f = e.target.files[0]; e.target.value = ''; openPhoto(f); });
  $(id).addEventListener('click', warmUp);
}
$('again').addEventListener('click', read);
$('turn').addEventListener('click', () => { photo = quarterTurn(photo); box = findText(photo); drawPhoto(); read(); });
$('type-open').addEventListener('click', () => { job++; $('home').hidden = true; $('photo').hidden = true; $('results').hidden = true; $('typed').hidden = false; $('list').focus(); });
$('match').addEventListener('click', async () => {
  const { dict } = await data, items = parseTyped($('list').value, dict);
  if (items.length < 3) return showMessage('Enter at least three ingredients, separated by commas.');
  show(items, $('list').value);
});
addEventListener('dragover', (e) => e.preventDefault());
addEventListener('drop', (e) => { e.preventDefault(); openPhoto([...e.dataTransfer.files].find((f) => f.type.startsWith('image/'))); });
addEventListener('paste', (e) => { const f = [...e.clipboardData.files].find((x) => x.type.startsWith('image/')); if (f) openPhoto(f); });
