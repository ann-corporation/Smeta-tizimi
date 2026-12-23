/**
 * «Narx va tannarx» — o'qish (POST /api/kesh, natija serverda bir marta hisoblanadi; docs/REAL_TANNARX.md).
 * Server javobi shu yerda tekshiriladi: kutilgan ro'yxat massiv bo'lmasa — oddiy xato (bo'sh ro'yxat deb ko'rsatilmaydi).
 */
import { useQuery } from '@tanstack/react-query';
import { OGIR_QUERY, OGIR_USTUVOR, OgirXato, ogirRpc } from '../lib/og-ir-rpc-navbat';
import { narxTarixiTekshir, tannarxObyektTekshir, tannarxTekshir } from '../lib/real-tannarx/tekshir';
import type { NarxTarixiXom, TannarxObyektXom, TannarxXom } from '../lib/real-tannarx/turlar';
import { keshOl, qayta } from './t2-pul-va-zarar';

const kerak = <T,>(x: T | null): T => { if (!x) throw new OgirXato('Server javobi kutilgan shaklda emas.', 'SHAKL'); return x; };
const OPT = { ustuvor: OGIR_USTUVOR.rahbar, ttlMs: 0 } as const;
export const tannarxOl = (k: number): Promise<TannarxXom> => ogirRpc(`tannarx:${k}`, async () => kerak(tannarxTekshir(await keshOl('t2_kesh_pul_tannarx_v1', k))), OPT);
export const tannarxObyektOl = (k: number, o: number): Promise<TannarxObyektXom> => ogirRpc(`tannarx-obyekt:${k}:${o}`, async () => kerak(tannarxObyektTekshir(await keshOl('t2_kesh_pul_tannarx_obyekt_v1', k, { obyekt_id: o }))), OPT);
export const narxTarixiOl = (k: number): Promise<NarxTarixiXom> => ogirRpc(`narx-tarixi:${k}`, async () => kerak(narxTarixiTekshir(await keshOl('t2_kesh_pul_narx_tarixi_v1', k))), OPT);

export const useTannarx = (k: number | null) => useQuery({ queryKey: ['pul-tannarx-v1', k], enabled: k != null, ...OGIR_QUERY, retry: qayta, queryFn: () => tannarxOl(k as number) });
export const useTannarxObyekt = (k: number | null, o: number | null) => useQuery({ queryKey: ['pul-tannarx-obyekt-v1', k, o], enabled: k != null && o != null, ...OGIR_QUERY, retry: qayta, queryFn: () => tannarxObyektOl(k as number, o as number) });
export const useNarxTarixi = (k: number | null, kerakmi = true) => useQuery({ queryKey: ['pul-narx-tarixi-v1', k], enabled: k != null && kerakmi, ...OGIR_QUERY, retry: qayta, queryFn: () => narxTarixiOl(k as number) });
