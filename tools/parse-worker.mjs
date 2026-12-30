// Parses a share of the lists on its own thread. Used by import-obf.mjs.
import { parentPort, workerData } from 'node:worker_threads';
import { AVOID } from '../js/match.js';
import { makeDictionary, parseTyped } from '../js/parse.js';
// A corrected spelling must not swallow an alcohol or a scent.
const hides = (x) => Object.values(AVOID).some((bad) => bad(x.raw) && !bad(x.name));
const dict = makeDictionary(workerData.names);
parentPort.postMessage(workerData.texts.map((t) => parseTyped(t, dict).map((x) => [x.name, x.known, x.known && (x.sure || !hides(x))])));
