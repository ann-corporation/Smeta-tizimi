import { useMemo } from 'react';
import { hrTaqsimOl, type HrTaqsim } from '../../api/t2-hr';
import { eskirganUlushlar, oyUlushlari, serverUlushlari } from '../../lib/hr/zanjir';
import { useHrYukla } from './yukla';

/** Oydagi naryad ulushlari: serverdagi yozuvdan. `null` ro'yxat - server hali yangilanmagan (eski, shu qurilmadagi yozuv ishlatiladi). O'qilmasa - xato aytiladi, eski son ko'rsatilmaydi. */
export function useNaryadUlush(kid: number, oy: string): { ulushlar: Map<number, number>; eskirgan: Set<number>; xato: boolean } {
  const r = useHrYukla<{ ok: true; taqsimlar: HrTaqsim[] | null }>(async () => {
    const x = await hrTaqsimOl(kid, oy);
    return x.ok === false && (x as { code?: string }).code === 'FUNKSIYA_YOQ' ? { ok: true, taqsimlar: null } : x;
  }, [kid, oy]);
  const ulushlar = useMemo(() => (!r.data ? new Map<number, number>() : r.data.taqsimlar ? serverUlushlari(r.data.taqsimlar, oy) : oyUlushlari(kid, oy)), [r.data, kid, oy]);
  const eskirgan = useMemo(() => eskirganUlushlar(r.data?.taqsimlar ?? [], oy), [r.data, oy]);
  return { ulushlar, eskirgan, xato: !!r.xato };
}
