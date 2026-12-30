// Text reading runs in the browser with Tesseract; photos never leave the device.
import Tesseract from '../vendor/tesseract/tesseract.esm.min.js';

const at = (p) => new URL(`../vendor/tesseract/${p}`, import.meta.url).href;
let onProgress = () => {}, ready;

const start = () => (ready ??= Tesseract.createWorker('eng', 1, {
  workerPath: at('worker.min.js'),
  corePath: at('tesseract-core-simd-lstm.wasm.js'),
  langPath: at('').replace(/\/$/, ''),
  logger: (m) => onProgress(m.status, m.progress ?? 0),
}).then(async (w) => { await w.setParameters({ tessedit_pageseg_mode: '6' }); return w; })
  .catch((e) => { ready = null; throw e; }));

export const warmUp = () => { start().catch(() => {}); };

export async function readText(canvas, progress = () => {}) {
  onProgress = progress;
  const { data } = await (await start()).recognize(canvas);
  return { text: data.text, confidence: data.confidence };
}
