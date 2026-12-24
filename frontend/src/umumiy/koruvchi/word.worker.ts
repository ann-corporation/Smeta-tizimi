import { wordModel } from './word-model';

self.onmessage = (e: MessageEvent<{ bayt: Uint8Array }>) => {
  try { self.postMessage({ ok: true, natija: wordModel(e.data.bayt) }); }
  catch (x) { self.postMessage({ ok: false, xato: x instanceof Error ? x.message : String(x) }); }
};
