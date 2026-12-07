/**
 * Browser-side loader of the experience index: global layer + the signed-in company's own layer from /api/tajriba-indeks.
 * Best effort and silent: when the index is not in R2 yet (or anything fails to verify) matching simply runs without it.
 */
import { kompaktBirlashtir, type KompaktMisol } from './tajriba-indeks';
import { manifestOqi, paketOch } from './tajriba-paket';
import { TajribaIndeks } from './tajriba-qidir';
import type { UzRu } from './tajriba-uzru';

type Fetcher = (url: string, signal: AbortSignal) => Promise<Response>;
const defFetch: Fetcher = (u, signal) => fetch(u, { credentials: 'same-origin', signal });
const FIRST_MATCH_WAIT_MS = 250;

async function qatlamOl(f: Fetcher, kompaniyaId: number | null, signal: AbortSignal) {
  const q = (file: string) => `/api/tajriba-indeks?f=${encodeURIComponent(file)}${kompaniyaId != null ? `&kompaniya_id=${kompaniyaId}` : ''}`;
  const ol = async (file: string): Promise<Uint8Array | null> => {
    try { const r = await f(q(file), signal); return r.ok ? new Uint8Array(await r.arrayBuffer()) : null; } catch { return null; }
  };
  const mb = await ol('manifest.json.gz');
  const manifest = mb ? manifestOqi(mb) : null;
  const scopeMatches = kompaniyaId == null ? manifest?.qatlam === 'global' && manifest.kompaniya == null
    : manifest?.qatlam === 'kompaniya' && manifest.kompaniya === kompaniyaId;
  return manifest && scopeMatches ? paketOch(manifest, ol) : null;
}

type Qatlam = Awaited<ReturnType<typeof qatlamOl>>;

/** Scope one load to its owning matcher. A verified layer is usable while the other is still loading. */
export function tajribaYukla(kompaniyaId: number, f: Fetcher = defFetch) {
  const signal = AbortSignal.timeout(8000);
  let global: Qatlam = null;
  let company: Qatlam = null;
  let index: TajribaIndeks | null = null;
  const yangila = () => {
    const g = global;
    const c = company;
    const misollar: KompaktMisol[] = g && c ? kompaktBirlashtir(g.misollar, c.misollar) : (c ?? g)!.misollar;
    const uzru: UzRu | null = c?.uzru && g?.uzru ? { v: 1, juftlar: [...c.uzru.juftlar, ...g.uzru.juftlar] } : (c?.uzru ?? g?.uzru ?? null);
    index = new TajribaIndeks(misollar, uzru);
  };
  let companySettled = false;
  const companyLoad = qatlamOl(f, kompaniyaId, signal).then(layer => {
    if (layer) { company = layer; yangila(); }
  }).catch(() => undefined).finally(() => { companySettled = true; });
  void qatlamOl(f, null, signal).then(layer => {
    if (layer) { global = layer; yangila(); }
  }).catch(() => undefined);
  // Spend this wait at most once per matcher. Later requests get whichever layer is ready.
  let firstWait: Promise<void> | undefined;
  return {
    kut: async () => {
      if (companySettled) return index;
      firstWait ??= (async () => {
        let timer: ReturnType<typeof setTimeout> | undefined;
        try {
          await Promise.race([companyLoad, new Promise<void>(resolve => { timer = setTimeout(resolve, FIRST_MATCH_WAIT_MS); })]);
        } finally { if (timer !== undefined) clearTimeout(timer); }
      })();
      await firstWait;
      return index;
    },
  };
}
