/**
 * «Kim kechiktiryapti», «Material: smeta va haqiqat», «Bu oy nima kerak» — o'qish (POST /api/kesh, natija serverda bir marta hisoblanadi).
 * Server javobi shu yerda tekshiriladi: kutilgan ro'yxat massiv bo'lmasa — oddiy xato (bo'sh ro'yxat deb ko'rsatilmaydi).
 */
import { useMemo } from 'react';
import { useQuery } from '@tanstack/react-query';
import { OGIR_QUERY, OGIR_USTUVOR, OgirXato, ogirRpc } from '../lib/og-ir-rpc-navbat';
import type { GrafikXom, KechikishXom, MaterialXom, OyXom } from '../lib/nazorat-2/turlar';
import { oyUlushlari, type OyUlush } from '../lib/nazorat-2/oy';
import type { ArzonHolat } from '../lib/nazorat-2/material';
import { useYopilganNarx } from './t2-taminot-xulosa';
import { keshOl, qayta } from './t2-pul-va-zarar';

const obyektmi = (x: unknown): x is Record<string, unknown> => !!x && typeof x === 'object' && !Array.isArray(x);
const xato = () => new OgirXato('Server javobi kutilgan shaklda emas.', 'SHAKL');

export function kechikishTekshir(x: unknown): KechikishXom {
  if (!obyektmi(x) || x.ok !== true || !obyektmi(x.jami) || !obyektmi(x.normalar) || !Array.isArray(x.kimlar) || !x.kimlar.every((k) => obyektmi(k) && Array.isArray(k.ishlar))) throw xato();
  return x as unknown as KechikishXom;
}
export function materialTekshir(x: unknown): MaterialXom {
  if (!obyektmi(x) || x.ok !== true || !obyektmi(x.qamrov) || !obyektmi(x.royxat)) throw xato();
  for (const k of ['ortiq_olingan', 'ortiq_sarf', 'kam_sarf', 'faktsiz']) { const r = x.royxat[k]; if (!obyektmi(r) || !Array.isArray(r.top)) throw xato(); }
  return x as unknown as MaterialXom;
}
export function grafikTekshir(x: unknown): GrafikXom {
  if (!obyektmi(x) || x.ok !== true || typeof x.bugun !== 'string' || !Array.isArray(x.obyektlar) || typeof x.qolgan_soni !== 'number') throw xato();
  return x as unknown as GrafikXom;
}
export function oyTekshir(x: unknown): OyXom {
  if (!obyektmi(x) || x.ok !== true || !obyektmi(x.material) || !Array.isArray(x.material.top) || !obyektmi(x.ish_haqi) || !obyektmi(x.mashina) || !obyektmi(x.yetkazuvchi_qarz)) throw xato();
  return x as unknown as OyXom;
}

const oqi = <T,>(nom: string, k: number, tekshir: (x: unknown) => T, qosh?: Record<string, unknown>, kalit = '') =>
  ogirRpc(`${nom}:${k}:${kalit}`, async () => tekshir(await keshOl(nom, k, qosh)), { ustuvor: OGIR_USTUVOR.rahbar, ttlMs: 0 });
export const kechikishOl = (k: number) => oqi('t2_kesh_pul_kechikish_v1', k, kechikishTekshir);
export const materialFarqOl = (k: number) => oqi('t2_kesh_pul_material_farq_v1', k, materialTekshir);
/** Server bir chaqiruvda ulgurganini beradi va keshlaydi: qolgani kamayib borar ekan davom etiladi, kamaymasa bori qaytadi (`qolgan_soni` ekranda aytiladi). */
export async function grafiklarOl(k: number): Promise<GrafikXom> {
  let x = await oqi('t2_kesh_pul_grafik_v1', k, grafikTekshir);
  while (x.qolgan_soni > 0) {
    const y = await oqi('t2_kesh_pul_grafik_v1', k, grafikTekshir);
    if (y.qolgan_soni >= x.qolgan_soni) return y;
    x = y;
  }
  return x;
}
export const oyKerakOl = (k: number, u: Pick<OyUlush, 'ulush' | 'kech'>) => oqi('t2_kesh_pul_oy_kerak_v1', k, oyTekshir, { ulush: u.ulush, kech: u.kech }, JSON.stringify([u.ulush, u.kech]));

export function useKechikish(k: number | null) {
  return useQuery({ queryKey: ['pul-kechikish-v1', k], enabled: k != null, ...OGIR_QUERY, retry: qayta, queryFn: () => kechikishOl(k as number) });
}
export function useMaterialFarq(k: number | null) {
  return useQuery({ queryKey: ['pul-material-farq-v1', k], enabled: k != null, ...OGIR_QUERY, retry: qayta, queryFn: () => materialFarqOl(k as number) });
}

/** Arzon yopilgan F-2 qatorlari: Ta'minot nazorati bilan BIR XIL server natijasi va so'rov kaliti — raqam ikki sahifada bir xil, ikki marta o'qilmaydi. */
export function useArzonYopilgan(k: number | null): ArzonHolat {
  const { data, error } = useYopilganNarx(k, null);
  return useMemo<ArzonHolat>(() => (error ? { tur: 'xato' } : !data ? { tur: 'kutilmoqda' } : data.narxBor ? { tur: 'tayyor', d: data } : { tur: 'narx_yoq' }), [data, error]);
}

export function useOyKerak(k: number | null, bugun: string) {
  const g = useQuery({ queryKey: ['pul-grafik-v1', k], enabled: k != null, ...OGIR_QUERY, retry: qayta, queryFn: () => grafiklarOl(k as number) });
  const u = useMemo(() => (g.data ? oyUlushlari(g.data, bugun) : null), [g.data, bugun]);
  const kalit = u ? JSON.stringify([u.ulush, u.kech]) : '';
  const o = useQuery({ queryKey: ['pul-oy-kerak-v1', k, kalit], enabled: k != null && !!u, ...OGIR_QUERY, retry: qayta, queryFn: () => oyKerakOl(k as number, u as OyUlush) });
  return { g, u, o };
}