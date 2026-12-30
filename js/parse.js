// Turns raw label text into a clean ingredient list. Pure functions.
import { key } from './match.js';

const bigrams = (s) => { const m = new Map(); for (let i = 0; i < s.length - 1; i++) { const g = s.slice(i, i + 2); m.set(g, (m.get(g) ?? 0) + 1); } return m; };

function distance(a, b, limit) {
  if (Math.abs(a.length - b.length) > limit) return limit + 1;
  let prev = Array.from({ length: b.length + 1 }, (_, i) => i);
  for (let i = 1; i <= a.length; i++) {
    const cur = [i]; let low = i;
    for (let j = 1; j <= b.length; j++) {
      cur[j] = Math.min(prev[j] + 1, cur[j - 1] + 1, prev[j - 1] + (a[i - 1] === b[j - 1] ? 0 : 1));
      low = Math.min(low, cur[j]);
    }
    if (low > limit) return limit + 1;
    prev = cur;
  }
  return prev[b.length];
}

// names: every ingredient name we know.
export function makeDictionary(names) {
  const entries = [...new Map(names.map((n) => [key(n), n])).entries()]
    .filter(([k]) => k.length > 1).map(([k, name]) => ({ k, name, g: bigrams(k) }));
  const sizes = new Map();
  for (const e of entries) sizes.set(e.k.length, [...(sizes.get(e.k.length) ?? []), e]);
  const exact = new Map(entries.map((e) => [e.k, e.name]));
  const digits = (s) => s.replace(/\D/g, '');
  const cache = new Map();

  function lookup(raw) {
    if (/(^|[\s\/(])(aqua|water|eau)([\s\/').]|$)/i.test(raw) && key(raw).length < 15 && !/[a-z]{3,} (leaf|flower|fruit) /i.test(raw)) return { name: 'Water', sure: true };
    // Letters read in place of a final digit: "Tripeptide-S" is Tripeptide-5.
    const k = key(raw.replace(/-[S§]$/i, '-5').replace(/-[Il!|]$/, '-1').replace(/-[I!|l](?=\s)/g, '-1'));
    if (k.length < 2) return null;
    if (exact.has(k)) return { name: exact.get(k), sure: true };
    if (cache.has(k)) return cache.get(k);
    let hit = null;
    if (k.length >= 5) {
      const limit = Math.floor(k.length * 0.26), g = bigrams(k);
      let best = limit + 1, tie = false;
      for (let n = k.length - limit; n <= k.length + limit; n++) for (const e of sizes.get(n) ?? []) {
        let common = 0;
        for (const [x, c] of g) common += Math.min(c, e.g.get(x) ?? 0);
        if (common * 2 < (k.length + e.k.length - 2) * 0.42) continue;
        const d = distance(k, e.k, limit);
        if (d < best) { best = d; hit = { name: e.name, sure: d <= Math.max(1, k.length * 0.12), k: e.k }; tie = false; } else if (d === best && hit) tie = true;
      }
      // Numbers separate real ingredients (Polysorbate 20 / 80): never guess them.
      if (hit && (tie || (digits(k) && digits(hit.k) && digits(k) !== digits(hit.k)))) hit.sure = false;
    }
    cache.set(k, hit);
    return hit;
  }
  return { lookup, size: entries.length };
}

const START = /[il1|]ngr[eéè]d[il1]?[eéè]n[tf]s?\s*(?:[\/|]\s*[il1]ngr[eéè]d[il1]?[eéè]n[tf]s?)?\s*[:.;]?|\bINCI\b\s*:?|composition\s*:/i;
const STOP = /\bcaution\b|\bwarnings?\b|\battention\b|\bavertissement|made in\b|fabriqu[eé]|\bdist\.?\s*(by|:)|distributed by|(?:^|[\n.;])\s*\*+\s*:?\s*[a-z]|\*+\s*:?\s*(?:organic|certified|from|plant|natural|sugarcane|upcycled|ingredient|issu|produit|biolog|aus)|\bEN\s*:|\bFR\s*:|\b\w+\.com\b|external use|usage externe|directions\s*:|how to use|avoid eye|patent info|crema (contorno|de ojos|para)|augencreme|\bnet wt|©/i;

const tidy = (t) => t.replace(/^[\s.,;:*•·+"'“”‘’|_~\-=]+|[\s.,;:*•·+"'“”‘’|_~\-=]+$/g, '').replace(/\s+/g, ' ');
const titled = (s) => (s === s.toUpperCase() ? s.toLowerCase().replace(/(^|[\s\/\-(])([a-z])/g, (_, a, b) => a + b.toUpperCase()) : s);

export function parseLabel(text, dict) {
  let t = text.replace(/[|\\]/g, (c) => (c === '\\' ? '/' : c)).replace(/[‐‑–—]/g, '-');
  const start = t.match(START);
  if (start) t = t.slice(start.index + start[0].length);
  t = t.replace(/([A-Za-z])-\s*\n\s*(?=[A-Za-z])/g, (m, a, i, all) => {
    // "TRIPEP-\nTIDE" is one word; "Coco-\nGlucoside" keeps its hyphen. key() ignores hyphens either way.
    return a + (/[A-Z][a-z]/.test(all.slice(i + m.length, i + m.length + 2)) ? '-' : '');
  });
  // Many labels mark names with a star ("SEED OIL*, SQUALANE*"). The comma after it is easy to
  // misread, so a mark stuck to the end of a name counts as a comma, not as the start of a footnote.
  t = t.replace(/([A-Za-z)\d])[*®†‡§°^¹²³]+[ \t]*["'’]?(?=[,\s]|[A-Za-z(]|$)/g, '$1, ');
  const stop = t.match(STOP);
  if (stop && stop.index > 15) t = t.slice(0, stop.index);
  t = t.replace(/\s*\n\s*/g, ' ').replace(/\b1\s*[.,]?\s*2\s*-?\s*(?=hexanediol)/gi, '1;2-');
  // Commas get misread as full stops, so split on both, but not inside numbers.
  const parts = t.split(/,(?!\d)|[•·]|\.(?=\s|$)|;(?!\d)/).map((p) => tidy(p.replace('1;2-', '1,2-'))).filter((p) => key(p).length > 1);

  const items = [];
  const push = (raw, hit) => items.push({ name: hit ? hit.name : titled(raw), raw, known: !!hit, sure: !!hit?.sure });
  for (const raw of parts) {
    const whole = dict.lookup(raw);
    if (whole) { push(raw, whole); continue; }
    // A lost comma glues neighbours together: look for a split into known names.
    const words = raw.split(' ');
    let pieces = null;
    if (words.length > 1 && words.length < 16) pieces = splitKnown(words, dict);
    if (pieces) pieces.forEach(([r, h]) => push(r, h)); else push(raw, null);
  }
  // Drop unreadable text after the last ingredient we recognise.
  const last = items.findLastIndex((x) => x.known);
  const kept = items.filter((x, i) => x.known || (i < last && x.raw.length < 90 && /[a-z]{3}/i.test(x.raw)) || (last < 0 && x.raw.length < 60));
  const seen = new Set();
  return kept.filter((x) => { const k = key(x.name); if (seen.has(k)) return false; seen.add(k); return true; });
}

// Best way to cut words into known names, allowing some leftovers.
function splitKnown(words, dict) {
  const n = words.length, best = Array(n + 1).fill(null);
  best[0] = { cost: 0, cuts: [] };
  for (let i = 0; i < n; i++) {
    if (!best[i]) continue;
    for (let j = i + 1; j <= Math.min(n, i + 6); j++) {
      const raw = tidy(words.slice(i, j).join(' '));
      const hit = dict.lookup(raw);
      const ok = hit && (hit.sure || raw.length > 9);
      if (!ok && j > i + 1) continue;
      const cost = best[i].cost + (ok ? 0.2 + (hit.sure ? 0 : 0.3) : 1);
      if (!best[j] || cost < best[j].cost) best[j] = { cost, cuts: [...best[i].cuts, [raw, ok ? hit : null]] };
    }
  }
  const hits = best[n].cuts.filter(([, h]) => h);
  const letters = hits.reduce((s, [r]) => s + r.length, 0);
  if (!hits.length || letters < words.join(' ').length * 0.45) return null;
  return hits;
}

// Typed or pasted lists: commas and new lines both separate.
export const parseTyped = (text, dict) => parseLabel(text.includes(',') ? text : text.replace(/\n+/g, ', '), dict);
