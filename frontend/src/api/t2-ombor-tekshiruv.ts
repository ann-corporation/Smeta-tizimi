/**
 * Saqlashdan oldingi tekshiruv o'qishlari: shu raqamli hujjat (t2_sklad_harakat, `/api/sb`) va kompaniya chegaralari
 * (kompaniya sozlamasi 'taminot.narx_chegara', migratsiya 20270302160000). O'qib bo'lmasa — null (jim «toza» emas).
 */
import { sbOqi } from './supabase';
import { kompaniyaSozlamaOl, kompaniyaSozlamaYoz } from './kompaniya-sozlama-yuklovchi';
import { chegaraOqi, type Chegara, type HujjatQatoriSf } from '../lib/ombor-prixod/tekshiruv';

export const SF_USTUNLAR = 'id,sana,nomi,postavshik,holat,manba,operatsiya,c11_sf_tasdiq,c11_storno_of_id,c11_juft_id,birligi,obyomi,narx,izoh';

export async function hujjatQatorlariOl(kompaniyaId: number, raqam: string): Promise<HujjatQatoriSf[] | null> {
  const x = encodeURIComponent(raqam.trim());
  const javoblar = await Promise.all([`c11_sf_tasdiq=ilike.${x}*`, `izoh=ilike.*${encodeURIComponent('№')}*${x}*`].map((f) => sbOqi<HujjatQatoriSf>({
    jadval: 't2_sklad_harakat', filtr: `kompaniya_id=eq.${kompaniyaId}&${f}`, ustunlar: SF_USTUNLAR, tartib: 'id.desc', limit: 200,
  })));
  if (!javoblar.every((r) => r.ok && Array.isArray(r.qatorlar))) return null;
  return [...new Map(javoblar.flatMap((r) => r.qatorlar ?? []).map((q) => [q.id, q])).values()];
}

export type ChegaraHolat = Chegara & { yozishMumkin: boolean };

export async function chegaraOl(kompaniyaId: number): Promise<ChegaraHolat> {
  const s = await kompaniyaSozlamaOl(kompaniyaId);
  const soz = s.sozlamalar as Partial<Record<string, { qiymat?: unknown }>>;
  return { ...chegaraOqi(soz['taminot.narx_chegara']?.qiymat), yozishMumkin: s.yozish_mumkin };
}

export const chegaraSaqla = (kompaniyaId: number, c: Chegara) => kompaniyaSozlamaYoz({
  kompaniya_id: kompaniyaId, kalit: 'taminot.narx_chegara',
  qiymat: c.narxFoiz == null && c.miqdorFoiz == null ? null : { ...(c.narxFoiz != null ? { narx_foiz: c.narxFoiz } : {}), ...(c.miqdorFoiz != null ? { miqdor_foiz: c.miqdorFoiz } : {}) },
});
