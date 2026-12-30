// Parses a share of the lists on its own thread. Used by import-obf.mjs.
import { parentPort, workerData } from 'node:worker_threads';
import { makeDictionary, parseTyped } from '../js/parse.js';
const dict = makeDictionary(workerData.names);
parentPort.postMessage(workerData.texts.map((t) => parseTyped(t, dict).map((x) => [x.name, x.known])));
