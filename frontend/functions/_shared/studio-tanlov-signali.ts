import { rpcData, type AgentRpcEnv } from './agent-rpc';

/** Sends bounded counters to the existing improvement workflow. No search text or IDs of catalogue rows. */
export function studioTanlovSignali(
  env: AgentRpcEnv, actor: number, company: number,
  stats: { total: number; matched: number; elapsedMs: number; invalidModel?: boolean },
) {
  const untied = stats.total - stats.matched;
  const duration = stats.elapsedMs < 5000 ? 't0' : stats.elapsedMs < 30000 ? 't1' : 't2';
  const metric = (h: 'boshlandi' | 'tugadi' | 'xato', k: string, n: number) =>
    ({ s: 'smeta-studio', a: 'ish-tanlash', h, k, n, o: 0 });
  const qatorlar = [
    metric('boshlandi', '', stats.total),
    metric('tugadi', duration, stats.matched),
    metric('xato', stats.invalidModel ? 'MODEL_FORMAT' : 'NO_COMPATIBLE_MATCH', untied),
  ].filter(row => row.n > 0);
  return rpcData(env, 't2_osuvchi_yoz_v1', {
    p_actor_id: actor, p_kompaniya_id: company, p_operation_id: crypto.randomUUID(),
    p_amal: 'friksiya_yubor', p_yuk: { qatorlar },
  }, AbortSignal.timeout(1200)).catch(() => null);
}
