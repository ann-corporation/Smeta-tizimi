/**
 * t2-ekotizim.ts — Ekotizim asosi klienti (egasi 08.12): shaxsiy stol (kompaniyasiz kirish), tomon qidiruvi (#943 qoidasi),
 * hamkor so'rovi va Obyekt umumiy maydon. Shlyuz: mavjud /api/tomon, /api/bitim, /api/shaxsiy-ish-joyi (yangi API yo'q).
 * Ruxsat va maxfiylik serverda (bazada): klient hech narsa hal qilmaydi.
 */
import { tomonOqi, tomonYoz, type TomonJavob } from './t2-tomon';
import { yangiOperationId } from './supabase';

export type QidiruvOdam = { qidiruv_belgi?: string; id: number; ism: string | null; username: string | null; kompaniya_id: number | null; aloqa_holat: 'faol' | 'men_taklif' | 'qarshi_taklif' | 'rad' | null; aloqa_id: number | null };
export type QidiruvTashkilot = { kompaniya_id: number; nom: string; hudud: string | null; stir_holat: string | null; aloqa_holat: QidiruvOdam['aloqa_holat']; aloqa_id: number | null };
export type TomonQidiruv = { odamlar: QidiruvOdam[]; tashkilotlar: QidiruvTashkilot[] };

export const tomonQidir = (kompaniyaId: number, soz: string) => tomonOqi<TomonQidiruv>('tomon_qidir', kompaniyaId, { soz: soz.trim() });
export const hamkorSurash = (kompaniyaId: number, qabulKompaniyaId: number, qidiruvBelgi?: string, izoh?: string) =>
  tomonYoz<{ id: number; holat: string; qayta?: boolean }>('hamkor_surash', kompaniyaId, { qabul_kompaniya_id: qabulKompaniyaId, qidiruv_belgi: qidiruvBelgi ?? null, izoh: izoh || null, operation_id: yangiOperationId() });

export type Munosabat = { kompaniya_id: number; kompaniya_nom: string; sabab: 'egasi' | 'bitim'; rol: string; bitim_id: number | null; bitim_turi: string | null; bitim_nom: string | null };
export type UmumiyObyekt = { obyekt_id: number; nom: string; tur: string | null; hudud: string | null; manzil: string | null; holat: string | null; bosqich: string; boshqaruvchi: string | null; eng_kuchli: string; munosabatlar: Munosabat[] };

export type ShaxsiyStol = {
  shaxsiy: { kompaniya_id: number; nom: string } | null; shaxsiy_yoq: boolean; kompaniyasiz: boolean; tavsiya_ish_joyi_id: number | null;
  tashkilotlar: { kompaniya_id: number; nom: string; rol: string }[]; kelgan_takliflar: Array<Record<string, unknown>>;
  modullar: Array<{ kod: string; holat?: string; nom?: string }>; yonalishlar: Array<{ yonalish: string }>;
};

/** `massivlar` — sahifa massiv sifatida ishlatadigan maydonlar; yo'q bo'lsa oddiy xato (chegara tekshiruvi, qoida 16). */
async function json<T>(url: string, init?: RequestInit, massivlar: readonly string[] = []): Promise<TomonJavob<T>> {
  try {
    const r = await fetch(url, { credentials: 'same-origin', ...init });
    const d = await r.json().catch(() => null) as (Record<string, unknown> & { ok?: boolean; error?: string; code?: string }) | null;
    if (!d || d.ok === false) return { ok: false, error: d?.error || `Server javob bermadi (HTTP ${r.status})`, code: d?.code };
    for (const m of massivlar) if (!Array.isArray(d[m])) return { ok: false, error: 'Noto‘g‘ri javob' };
    return { ok: true, natija: d as unknown as T };
  } catch (e) { return { ok: false, error: 'Tarmoq: ' + (e instanceof Error ? e.message : String(e)) }; }
}

export const shaxsiyStolOl = () => json<ShaxsiyStol>('/api/shaxsiy-ish-joyi?stol=1', undefined, ['tashkilotlar', 'kelgan_takliflar', 'modullar']);
export const shaxsiyModulQoy = (modul: string, holat: 'on' | 'off') =>
  json<{ ok: true }>('/api/shaxsiy-ish-joyi', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ amal: 'modul', modul, holat, operation_id: yangiOperationId() }) });
export const umumiyObyektlarOl = (kompaniyaId: number) =>
  json<{ obyektlar: UmumiyObyekt[] }>('/api/bitim?' + new URLSearchParams({ kompaniya_id: String(kompaniyaId), umumiy: '1' }).toString());

/** Server kodlari -> foydalanuvchi matni (kalit = o'zbek lotin matn; ru/en lugatda). */
export const SURASH_XATO: Record<string, string> = {
  TOPILMADI: 'Bu odam topilmadi yoki unga yozib bo‘lmaydi',
  QARSHI_TAKLIF_BOR: 'Bu tomon sizga allaqachon taklif yuborgan — «Qabul qilish»ni bosing',
  SOZ_QISQA: 'Kamida 3 belgi kiriting',
};

export const RAD_30 = 'RAD_30_KUN';
