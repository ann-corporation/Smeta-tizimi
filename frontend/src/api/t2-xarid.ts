/**
 * Xarid oddiy yo'li (egasi 2026-12-13: «Telegramday sodda, har davra uchun yechim»). Migratsiya 20270212009300.
 *
 * Bir zanjir, har kim faqat o'z qadamini ko'radi:
 *   prorab «Material kerak» (zayavka_sorov_v1, procurement.write; usta — usta_zayavka_v1)
 *   -> rahbar/ta'minot boshlig'i «Tasdiqlash» (zayavka_tasdiq_v1, procurement.approve)
 *   -> ta'minotchi «Sotib oldim» (zayavka_xarid_oldim_v1, procurement.write): narx QQS siz, yetkazuvchi oddiy matn
 *   -> omborchi/prorab «Keldi» (zayavka_xarid_keldi_v1, warehouse.receive): obyekt omboriga kirim (mavjud t2_skladga_yozish)
 *   -> buxgalter «To'landi» (zayavka_xarid_tolandi_v1, accounting.write): faqat belgi, pul yozuvi EMAS (ikki marta sanalmasin).
 * O'qish — /api/sb `zayavka_navbatim_v1` (STABLE; ruxsatlar RPC ichida, ro'yxatlar 50 tadan).
 * Narx noma'lum — null (0 emas); summa ham null bo'lib qoladi.
 */
import { yozAmali, yangiOperationId, type AktNatija } from './supabase';
import { vaqtliOqish } from './vaqtli-fetch';

export type XaridImkon = { sorov: boolean; tasdiq: boolean; xarid: boolean; qabul: boolean; tolov: boolean };

type ZayavkaAsos = { id: number; obyekt_id: number; obyekt: string | null; nomi: string; miqdor: number; birligi: string | null; kerak_sana: string | null; izoh: string | null };
/** ozSorovi: null — so'rov boshqa odamniki (yoki server aytmadi); ro'yxat — so'rovni ko'rayotgan odamning o'zi yuborgan, ichida tasdiqlay oladigan boshqalar (bo'sh — hech kim yo'q, o'zi tasdiqlaydi). */
export type TasdiqQator = ZayavkaAsos & { kim: string | null; sana: string; ozSorovi?: string[] | null };
export type SotibQator = ZayavkaAsos & { holat: string; qolgan: number };
export type XaridQator = {
  id: number; zayavka_id: number; obyekt_id: number; obyekt: string | null; nomi: string; birligi: string; miqdor: number;
  narx: number | null; qqs_foiz: number | null; yetkazuvchi: string; holat: 'olindi' | 'keldi' | 'bekor';
  keldi_miqdor: number | null; olindi: string; keldi_vaqt: string | null; summa: number | null;
};
export type MenikiQator = ZayavkaAsos & { holat: string; yetkazildi: number | null; sana: string };
export type XaridNavbat = {
  imkon: XaridImkon;
  tasdiqlash: TasdiqQator[]; sotib_olish: SotibQator[]; kelishi: XaridQator[]; tolash: XaridQator[]; meniki: MenikiQator[];
  jami: { tasdiqlash: number; sotib_olish: number; kelishi: number; tolash: number; meniki: number };
};

export type Natija<T> = { ok: true; natija: T } | { ok: false; error: string; code?: string };

/** Server kodlari -> foydalanuvchi matni (sahifada t() bilan ko'rsatiladi). */
export const XARID_XATOLAR: Readonly<Record<string, string>> = {
  XARID_YOQILMAGAN: 'Xarid oddiy yo‘li bu bazada hali yoqilmagan.',
  PERMISSION_DENIED: 'Bu amal uchun ruxsatingiz yo‘q.',
  NOT_MEMBER: 'Siz bu kompaniya a’zosi emassiz.',
  OBYEKT_BEGONA: 'Obyekt tanlangan kompaniyaga tegishli emas.', OBYEKT_DOIRA: 'Bu obyekt sizga biriktirilmagan.',
  ZAYAVKA_NOTOGRI: 'Material nomi va miqdorini to‘g‘ri yozing.',
  ZAYAVKA_TOPILMADI: 'So‘rov topilmadi.',
  XARID_TOPILMADI: 'Xarid topilmadi.',
  HOLAT_NOTOGRI: 'Bu so‘rov hozir bu bosqichda emas — sahifani yangilang.',
  SABAB_KERAK: 'Sababini yozing.',
  QAROR_NOTOGRI: 'Qaror noto‘g‘ri.',
  OZ_SOROVI: 'Bu so‘rovni o‘zingiz yuborgansiz: uni boshqa odam tasdiqlaydi.',
  ZAYAVKA_KIM_NOMALUM: 'So‘rovni kim yuborgani aniqlanmadi. Uni bekor qilib, qaytadan yuboring.',
  MIQDOR_NOTOGRI: 'Miqdor noto‘g‘ri (0 dan katta son bo‘lsin).',
  MIQDOR_KOP: 'So‘ralganidan ko‘p sotib olib bo‘lmaydi.',
  NARX_NOTOGRI: 'Narx noto‘g‘ri.',
  QQS_NOTOGRI: 'QQS foizi 0 dan 100 gacha bo‘lsin.',
  YETKAZUVCHI_KERAK: 'Kimdan olinganini yozing.',
  BIRLIK_KERAK: 'O‘lchov birligini yozing (masalan: t, m3, dona).',
  KONTRAGENT_BEGONA: 'Tanlangan yetkazuvchi bu kompaniyaniki emas.',
  ALLAQACHON_TOLANGAN: 'Bu xarid allaqachon to‘langan deb belgilangan.',
  TOLANGAN: 'To‘langan xarid bekor qilinmaydi: avval buxgalter «To‘langan xaridlar» da to‘lov belgisini qaytarsin.',
  IZOH_UZUN: 'Izoh juda uzun.',
  SKLAD_XATO: 'Omborga kirim yozilmadi.',
  OPERATION_ID_REQUIRED: 'Dastur xatosi: so‘rov raqami yo‘q — sahifani yangilang.',
  OPERATION_ID_CONFLICT: 'Takroriy so‘rov boshqa ma’lumot bilan keldi — sahifani yangilang.',
};

const xatoMatn = (code: string | undefined, zaxira?: string) => (code && XARID_XATOLAR[code]) || zaxira || 'Amal bajarilmadi.';
const son = (v: unknown): number => (Number.isFinite(Number(v)) ? Number(v) : 0);
const sonYoki = (v: unknown): number | null => (v == null || v === '' || !Number.isFinite(Number(v)) ? null : Number(v));
const matnYoki = (v: unknown): string | null => (v == null || v === '' ? null : String(v));
const obyektmi = (x: unknown): x is Record<string, unknown> => !!x && typeof x === 'object' && !Array.isArray(x);
const royxat = (v: unknown): Record<string, unknown>[] => (Array.isArray(v) ? v.filter(obyektmi) : []);

export type YozNatija = { ok: true; takror: boolean; javob: Record<string, unknown> } | { ok: false; code?: string; xato: string };

async function yoz(yuk: Record<string, unknown>): Promise<YozNatija> {
  const r = await yozAmali({ ...yuk, operation_id: yuk.operation_id ?? yangiOperationId() }) as AktNatija & Record<string, unknown>;
  if (r.ok) return { ok: true, takror: r.takror === true, javob: r };
  const code = typeof r.code === 'string' ? r.code : undefined;
  return { ok: false, code, xato: xatoMatn(code, r.error) };
}

/** Material kerak. Ta'minot huquqi bo'lsa — yangi yo'l; faqat «o'z ishi» bo'lsa (usta) — mavjud usta_zayavka_v1. */
export const materialSora = (p: { kompaniyaId: number; obyektId: number; nomi: string; miqdor: number; birligi?: string | null; kerakSana?: string | null; izoh?: string | null; usta?: boolean; operationId?: string }) =>
  p.usta
    ? yoz({ amal: 'usta_zayavka_v1', kompaniya_id: p.kompaniyaId, obyekt_id: p.obyektId, nomi: p.nomi, miqdor: p.miqdor, birlik: p.birligi ?? null, kerak_sana: p.kerakSana ?? null, izoh: p.izoh ?? null, operation_id: p.operationId })
    : yoz({ amal: 'zayavka_sorov_v1', kompaniya_id: p.kompaniyaId, obyekt_id: p.obyektId, nomi: p.nomi, miqdor: p.miqdor, birligi: p.birligi ?? null, kerak_sana: p.kerakSana ?? null, izoh: p.izoh ?? null, operation_id: p.operationId });

export const zayavkaTasdiq = (p: { kompaniyaId: number; zayavkaId: number; qaror: 'tasdiq' | 'rad'; izoh?: string | null; operationId?: string }) =>
  yoz({ amal: 'zayavka_tasdiq_v1', kompaniya_id: p.kompaniyaId, zayavka_id: p.zayavkaId, qaror: p.qaror, izoh: p.izoh ?? null, operation_id: p.operationId });

export const xaridOldim = (p: { kompaniyaId: number; zayavkaId: number; miqdor: number; narx?: number | null; qqsFoiz?: number | null; yetkazuvchi: string; kontragentId?: number | null; birligi?: string | null; izoh?: string | null; operationId?: string }) =>
  yoz({ amal: 'zayavka_xarid_oldim_v1', kompaniya_id: p.kompaniyaId, zayavka_id: p.zayavkaId, miqdor: p.miqdor, narx: p.narx ?? null, qqs_foiz: p.qqsFoiz ?? null,
    yetkazuvchi: p.yetkazuvchi, kontragent_id: p.kontragentId ?? null, birligi: p.birligi ?? null, izoh: p.izoh ?? null, operation_id: p.operationId });

export const xaridKeldi = (p: { kompaniyaId: number; xaridId: number; miqdor: number; izoh?: string | null; operationId?: string }) =>
  yoz({ amal: 'zayavka_xarid_keldi_v1', kompaniya_id: p.kompaniyaId, xarid_id: p.xaridId, miqdor: p.miqdor, izoh: p.izoh ?? null, operation_id: p.operationId });

export const xaridTolandi = (p: { kompaniyaId: number; xaridId: number; izoh?: string | null; operationId?: string }) =>
  yoz({ amal: 'zayavka_xarid_tolandi_v1', kompaniya_id: p.kompaniyaId, xarid_id: p.xaridId, izoh: p.izoh ?? null, operation_id: p.operationId });

export const xaridBekor = (p: { kompaniyaId: number; xaridId: number; sabab: string; operationId?: string }) =>
  yoz({ amal: 'zayavka_xarid_bekor_v1', kompaniya_id: p.kompaniyaId, xarid_id: p.xaridId, sabab: p.sabab, operation_id: p.operationId });

const asos = (o: Record<string, unknown>): ZayavkaAsos => ({
  id: son(o.id), obyekt_id: son(o.obyekt_id), obyekt: matnYoki(o.obyekt), nomi: String(o.nomi ?? '—'), miqdor: son(o.miqdor),
  birligi: matnYoki(o.birligi), kerak_sana: matnYoki(o.kerak_sana), izoh: matnYoki(o.izoh),
});
const xaridQator = (o: Record<string, unknown>): XaridQator => ({
  id: son(o.id), zayavka_id: son(o.zayavka_id), obyekt_id: son(o.obyekt_id), obyekt: matnYoki(o.obyekt), nomi: String(o.nomi ?? '—'),
  birligi: String(o.birligi ?? ''), miqdor: son(o.miqdor), narx: sonYoki(o.narx), qqs_foiz: sonYoki(o.qqs_foiz), yetkazuvchi: String(o.yetkazuvchi ?? ''),
  holat: o.holat === 'keldi' || o.holat === 'bekor' ? o.holat : 'olindi', keldi_miqdor: sonYoki(o.keldi_miqdor),
  olindi: String(o.olindi ?? ''), keldi_vaqt: matnYoki(o.keldi_vaqt), summa: sonYoki(o.summa),
});

/** Server javobini tekshiradi: buzuq qator tashlanmaydi, yo'q son — 0 (sanoq) yoki null (pul). */
export function xaridNavbatTozala(n: Record<string, unknown>): XaridNavbat {
  const im = obyektmi(n.imkon) ? n.imkon : {};
  const j = obyektmi(n.jami) ? n.jami : {};
  const tasdiqlash = royxat(n.tasdiqlash).map((o) => ({ ...asos(o), kim: matnYoki(o.kim), sana: String(o.sana ?? ''),
    ozSorovi: Array.isArray(o.oz_sorovi) ? o.oz_sorovi.map(String) : null }));
  const sotib_olish = royxat(n.sotib_olish).map((o) => ({ ...asos(o), holat: String(o.holat ?? ''), qolgan: son(o.qolgan) }));
  const kelishi = royxat(n.kelishi).map(xaridQator);
  const tolash = royxat(n.tolash).map(xaridQator);
  const meniki = royxat(n.meniki).map((o) => ({ ...asos(o), holat: String(o.holat ?? ''), yetkazildi: sonYoki(o.yetkazildi), sana: String(o.sana ?? '') }));
  const sanoq = (k: string, zaxira: number) => (Number.isFinite(Number(j[k])) ? Number(j[k]) : zaxira);
  return {
    imkon: { sorov: im.sorov === true, tasdiq: im.tasdiq === true, xarid: im.xarid === true, qabul: im.qabul === true, tolov: im.tolov === true },
    tasdiqlash, sotib_olish, kelishi, tolash, meniki,
    jami: { tasdiqlash: sanoq('tasdiqlash', tasdiqlash.length), sotib_olish: sanoq('sotib_olish', sotib_olish.length), kelishi: sanoq('kelishi', kelishi.length),
      tolash: sanoq('tolash', tolash.length), meniki: sanoq('meniki', meniki.length) },
  };
}

export async function xaridNavbatOl(kompaniyaId: number): Promise<Natija<XaridNavbat>> {
  try {
    const r = await vaqtliOqish('/api/sb', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ soro: 'zayavka_navbatim_v1', kompaniya_id: kompaniyaId }) });
    const j = await r.json().catch(() => null) as { ok?: boolean; natija?: unknown; error?: string; code?: string } | null;
    const n = j?.natija;
    if (!j?.ok || !obyektmi(n)) {
      const code = typeof j?.code === 'string' ? j.code : (/PGRST202|could not find the function/i.test(String(j?.error ?? '')) ? 'XARID_YOQILMAGAN' : undefined);
      return { ok: false, code, error: xatoMatn(code, 'Xarid navbati o‘qilmadi.') };
    }
    if (n.ok !== true) { const code = typeof n.code === 'string' ? n.code : undefined; return { ok: false, code, error: xatoMatn(code, 'Xarid navbati o‘qilmadi.') }; }
    return { ok: true, natija: xaridNavbatTozala(n) };
  } catch (e) { return { ok: false, error: e instanceof Error ? e.message : 'Tarmoq xatosi' }; }
}

/** Kim uchun nima navbatda: bir qarashda sarlavha uchun jami (o'z so'rovlari sanalmaydi — ular kutish, ish emas). */
export const navbatJami = (n: XaridNavbat) =>
  (n.imkon.tasdiq ? n.jami.tasdiqlash : 0) + (n.imkon.xarid ? n.jami.sotib_olish : 0) + (n.imkon.qabul ? n.jami.kelishi : 0) + (n.imkon.tolov ? n.jami.tolash : 0);
