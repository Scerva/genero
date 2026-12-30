// Finds the block of small print in a photo and flattens it for text reading.

const canvas = (w, h) => Object.assign(document.createElement('canvas'), { width: Math.round(w), height: Math.round(h) });

export async function loadPhoto(file) {
  const bmp = await createImageBitmap(file, { imageOrientation: 'from-image' });
  const s = Math.min(1, 4000 / Math.max(bmp.width, bmp.height));
  const c = canvas(bmp.width * s, bmp.height * s);
  c.getContext('2d').drawImage(bmp, 0, 0, c.width, c.height);
  bmp.close();
  return c;
}

export function quarterTurn(src) {
  const c = canvas(src.height, src.width), x = c.getContext('2d');
  x.translate(c.width, 0); x.rotate(Math.PI / 2); x.drawImage(src, 0, 0);
  return c;
}

function grey(c) {
  const { data } = c.getContext('2d', { willReadFrequently: true }).getImageData(0, 0, c.width, c.height);
  const g = new Float32Array(c.width * c.height);
  for (let i = 0; i < g.length; i++) g[i] = 0.3 * data[i * 4] + 0.59 * data[i * 4 + 1] + 0.11 * data[i * 4 + 2];
  return g;
}

// Mean over a (2rx+1)x(2ry+1) window, via a summed-area table.
function boxMean(g, w, h, rx, ry) {
  const S = new Float64Array((w + 1) * (h + 1)), out = new Float32Array(w * h);
  for (let y = 0; y < h; y++) { let row = 0; for (let x = 0; x < w; x++) { row += g[y * w + x]; S[(y + 1) * (w + 1) + x + 1] = S[y * (w + 1) + x + 1] + row; } }
  for (let y = 0; y < h; y++) {
    const a = Math.max(0, y - ry), b = Math.min(h, y + ry + 1);
    for (let x = 0; x < w; x++) {
      const l = Math.max(0, x - rx), r = Math.min(w, x + rx + 1);
      out[y * w + x] = (S[b * (w + 1) + r] - S[a * (w + 1) + r] - S[b * (w + 1) + l] + S[a * (w + 1) + l]) / ((b - a) * (r - l));
    }
  }
  return out;
}

// Small print = many light/dark flips packed together. Returns {x,y,w,h} as fractions.
export function findText(photo) {
  const s = 1000 / Math.max(photo.width, photo.height), c = canvas(photo.width * s, photo.height * s);
  c.getContext('2d').drawImage(photo, 0, 0, c.width, c.height);
  const w = c.width, h = c.height, g = grey(c), flips = new Float32Array(w * h);
  for (let y = 0; y < h; y++) for (let x = 2; x < w - 2; x++) {
    const i = y * w + x;
    // A thin stroke differs from BOTH sides; a box edge or shadow does not.
    const d = Math.min(g[i - 2] - g[i], g[i + 2] - g[i]);
    const u = Math.min(g[i] - g[i - 2], g[i] - g[i + 2]);
    if (Math.max(d, u) > 9) flips[i] = 1;
  }
  const dense = boxMean(flips, w, h, 11, 5), on = new Uint8Array(w * h);
  for (let i = 0; i < on.length; i++) on[i] = dense[i] > 0.13 ? 1 : 0;
  const seen = new Uint8Array(w * h), stack = [];
  let best = null;
  for (let i = 0; i < on.length; i++) {
    if (!on[i] || seen[i]) continue;
    let n = 0, x0 = w, x1 = 0, y0 = h, y1 = 0;
    stack.push(i); seen[i] = 1;
    while (stack.length) {
      const p = stack.pop(), x = p % w, y = (p / w) | 0;
      n += dense[p]; x0 = Math.min(x0, x); x1 = Math.max(x1, x); y0 = Math.min(y0, y); y1 = Math.max(y1, y);
      for (const q of [x > 0 && p - 1, x < w - 1 && p + 1, y > 0 && p - w, y < h - 1 && p + w]) if (q !== false && on[q] && !seen[q]) { seen[q] = 1; stack.push(q); }
    }
    if (!best || n > best.n) best = { n, x0, x1, y0, y1 };
  }
  if (!best || best.n < 150) return { x: 0.05, y: 0.05, w: 0.9, h: 0.9, found: false };
  const px = 25, py = 14, x = Math.max(0, best.x0 - px), y = Math.max(0, best.y0 - py);
  return { x: x / w, y: y / h, w: (Math.min(w, best.x1 + px) - x) / w, h: (Math.min(h, best.y1 + py) - y) / h, found: true };
}

const rowSums = (g, w, h, x0, x1, slope) => {
  const out = new Float32Array(h), mid = (x0 + x1) / 2;
  for (let x = x0; x < x1; x += 2) { const off = Math.round((x - mid) * slope); for (let y = 0; y < h; y++) { const yy = y + off; if (yy >= 0 && yy < h) out[y] += g[yy * w + x]; } }
  return out;
};
const crispness = (p) => { let s = 0; for (let i = 1; i < p.length; i++) s += (p[i] - p[i - 1]) ** 2; return s; };

// Straightens the lines and evens out the light. Returns a canvas ready to read.
export function flatten(photo, box) {
  const sx = box.x * photo.width, sy = box.y * photo.height, sw = box.w * photo.width, sh = box.h * photo.height;
  const scale = Math.min(3, Math.max(1, 3000 / sw), Math.sqrt(9e6 / (sw * sh)));
  const pad = 30, c = canvas(sw * scale + pad * 2, sh * scale + pad * 2), x = c.getContext('2d', { willReadFrequently: true });
  x.imageSmoothingQuality = 'high';
  x.fillStyle = '#ccc'; x.fillRect(0, 0, c.width, c.height);
  x.drawImage(photo, sx, sy, sw, sh, pad, pad, sw * scale, sh * scale);
  const w = c.width, h = c.height, g = grey(c);

  // Ink = darker than its surroundings (or lighter, for white-on-dark labels).
  const r = Math.round(Math.max(18, w / 70)), bg = boxMean(g, w, h, r, r), ink = new Float32Array(w * h);
  let dark = 0, light = 0;
  for (let i = 0; i < g.length; i++) { const d = bg[i] - g[i]; if (d > 25) dark++; else if (d < -25) light++; }
  const sign = light > dark * 1.6 ? -1 : 1;
  for (let i = 0; i < g.length; i++) ink[i] = Math.max(0, sign * (bg[i] - g[i]));

  // Measure slope and slip per vertical strip, so curved or angled boxes straighten too.
  const sm = 0.5, W = Math.round(w * sm), H = Math.round(h * sm), small = new Float32Array(W * H);
  for (let yy = 0; yy < H; yy++) for (let xx = 0; xx < W; xx++) small[yy * W + xx] = ink[Math.floor(yy / sm) * w + Math.floor(xx / sm)];
  // Only thin strokes may vote on the slope; box edges and fingers must not.
  const reach = Math.max(3, Math.round(scale * 1.5)), raw = small.slice();
  for (let i = 0; i < small.length; i++) small[i] = Math.min(40, Math.max(0, raw[i] - Math.max(raw[i - reach] ?? 0, raw[i + reach] ?? 0)));
  let slope = 0, top = -1;
  for (let a = -0.22; a <= 0.2201; a += 0.01) { const v = crispness(rowSums(small, W, H, 0, W, a)); if (v > top) { top = v; slope = a; } }
  for (let a = slope - 0.009, s0 = slope; a <= s0 + 0.0091; a += 0.0015) { const v = crispness(rowSums(small, W, H, 0, W, a)); if (v > top) { top = v; slope = a; } }

  const N = 14, strips = [], half = W / N;
  for (let i = 0; i < N; i++) strips.push(rowSums(small, W, H, Math.round(Math.max(0, (i - 0.25) * half)), Math.round(Math.min(W, (i + 1.25) * half)), slope));
  // rowSums is centred on each strip, so add the global slope back per strip.
  const centre = (i) => (Math.max(0, (i - 0.25) * half) + Math.min(W, (i + 1.25) * half)) / 2;
  const slip = [0];
  for (let i = 1; i < N; i++) {
    const base = slope * (centre(i) - centre(i - 1));
    let bestV = -1, bestD = 0;
    for (let d = -5; d <= 5; d++) {
      const off = Math.round(base) + d; let v = 0;
      for (let y = 6; y < H - 6; y++) { const yy = y + off; if (yy >= 0 && yy < H) v += strips[i - 1][y] * strips[i][yy]; }
      v *= 1 - Math.abs(off - base) * 0.012;
      if (v > bestV) { bestV = v; bestD = off; }
    }
    slip.push(slip[i - 1] + bestD);
  }
  // Fit a gentle curve through the slips so one bad strip cannot bend the page.
  const xs = slip.map((_, i) => centre(i) / W - 0.5), curve = quadratic(xs, slip);

  const out = canvas(w, h), ox = out.getContext('2d'), img = ox.createImageData(w, h), k = Math.max(20, percentile(ink, 0.985));
  const mid = curve(0);
  for (let xx = 0; xx < w; xx++) {
    const off = (curve(xx / w - 0.5) - mid) / sm;
    for (let y = 0; y < h; y++) {
      const f = y + off, y0 = Math.floor(f), t = f - y0;
      let v = 0;
      if (y0 >= 0 && y0 + 1 < h) v = ink[y0 * w + xx] * (1 - t) + ink[(y0 + 1) * w + xx] * t;
      const p = 255 - Math.min(255, (v / k) * 235), i = (y * w + xx) * 4;
      img.data[i] = img.data[i + 1] = img.data[i + 2] = p; img.data[i + 3] = 255;
    }
  }
  ox.putImageData(img, 0, 0);
  return out;
}

function percentile(a, p) { const s = []; for (let i = 0; i < a.length; i += 37) s.push(a[i]); s.sort((x, y) => x - y); return s[Math.floor(s.length * p)]; }

function quadratic(xs, ys) {
  const M = [[0, 0, 0, 0], [0, 0, 0, 0], [0, 0, 0, 0]];
  xs.forEach((x, n) => { const p = [1, x, x * x]; for (let i = 0; i < 3; i++) { for (let j = 0; j < 3; j++) M[i][j] += p[i] * p[j]; M[i][3] += p[i] * ys[n]; } });
  for (let i = 0; i < 3; i++) for (let j = 0; j < 3; j++) if (i !== j) { const f = M[j][i] / M[i][i]; for (let q = 0; q < 4; q++) M[j][q] -= f * M[i][q]; }
  const [a, b, c] = M.map((r, i) => r[3] / r[i]);
  return (x) => a + b * x + c * x * x;
}
