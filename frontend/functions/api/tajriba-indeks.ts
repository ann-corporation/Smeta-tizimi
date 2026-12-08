/**
 * GET /api/tajriba-indeks?f=<file>[&kompaniya_id=N] - serves the experience index (R2 normativ/tajriba/v1/) to a signed-in browser.
 *  - global layer: manifest.json.gz, e/sNN.json.gz, uzru.json.gz (k-anonymous: counts only).
 *  - company layer (kompaniya_id): c/<id>/... ONLY for a member of that company (or a superadmin). The private state file (holat.json.gz)
 *    and the nightly cursor file are never served.
 * Bytes are returned opaque (gzip); the client verifies every shard against the manifest sha256.
 */
import { tekshir } from '../_shared/auth';
import { cachedAuthority } from '../_shared/permission-policy';
import { rpcData, type AgentRpcEnv } from '../_shared/agent-rpc';
import { GLOBAL_NASHR_FAYL, gzJson, sha256, TAJRIBA_PREFIX, type GlobalNashr } from '../../src/lib/smeta-ai/tajriba-paket';

type Env = AgentRpcEnv & { SESSIYA_KALIT: string; R2_CANONICAL?: R2Bucket };

const FAYL = /^(?:manifest\.json\.gz|uzru\.json\.gz|e\/s\d{2}\.json\.gz)$/;
const noStore = { 'Cache-Control': 'private, no-store, no-transform' };
const responseHeaders = { ...noStore, 'Content-Type': 'application/octet-stream', 'X-Content-Type-Options': 'nosniff' };
const unavailable = () => Response.json({ ok: false, code: 'TAJRIBA_NOT_FOUND' }, { status: 404, headers: noStore });

export function tajribaKalit(f: string | null, kompaniya: number | null): string | null {
  if (!f || !FAYL.test(f)) return null;
  if (kompaniya == null) return TAJRIBA_PREFIX + f;
  return Number.isSafeInteger(kompaniya) && kompaniya > 0 ? `${TAJRIBA_PREFIX}c/${kompaniya}/${f}` : null;
}

async function globalFayl(env: Env, bucket: R2Bucket, key: string, file: string): Promise<Response> {
  try {
    const publication = await bucket.get(TAJRIBA_PREFIX + GLOBAL_NASHR_FAYL);
    if (!publication) return unavailable();
    const state = gzJson<GlobalNashr>(new Uint8Array(await publication.arrayBuffer()));
    if (state?.v !== 1 || !Array.isArray(state.kompaniyalar) ||
      state.kompaniyalar.some(id => !Number.isSafeInteger(id) || id <= 0)) return unavailable();
    const hash = state.fayllar?.[file];
    if (typeof hash !== 'string' || !/^[a-f0-9]{64}$/.test(hash)) return unavailable();
    const object = await bucket.get(key);
    if (!object) return unavailable();
    const bytes = await object.arrayBuffer();
    if (await sha256(new Uint8Array(bytes)) !== hash) return unavailable();
    if (state.kompaniyalar.length) {
      const r = await rpcData(env, 't2_tajriba_global_hissa_v1', {}, AbortSignal.timeout(1200));
      if (!r.ok || !Array.isArray(r.data)) return unavailable();
      const current = new Set(r.data);
      if (!state.kompaniyalar.every(id => current.has(id))) return unavailable();
    }
    return new Response(bytes, { headers: responseHeaders });
  } catch { return unavailable(); }
}

export const onRequestGet: PagesFunction<Env> = async (ctx) => {
  const sess = await tekshir(ctx.request.headers.get('Cookie'), ctx.env.SESSIYA_KALIT);
  if (!sess) return Response.json({ ok: false, code: 'AUTH_REQUIRED' }, { status: 401 });
  const url = new URL(ctx.request.url);
  if (url.searchParams.getAll('f').length > 1 || url.searchParams.getAll('kompaniya_id').length > 1) return Response.json({ ok: false, code: 'TAJRIBA_PATH_INVALID' }, { status: 400 });
  const kRaw = url.searchParams.get('kompaniya_id');
  const kompaniya = kRaw == null ? null : /^[1-9]\d{0,15}$/.test(kRaw) ? Number(kRaw) : NaN;
  const key = Number.isNaN(kompaniya) ? null : tajribaKalit(url.searchParams.get('f'), kompaniya);
  if (!key) return Response.json({ ok: false, code: 'TAJRIBA_PATH_INVALID' }, { status: 400 });
  const auth = cachedAuthority(ctx) ?? sess;
  if (kompaniya != null && auth.rol !== 'superadmin' && !(auth.kompaniyalar ?? []).some(k => k.kompaniya_id === kompaniya)) {
    return Response.json({ ok: false, code: 'FORBIDDEN' }, { status: 403 });
  }
  const bucket = ctx.env.R2_CANONICAL;
  if (!bucket) return unavailable();
  if (kompaniya == null) return globalFayl(ctx.env, bucket, key, url.searchParams.get('f')!);
  const consent = await rpcData(ctx.env, 't2_tajriba_kompaniya_oqish_v1', { p_kompaniya_id: kompaniya }, AbortSignal.timeout(1200));
  if (!consent.ok || consent.data.natija !== true) return unavailable();
  const obj = await bucket.get(key);
  if (!obj) return unavailable();
  return new Response(obj.body, { headers: responseHeaders });
};
