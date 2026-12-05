/* Jarvis suhbat konteksti saqlovi (JARVIS-CTX-SAQLASH-20261203): t2_jarvis_ctx RPC'lari. Actor sessiyadan; a'zolik va id'lar bazada tekshiriladi. */
import { rpcData, type AgentRpcEnv } from '../agent-rpc';
import { entitilardanCtx, type CtxEntity, type JarvisCtx } from '../../../src/lib/jarvis/entity-ctx';

const OQISH_TIMEOUT_MS = 1500;
const YOZISH_TIMEOUT_MS = 3000;

/** Saqlangan kontekst. Xato/sekin baza — null (ixtiyoriy kontekst: javobni hech qachon to'smaydi). */
export async function ctxOqi(env: AgentRpcEnv, actor: number, kid: number, suhbatId: string): Promise<JarvisCtx | null> {
  try {
    const r = await rpcData(env, 't2_jarvis_ctx_ol_v1', { p_actor_id: actor, p_kompaniya_id: kid, p_suhbat_id: suhbatId }, AbortSignal.timeout(OQISH_TIMEOUT_MS));
    return r.ok ? entitilardanCtx(r.data.entities) : null;
  } catch { return null; }
}

/** Yozish (waitUntil ichida chaqiriladi): xatolar logga yoziladi, hech qachon otilmaydi. */
export async function ctxYoz(env: AgentRpcEnv, actor: number, kid: number, suhbatId: string, entities: CtxEntity[]): Promise<void> {
  if (!entities.length) return;
  try {
    const r = await rpcData(env, 't2_jarvis_ctx_yoz_v1', { p_actor_id: actor, p_kompaniya_id: kid, p_suhbat_id: suhbatId, p_entities: entities }, AbortSignal.timeout(YOZISH_TIMEOUT_MS));
    if (!r.ok) console.error('jarvis ctx: yozuv rad etildi', String(r.data?.code ?? r.status));
  } catch (e) { console.error('jarvis ctx: yozilmadi', e instanceof Error ? e.message : String(e)); }
}
