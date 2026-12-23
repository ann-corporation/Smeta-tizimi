/**
 * «Pul qayerda qotgan» va «Qaysi obyekt zararda» — o'qish (POST /api/kesh, natija serverda bir marta hisoblanadi).
 * Server javobi shu yerda tekshiriladi: kutilgan ro'yxat massiv bo'lmasa — oddiy xato (bo'sh ro'yxat deb ko'rsatilmaydi).
 */
import { useQuery } from '@tanstack/react-query';
import { vaqtliOqish } from './vaqtli-fetch';
import { ogirYuklashKut } from './ogir-sorov-navbat';
import { OGIR_QUERY, OGIR_TIMEOUT_KOD, OGIR_USTUVOR, OgirXato, ogirRpc, ogirTimeoutmi, ogirXabar } from '../lib/og-ir-rpc-navbat';
import type { QotganXom, ZararXom } from '../lib/pul-va-zarar/turlar';

const obyektmi = (x: unknown): x is Record<string, unknown> => !!x && typeof x === 'object' && !Array.isArray(x);
const SHAKL = 'Server javobi kutilgan shaklda emas.';

export function qotganTekshir(x: unknown): QotganXom {
  if (!obyektmi(x) || x.ok !== true) throw new OgirXato(SHAKL, 'SHAKL');
  for (const [k, r] of [['f2siz', 'top'], ['f3siz', 'top'], ['tolanmagan', 'shartnomalar'], ['material', 'top'], ['avans', 'top']] as const) {
    const b = x[k];
    if (!obyektmi(b) || !Array.isArray(b[r])) throw new OgirXato(SHAKL, 'SHAKL');
  }
  return x as unknown as QotganXom;
}

export function zararTekshir(x: unknown): ZararXom {
  if (!obyektmi(x) || x.ok !== true || !Array.isArray(x.obyektlar)) throw new OgirXato(SHAKL, 'SHAKL');
  for (const o of x.obyektlar) {
    if (!obyektmi(o) || !obyektmi(o.xarajat) || !obyektmi(o.xarajat.kesim) || !Array.isArray(o.xarajat.yetishmaydi) || !obyektmi(o.foyda)
      || !Array.isArray(o.oylar) || !obyektmi(o.narx_tasiri) || !Array.isArray(o.narx_tasiri.top)) throw new OgirXato(SHAKL, 'SHAKL');
  }
  return x as unknown as ZararXom;
}

/** Shu eshikdan «Nazorat 2» ko'rinishlari ham o'qiydi (api/t2-nazorat-2.ts). */
export async function keshOl(rpc: string, kompaniyaId: number, qosh: Record<string, unknown> = {}): Promise<unknown> {
  await ogirYuklashKut();
  let r: Response;
  try {
    r = await vaqtliOqish('/api/kesh', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ rpc, kompaniya_id: kompaniyaId, ...qosh }) });
  } catch (e) { throw new OgirXato(ogirXabar(e, 'Tarmoq xatosi'), ogirTimeoutmi(e) ? OGIR_TIMEOUT_KOD : undefined); }
  if (r.status === 504) throw new OgirXato(ogirXabar({ status: 504 }, ''), OGIR_TIMEOUT_KOD);
  const j = await r.json().catch(() => null) as { ok?: boolean; natija?: unknown; error?: string; code?: string } | null;
  if (!j || j.ok !== true) throw new OgirXato(ogirXabar(j, 'Hisobni o‘qib bo‘lmadi.'), ogirTimeoutmi(j) ? OGIR_TIMEOUT_KOD : r.status === 403 ? 'HTTP_403' : j?.code);
  return j.natija;
}

export const pulQotganOl = (kompaniyaId: number): Promise<QotganXom> =>
  ogirRpc(`pul-qotgan:${kompaniyaId}`, async () => qotganTekshir(await keshOl('t2_kesh_pul_qotgan_v1', kompaniyaId)), { ustuvor: OGIR_USTUVOR.rahbar, ttlMs: 0 });
export const pulZararOl = (kompaniyaId: number): Promise<ZararXom> =>
  ogirRpc(`pul-zarar:${kompaniyaId}`, async () => zararTekshir(await keshOl('t2_kesh_pul_zarar_v1', kompaniyaId)), { ustuvor: OGIR_USTUVOR.rahbar, ttlMs: 0 });

const DOIMIY = ['FUNKSIYA_YOQ', 'HTTP_403', 'SHAKL'];
export const qayta = (n: number, e: unknown) => !(e instanceof OgirXato && DOIMIY.includes(e.code ?? '')) && OGIR_QUERY.retry(n, e);

export function usePulQotgan(kompaniyaId: number | null) {
  return useQuery({ queryKey: ['pul-qotgan-v1', kompaniyaId], enabled: kompaniyaId != null, ...OGIR_QUERY, retry: qayta, queryFn: () => pulQotganOl(kompaniyaId as number) });
}
export function usePulZarar(kompaniyaId: number | null) {
  return useQuery({ queryKey: ['pul-zarar-v1', kompaniyaId], enabled: kompaniyaId != null, ...OGIR_QUERY, retry: qayta, queryFn: () => pulZararOl(kompaniyaId as number) });
}
