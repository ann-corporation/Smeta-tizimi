/**
 * Yaroqsiz molni yetkazuvchiga qaytarish (migratsiya 20270303132000): kirish nazoratida rad etilgan partiya -> dalolatnoma ВП-n.
 * Bitta buyruq (yetkazuvchiga_qaytar_v1, document.write) qoldiqni kamaytiradi, kirimni qolganiga almashtiradi, xarid va so'rovni moslaydi, dalolatnoma yozadi.
 * O'qish — yetkazuvchi_qaytarish_royxat_v1 (document.read, narxsiz). Server hali yangilanmagan bo'lsa code = 'FUNKSIYA_YOQ'.
 */
import { matnYoki, oqi, royxatYoki, sonYoki, yoz, type Rad } from './t2-xarid-storno';

export const TALABLAR = ['almashtirish', 'pul', 'kelishiladi'] as const;
export type Talab = (typeof TALABLAR)[number];
export type Qaytarish = {
  id: number; raqam: number; sana: string; nazoratId: number; nomi: string; birligi: string; kirimMiqdor: number | null; miqdor: number | null; qolgan: number | null; kirimSana: string | null; yetkazuvchi: string;
  yukXati: string | null; yukXatiSana: string | null; sabab: string; talab: Talab; topshirdi: string | null; qabul: string | null; zayavkaId: number | null;
  /** null — xarid orqali kelmagan, to'lov holati noma'lum. */ tolangan: boolean | null;
  /** Asl kirim yozuvi o'zgarmagan (oyi yopilgan yoki qarzi yozilgan): qaytarish dalolatnoma sanasiga alohida yozilgan. */ joriyYozuv?: boolean;
};
export type QaytarishForma = { talab: Talab; sana: string; sabab: string; yetkazuvchi: string; yukXati: string; topshirdi: string; qabul: string };

const boshMatn = (s: string): string | undefined => s.trim() || undefined;
export async function yetkazuvchigaQaytar(p: { kompaniyaId: number; nazoratId: number; forma: QaytarishForma; operationId: string }): Promise<{ ok: true; raqam: number; miqdor: number | null; birligi: string; qolgan: number | null; tolangan: boolean | null; /** «2026-11» — kirim oyi yopilgan, qaytarish joriy oyga yozildi */ aslOy: string | null } | Rad> {
  const f = p.forma;
  const r = await yoz({ amal: 'yetkazuvchiga_qaytar_v1', kompaniya_id: p.kompaniyaId, nazorat_id: p.nazoratId, operation_id: p.operationId,
    malumot: { talab: f.talab, sana: boshMatn(f.sana), sabab: boshMatn(f.sabab), yetkazuvchi: boshMatn(f.yetkazuvchi), yuk_xati: boshMatn(f.yukXati), topshirdi_fio: boshMatn(f.topshirdi), qabul_fio: boshMatn(f.qabul) } });
  if (!r.ok) return r;
  const j = r.javob;
  return { ok: true, raqam: sonYoki(j.raqam) ?? 0, miqdor: sonYoki(j.miqdor), birligi: String(j.birligi ?? ''), qolgan: sonYoki(j.qolgan), tolangan: typeof j.tolangan === 'boolean' ? j.tolangan : null, aslOy: matnYoki(j.asl_oy) };
}

export async function qaytarishlarOl(kompaniyaId: number, obyektId: number): Promise<{ ok: true; qaytarishlar: Qaytarish[] } | Rad> {
  const r = await oqi({ soro: 'yetkazuvchi_qaytarish_royxat_v1', kompaniya_id: kompaniyaId, obyekt_id: obyektId });
  if (!r.ok) return r;
  return { ok: true, qaytarishlar: royxatYoki(r.natija.qaytarishlar, (o): Qaytarish => ({
    id: Number(o.id), raqam: Number(o.raqam), sana: String(o.sana ?? ''), nazoratId: Number(o.nazorat_id), nomi: String(o.nomi ?? '—'), birligi: String(o.birligi ?? ''), kirimMiqdor: sonYoki(o.kirim_miqdor), miqdor: sonYoki(o.miqdor), qolgan: sonYoki(o.qolgan),
    kirimSana: matnYoki(o.kirim_sana), yetkazuvchi: String(o.yetkazuvchi ?? '—'), yukXati: matnYoki(o.yuk_xati), yukXatiSana: matnYoki(o.yuk_xati_sana), sabab: String(o.sabab ?? ''),
    talab: TALABLAR.find((x) => x === o.talab) ?? 'kelishiladi', topshirdi: matnYoki(o.topshirdi_fio), qabul: matnYoki(o.qabul_fio), zayavkaId: sonYoki(o.zayavka_id), tolangan: typeof o.tolangan === 'boolean' ? o.tolangan : null, joriyYozuv: o.joriy_yozuv === true })) ?? [] };
}
