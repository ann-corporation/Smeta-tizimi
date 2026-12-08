/**
 * NARX-DINAMIKA-F3 — narx indekslari va shartnomaning narx-o'zgarish sharti (yupqa API).
 * O'qish: /api/sb `narx_indeks_royxat_v1`, `shartnoma_narx_shart_royxat_v1`. Yozish: /api/sb-yoz `narx_indeks_yoz_v1`, `narx_indeks_bekor_v1`,
 * `shartnoma_narx_shart_saqla_v1`. Hisob (koeffitsient) — faqat bazada (`_t2_narx_indeks_koef_v1`); bu yerda hisoblanmaydi.
 */
import { vaqtliOqish } from './vaqtli-fetch';
import { yangiOperationId, yozAmali, type AktNatija } from './supabase';
import type { IndeksQator } from '../lib/narx-indeks/indeks-csv';

export type IndeksYozuv = {
  id: number; kat: string; hudud: string; davr: string; davr_tugash: string; baza_davr: string; koef: number;
  manba_tur: 'rasmiy' | 'ichki' | 'boshqa'; manba_matn: string; hujjat_ref: string | null; holat: 'faol' | 'bekor'; versiya: number;
  actor_id: number; yaratildi: string;
};
export type NarxRejim = 'qatiy' | 'indeksli' | 'haqiqiy_xarajat' | 'nomalum';
export type NarxShart = {
  saqlangan: boolean; id?: number; rejim: NarxRejim; baza_sana: string | null; chegara_foiz: number | string | null;
  izoh: string | null; hujjat_ref: string | null; versiya: number; yangilandi?: string;
};
export type ShartKirish = { rejim: NarxRejim; baza_sana?: string; chegara_foiz?: string; izoh?: string; hujjat_ref?: string };

async function oqi<T>(yuk: Record<string, unknown>, xato: string): Promise<{ ok: true; natija: T } | { ok: false; error: string }> {
  try {
    const r = await vaqtliOqish('/api/sb', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(yuk) });
    const j = await r.json() as { ok: boolean; natija?: T & { ok?: boolean; code?: string }; error?: string };
    if (!j.ok || !j.natija) return { ok: false, error: j.error || xato };
    if (j.natija.ok === false) return { ok: false, error: j.natija.code || xato };
    return { ok: true, natija: j.natija };
  } catch (e) { return { ok: false, error: e instanceof Error ? e.message : 'Tarmoq xatosi' }; }
}

export const narxIndekslariOl = (kompaniyaId: number) =>
  oqi<{ qatorlar: IndeksYozuv[] }>({ soro: 'narx_indeks_royxat_v1', kompaniya_id: kompaniyaId }, 'Indekslarni o‘qib bo‘lmadi.');

export const narxIndeksYoz = (kompaniyaId: number, qatorlar: readonly IndeksQator[], operationId: string = yangiOperationId()): Promise<AktNatija & { soni?: number; xatolar?: { qator: number; code: string }[] }> =>
  yozAmali({ amal: 'narx_indeks_yoz_v1', kompaniya_id: kompaniyaId, qatorlar, operation_id: operationId });

export const narxIndeksBekor = (p: { kompaniyaId: number; id: number; versiya: number; operationId?: string }): Promise<AktNatija> =>
  yozAmali({ amal: 'narx_indeks_bekor_v1', kompaniya_id: p.kompaniyaId, id: p.id, kutilgan_versiya: p.versiya, operation_id: p.operationId ?? yangiOperationId() });

export const shartnomaNarxShartOl = (kompaniyaId: number, shartnomaId: number) =>
  oqi<{ shartnoma: { id: number; raqam: string; holat: string }; shart: NarxShart }>(
    { soro: 'shartnoma_narx_shart_royxat_v1', kompaniya_id: kompaniyaId, shartnoma_id: shartnomaId }, 'Narx shartini o‘qib bo‘lmadi.');

export const shartnomaNarxShartSaqla = (p: { kompaniyaId: number; shartnomaId: number; malumot: ShartKirish; versiya: number; operationId?: string }): Promise<AktNatija & { versiya?: number }> =>
  yozAmali({ amal: 'shartnoma_narx_shart_saqla_v1', kompaniya_id: p.kompaniyaId, shartnoma_id: p.shartnomaId, malumot: p.malumot, kutilgan_versiya: p.versiya, operation_id: p.operationId ?? yangiOperationId() });
