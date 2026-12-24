import { jadvalModel } from './jadval-model';

self.onmessage = (e: MessageEvent<{ bayt: Uint8Array; mime: string }>) => {
  try { self.postMessage({ ok: true, natija: jadvalModel(e.data.bayt, e.data.mime) }); }
  catch (x) { self.postMessage({ ok: false, xato: x instanceof Error ? x.message : String(x) }); }
};
