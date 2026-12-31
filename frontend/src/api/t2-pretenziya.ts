/**
 * Shartnoma pretenziyalari. O'qish: /api/sb `shartnoma_pretenziya_royxat_v1` (shartnoma bo'yicha; shartnomasiz — kompaniyaning ochiqlari), `_ol_v1`, `_manba_v1`.
 * Yozish: /api/sb-yoz `_saqla_v1`, `_holat_v1`, `_dalil_v1` (document.write), `_summa_v1` (financial.write); versiya va operation_id bilan.
 * Aktlarning to'lovi — mavjud `tolov_zanjir_v1` (faqat o'qish, financial.read). Funksiya bazada bo'lmasa — `FUNKSIYA_YOQ`. Hech qanday xat yuborilmaydi.
 */
import { vaqtliOqish } from './vaqtli-fetch';
import { yozAmali, type AktNatija } from './supabase';
import { aktTolovlari, manbaTekshir, royxatTekshir, tafsilTekshir, type AktTolovlar, type DalilTur, type PretenziyaManba, type PretenziyaRoyxat, type PretenziyaTafsil, type Qqs } from '../lib/pretenziya/model';

export type PretenziyaXato = { ok: false; code: string; error: string };
export type PretenziyaNatija<T> = { ok: true; data: T } | PretenziyaXato;

async function oqi<T>(soro: string, kompaniyaId: number, params: Record<string, number | null>, tekshir: (x: unknown) => T | null): Promise<PretenziyaNatija<T>> {
  try {
    const r = await vaqtliOqish('/api/sb', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ soro, kompaniya_id: kompaniyaId, ...params }) });
    const j = await r.json().catch(() => null) as { ok?: boolean; code?: string; error?: string; natija?: { ok?: boolean; code?: string } | null } | null;
    if (!j || j.ok !== true) return { ok: false, code: j?.code ?? 'XATO', error: j?.error ?? 'O‘qib bo‘lmadi' };
    if (j.natija?.ok !== true) return { ok: false, code: j.natija?.code ?? 'SHAKL', error: j.natija?.code ?? 'O‘qib bo‘lmadi' };
    const d = tekshir(j.natija);
    return d == null ? { ok: false, code: 'SHAKL', error: 'Server javobi kutilgan shaklda emas' } : { ok: true, data: d };
  } catch (e) { return { ok: false, code: 'TARMOQ', error: e instanceof Error ? e.message : 'Tarmoq xatosi' }; }
}
/** `shartnomaId: null` — kompaniya bo'yicha javob kutilayotganlar, muddati bo'yicha. */
export const pretenziyalarOl = (kompaniyaId: number, shartnomaId: number | null): Promise<PretenziyaNatija<PretenziyaRoyxat>> =>
  oqi('shartnoma_pretenziya_royxat_v1', kompaniyaId, { shartnoma_id: shartnomaId }, royxatTekshir);
export const pretenziyaOl = (kompaniyaId: number, id: number): Promise<PretenziyaNatija<PretenziyaTafsil>> => oqi('shartnoma_pretenziya_ol_v1', kompaniyaId, { id }, tafsilTekshir);
export const pretenziyaManbaOl = (kompaniyaId: number, p: { shartnomaId?: number | null; obyektId?: number | null }): Promise<PretenziyaNatija<PretenziyaManba>> =>
  oqi('shartnoma_pretenziya_manba_v1', kompaniyaId, { shartnoma_id: p.shartnomaId ?? null, obyekt_id: p.obyektId ?? null }, manbaTekshir);
export const aktTolovlariOl = (kompaniyaId: number, shartnomaId: number): Promise<PretenziyaNatija<AktTolovlar>> =>
  oqi('tolov_zanjir_v1', kompaniyaId, { shartnoma_id: shartnomaId }, (x) => aktTolovlari(x, shartnomaId));

export type PretenziyaYozildi = AktNatija & { code?: string; id?: number; versiya?: number };
export type DalilKalit = { tur: DalilTur; id: number };
export type PretenziyaIsh = () => Promise<PretenziyaYozildi>;
export type DalilOzgarish = { qosh?: DalilKalit[]; olish?: number[]; sabab?: string | null };
/** Karta saqladimi — bo'lim shaklini yopish uchun. */
export type Saqlagich<T> = (p: T) => Promise<boolean>;
export const pretenziyaYarat = (p: { kompaniyaId: number; shartnomaId: number; malumot: Record<string, unknown>; dalillar?: DalilKalit[]; operationId: string }): Promise<PretenziyaYozildi> =>
  yozAmali({ amal: 'shartnoma_pretenziya_saqla_v1', kompaniya_id: p.kompaniyaId, shartnoma_id: p.shartnomaId, malumot: p.malumot, dalillar: p.dalillar ?? null, operation_id: p.operationId });
export const pretenziyaTuzat = (p: { kompaniyaId: number; id: number; versiya: number; malumot: Record<string, unknown>; sabab: string | null; operationId: string }): Promise<PretenziyaYozildi> =>
  yozAmali({ amal: 'shartnoma_pretenziya_saqla_v1', kompaniya_id: p.kompaniyaId, id: p.id, kutilgan_versiya: p.versiya, malumot: p.malumot, sabab: p.sabab, operation_id: p.operationId });
export type HolatAmal = 'topshir' | 'javob' | 'yop' | 'qayta_och' | 'bekor';
export const pretenziyaHolat = (p: { kompaniyaId: number; id: number; versiya: number; amal: HolatAmal; malumot?: Record<string, unknown>; sabab: string | null; operationId: string }): Promise<PretenziyaYozildi> =>
  yozAmali({ amal: 'shartnoma_pretenziya_holat_v1', kompaniya_id: p.kompaniyaId, id: p.id, kutilgan_versiya: p.versiya, holat_amal: p.amal, malumot: p.malumot ?? null, sabab: p.sabab, operation_id: p.operationId });
export const pretenziyaDalil = (p: { kompaniyaId: number; id: number; qosh?: DalilKalit[]; olish?: number[]; sabab?: string | null; operationId: string }): Promise<PretenziyaYozildi> =>
  yozAmali({ amal: 'shartnoma_pretenziya_dalil_v1', kompaniya_id: p.kompaniyaId, id: p.id, qosh: p.qosh ?? null, olish: p.olish ?? null, sabab: p.sabab ?? null, operation_id: p.operationId });
/** `summa: null` — «noma'lum»ga qaytarish (qqs ham null). Summa bor bo'lsa `qqs` majburiy: taxmin qilinmaydi. */
export const pretenziyaSumma = (p: { kompaniyaId: number; id: number; versiya: number; tur: 'talab' | 'qabul'; summa: number | null; qqs: Qqs | null; asos: string | null; sabab: string | null; operationId: string }): Promise<PretenziyaYozildi> =>
  yozAmali({ amal: 'shartnoma_pretenziya_summa_v1', kompaniya_id: p.kompaniyaId, id: p.id, kutilgan_versiya: p.versiya, tur: p.tur, summa: p.summa, qqs: p.qqs, asos: p.asos, sabab: p.sabab, operation_id: p.operationId });
