import { jadvalModel } from './jadval-model';

self.onmessage = async (e: MessageEvent<{ bayt: Uint8Array; mime: string }>) => {
  try { self.postMessage({ ok: true, natija: await jadvalModel(e.data.bayt, e.data.mime) }); }
  catch (x) { self.postMessage({ ok: false, xato: x instanceof Error ? x.message : String(x) }); }
};
