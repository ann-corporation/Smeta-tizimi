/**
 * Material izi 2-bosqich (egasi 2026-12-13, reja tasdiqlangan): moddiy javobgar shaxs (MJSh / МОЛ), spisaniya zanjiri va partiya izi.
 *
 * Yozish — /api/sb-yoz:
 *  - `sklad_mjsh_tayinla_v1`  (accounting.approve): obyektga MJSh tayinlash; qoldiq suratidan topshirish akti tuziladi.
 *  - `sklad_mjsh_qabul_v1`    (warehouse.receive, faqat yangi MJSh): aktni farqlari bilan qabul qilish — ombor o'zgarmaydi, farq yoziladi.
 *  - `sklad_mjsh_kirim_tasdiq_v1` (warehouse.receive, faol MJSh): obyektga kelgan kirimni haqiqiy miqdor bilan tasdiqlash.
 *  - `m29_tasdiq_yarat_v1`    (fakt.write): spisaniya qoralamasi (prorab) — norma bilan; normadan oshgan yoki normasiz qator belgilanadi.
 *  - `m29_tasdiq_pto_v1`      (f2.approve, tuzuvchi emas): norma tekshiruvi; oshgan har qatorga sabab.
 *  - `m29_tasdiq_mjsh_v1`     (warehouse.receive, faol MJSh): imzo — shu paytda ombordan chiqim mavjud `t2_m29_bajar_v2` orqali yoziladi.
 *  - `m29_tasdiq_bugalter_v1` (accounting.approve, tuzuvchi emas): qabul yoki rad (rad — chiqim mavjud M-29 bekor bilan qaytariladi).
 * O'qish — /api/sb: `sklad_mjsh_holat_v1`, `sklad_navbatim_v1`, `sklad_partiya_izi_v1` (hammasi stable, a'zolik + ruxsat ichida).
 * Migratsiya qo'llanmagan bo'lsa shlyuz `MATERIAL_ZANJIR_YOQILMAGAN` qaytaradi. Son yo'q — null (0 emas).
 */
import { yozAmali, yangiOperationId, type AktNatija } from './supabase';
import { vaqtliOqish } from './vaqtli-fetch';

export type SpisaniyaHolat = 'pto_kutmoqda' | 'mjsh_kutmoqda' | 'bugalter_kutmoqda' | 'qabul_qilindi' | 'rad_etildi' | 'bugalter_rad';
export type SpisaniyaQator = { nomi: string; birligi: string | null; miqdor: number; norma?: number | null; qatorlar?: Array<{ qator_id: number; miqdor?: number }> };
export type NormaOrtiq = { nomi: string; birligi: string | null; miqdor: number; norma: number | null; sabab: 'norma_oshgan' | 'norma_nomalum' };
export type QoldiqQator = { nomi: string; birligi: string | null; qoldiq: number };
export type AktFarq = { nomi: string; birligi: string | null; hujjat: number | null; haqiqiy: number; farq: number | null; izoh?: string | null };

export type MjshShaxs = { id: number; foydalanuvchi_id: number; ism: string | null; men: boolean; boshlandi?: string; tayinlandi?: string; akt_id?: number | null };
export type MjshAkt = { id: number; holat: 'kutilmoqda' | 'qabul_qilindi' | 'bekor'; yaratildi: string; qabul_vaqt: string | null; qabul_ism: string | null;
  material_soni: number; farq_soni: number | null; farqlar: AktFarq[] | null; qoldiq: QoldiqQator[] | null };
export type Spisaniya = { id: number; davr: string; holat: SpisaniyaHolat; tuzildi: string; material_soni: number; norma_ortiq: NormaOrtiq[];
  pto_sabablar: Array<{ nomi: string; birligi: string | null; sabab: string }> | null; m29_hujjat_id: number | null;
  rad_bosqich: string | null; rad_sabab: string | null; tuzdi: number; men_tuzdim: boolean; qatorlar: SpisaniyaQator[] | null };
export type KirimQator = { sklad_harakat_id: number; obyekt_id?: number; obyekt_nom?: string | null; sana: string; nomi: string; birligi: string | null; miqdor: number; manba: string | null };
export type MjshHolat = { obyekt_id: number; mjsh: MjshShaxs | null; kutilmoqda: MjshShaxs | null; aktlar: MjshAkt[]; spisaniyalar: Spisaniya[];
  tasdiqlanmagan_kirim: number; kirimlar: KirimQator[]; qoldiq: QoldiqQator[] };

type NavbatSp = { id: number; obyekt_id: number; obyekt_nom: string | null; davr: string };
export type Navbat = { pto: boolean; bugalter: boolean;
  pto_kutmoqda: Array<NavbatSp & { norma_ortiq_soni: number; tuzildi: string }>;
  mjsh_kutmoqda: Array<NavbatSp & { material_soni: number; pto_vaqt: string | null }>;
  bugalter_kutmoqda: Array<NavbatSp & { m29_hujjat_id: number | null; mjsh_vaqt: string | null }>;
  qaytgan: Array<NavbatSp & { holat: SpisaniyaHolat; rad_bosqich: string | null; rad_sabab: string | null; m29_hujjat_id: number | null }>;
  aktlar: Array<{ akt_id: number; obyekt_id: number; obyekt_nom: string | null; material_soni: number; yaratildi: string }>;
  kirimlar: KirimQator[];
  balans: Array<{ obyekt_id: number; obyekt_nom: string | null; material_soni: number; manfiy_soni: number }> };

/** variantlar — ostatka bilan bir xil guruhlangan boshqa yozilishlar (bitta yozilish bo'lsa null). */
export type PartiyaMaterial = { nomi: string; birligi: string | null; kirim: number; chiqim: number; kirim_soni: number; chiqim_soni: number; variantlar: string[] | null };
export type PartiyaKirim = { harakat_id: number; sana: string; nomi: string; birligi: string | null; miqdor: number; manba: string | null; postavshik: string | null;
  buyurtma_id: number | null; buyurtma_qator_id: number | null; zayavka_id: number | null; markaziy_sklad_id: number | null;
  markaz_kirimlar: Array<{ harakat_id: number; sana: string; miqdor: number; postavshik: string | null; kontragent_id: number | null; buyurtma_id: number | null }> | null;
  qabul: { haqiqiy: number; farq: number | null; ism: string | null; vaqt: string } | null; qolgan: number };
export type PartiyaChiqim = { harakat_id: number; sana: string; nomi: string; birligi: string | null; miqdor: number; manba: string | null; m29_hujjat_id: number | null;
  spisaniya: { tasdiq_id: number; holat: SpisaniyaHolat; tuzdi: number | null; pto_kim: number | null; mjsh_kim: number | null; bugalter_kim: number | null } | null;
  smeta: Array<{ qator_id: number; kod: string | null; nom: string | null; ish_qator_id: number | null; ish_kod: string | null; ish_nom: string | null; miqdor: number | null; usul: string }>;
  partiyalar: Array<{ kirim_id: number; miqdor: number }>; aniq: boolean; kirimsiz: number };
export type PartiyaIzi = { nomi: string; variantlar: string[]; kesildi: boolean; usul: 'fifo'; kirimlar: PartiyaKirim[]; chiqimlar: PartiyaChiqim[] };

export type Natija<T> = { ok: true; natija: T } | { ok: false; error: string; code?: string };

/** Server kodlari -> foydalanuvchi matni (t() bilan ko'rsatiladi). */
export const MJSH_XATOLAR: Readonly<Record<string, string>> = {
  MATERIAL_ZANJIR_YOQILMAGAN: 'Moddiy javobgar shaxs va spisaniya zanjiri bu bazada hali yoqilmagan.',
  PERMISSION_DENIED: 'Bu amal uchun ruxsatingiz yo‘q.',
  NOT_MEMBER: 'Xodim bu kompaniya a’zosi emas.',
  OBYEKT_BEGONA: 'Obyekt tanlangan kompaniyaga tegishli emas.',
  MJSH_ALLAQACHON: 'Bu xodim allaqachon shu obyektning moddiy javobgar shaxsi.',
  MJSH_EMAS: 'Bu amalni faqat shu obyektning moddiy javobgar shaxsi bajaradi.',
  MJSH_YOQ: 'Obyektga moddiy javobgar shaxs tayinlanmagan.',
  MJSH_KERAK: 'Avval obyektga moddiy javobgar shaxs tayinlang va u aktni qabul qilsin.',
  AKT_TOPILMADI: 'Topshirish akti topilmadi.',
  AKT_BEKOR: 'Bu akt bekor qilingan (boshqa xodim tayinlangan).',
  AKT_QABUL_QILINGAN: 'Akt allaqachon qabul qilingan.',
  FARQLAR_NOTOGRI: 'Haqiqiy miqdorlar noto‘g‘ri (0 yoki undan katta son bo‘lsin).',
  KIRIM_TOPILMADI: 'Kirim topilmadi yoki bu obyekt kirimi emas.',
  KIRIM_TASDIQLANGAN: 'Bu kirim allaqachon tasdiqlangan.',
  HAQIQIY_NOTOGRI: 'Haqiqiy miqdor noto‘g‘ri.',
  DAVR_BAJARILGAN: 'Bu davr uchun M-29 allaqachon bajarilgan.',
  DAVR_NOTOGRI: 'Davr noto‘g‘ri.',
  TASDIQ_OCHIQ: 'Bu davr uchun tasdiqlanmagan spisaniya bor — avval uni yakunlang.',
  QATORLAR_NOTOGRI: 'Material qatorlari noto‘g‘ri (miqdor 0 dan katta, smeta qatori shu obyektniki bo‘lsin).',
  TASDIQ_TOPILMADI: 'Spisaniya topilmadi.',
  HOLAT_NOTOGRI: 'Spisaniya bu bosqichda emas — sahifani yangilang.',
  OZI_TEKSHIRMAYDI: 'O‘zingiz tuzgan spisaniyani o‘zingiz tasdiqlay olmaysiz — boshqa xodim tekshiradi.',
  NORMA_SABAB_KERAK: 'Normadan oshgan yoki normasi noma’lum har material uchun sabab yozing.',
  SABABLAR_NOTOGRI: 'Sabablar noto‘g‘ri.',
  SABAB_KERAK: 'Rad etish sababini yozing.',
  QAROR_NOTOGRI: 'Qaror noto‘g‘ri.',
  IZOH_UZUN: 'Izoh juda uzun.',
  CHIQIM_YOZILMADI: 'Ombordan chiqim yozilmadi — imzo qo‘yilmadi.',
  OPERATION_ID_CONFLICT: 'Takroriy so‘rov boshqa ma’lumot bilan keldi — sahifani yangilang.',
};

const xatoMatn = (code: string | undefined, zaxira?: string) => (code && MJSH_XATOLAR[code]) || zaxira || 'Amal bajarilmadi.';
const sonYoki = (v: unknown): number | null => (v == null || v === '' || !Number.isFinite(Number(v)) ? null : Number(v));

export type YozNatija = { ok: true; takror: boolean; javob: Record<string, unknown> }
  | { ok: false; code?: string; xato: string; sabab?: { code?: string; yetmaydi?: Array<{ nomi: string; birligi: string | null; kerak: number; bor: number }> } };

async function yoz(yuk: Record<string, unknown>): Promise<YozNatija> {
  const r = await yozAmali({ ...yuk, operation_id: yuk.operation_id ?? yangiOperationId() }) as AktNatija & Record<string, unknown>;
  if (r.ok) return { ok: true, takror: r.takror === true, javob: r };
  const code = typeof r.code === 'string' ? r.code : undefined;
  const sabab = r.sabab && typeof r.sabab === 'object' ? r.sabab as { code?: string } : undefined;
  return { ok: false, code, xato: xatoMatn(code, r.error), sabab };
}

export const mjshTayinla = (p: { kompaniyaId: number; obyektId: number; foydalanuvchiId: number; izoh?: string; operationId?: string }) =>
  yoz({ amal: 'sklad_mjsh_tayinla_v1', kompaniya_id: p.kompaniyaId, obyekt_id: p.obyektId, foydalanuvchi_id: p.foydalanuvchiId, izoh: p.izoh ?? null, operation_id: p.operationId });

export const mjshAktQabul = (p: { kompaniyaId: number; aktId: number; farqlar: Array<{ nomi: string; birligi: string | null; haqiqiy: number; izoh?: string | null }>; operationId?: string }) =>
  yoz({ amal: 'sklad_mjsh_qabul_v1', kompaniya_id: p.kompaniyaId, akt_id: p.aktId, farqlar: p.farqlar, operation_id: p.operationId });

export const mjshKirimTasdiq = (p: { kompaniyaId: number; skladHarakatId: number; haqiqiy: number; izoh?: string | null; operationId?: string }) =>
  yoz({ amal: 'sklad_mjsh_kirim_tasdiq_v1', kompaniya_id: p.kompaniyaId, sklad_harakat_id: p.skladHarakatId, haqiqiy: p.haqiqiy, izoh: p.izoh ?? null, operation_id: p.operationId });

export const spisaniyaYarat = (p: { kompaniyaId: number; obyektId: number; davr: string; qatorlar: SpisaniyaQator[]; operationId?: string }) =>
  yoz({ amal: 'm29_tasdiq_yarat_v1', kompaniya_id: p.kompaniyaId, obyekt_id: p.obyektId, davr: p.davr, qatorlar: p.qatorlar, operation_id: p.operationId });

export const spisaniyaPto = (p: { kompaniyaId: number; tasdiqId: number; qaror: 'tasdiq' | 'rad'; sabablar?: Array<{ nomi: string; birligi: string | null; sabab: string }>; izoh?: string | null; operationId?: string }) =>
  yoz({ amal: 'm29_tasdiq_pto_v1', kompaniya_id: p.kompaniyaId, tasdiq_id: p.tasdiqId, qaror: p.qaror, sabablar: p.sabablar ?? [], izoh: p.izoh ?? null, operation_id: p.operationId });

export const spisaniyaMjsh = (p: { kompaniyaId: number; tasdiqId: number; qaror: 'tasdiq' | 'rad'; izoh?: string | null; operationId?: string }) =>
  yoz({ amal: 'm29_tasdiq_mjsh_v1', kompaniya_id: p.kompaniyaId, tasdiq_id: p.tasdiqId, qaror: p.qaror, izoh: p.izoh ?? null, operation_id: p.operationId });

export const spisaniyaBugalter = (p: { kompaniyaId: number; tasdiqId: number; qaror: 'qabul' | 'rad'; izoh?: string | null; operationId?: string }) =>
  yoz({ amal: 'm29_tasdiq_bugalter_v1', kompaniya_id: p.kompaniyaId, tasdiq_id: p.tasdiqId, qaror: p.qaror, izoh: p.izoh ?? null, operation_id: p.operationId });

async function oqi(tana: Record<string, unknown>, zaxira: string): Promise<Natija<Record<string, unknown>>> {
  try {
    const r = await vaqtliOqish('/api/sb', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(tana) });
    const j = await r.json().catch(() => null) as { ok?: boolean; natija?: Record<string, unknown>; error?: string; code?: string } | null;
    const n = j?.natija;
    if (!j?.ok || !n || typeof n !== 'object') {
      const code = typeof j?.code === 'string' ? j.code : (/PGRST202|could not find the function/i.test(String(j?.error ?? '')) ? 'MATERIAL_ZANJIR_YOQILMAGAN' : undefined);
      return { ok: false, code, error: xatoMatn(code, zaxira) };
    }
    if (n.ok !== true) { const code = typeof n.code === 'string' ? n.code : undefined; return { ok: false, code, error: xatoMatn(code, zaxira) }; }
    return { ok: true, natija: n };
  } catch (e) { return { ok: false, error: e instanceof Error ? e.message : 'Tarmoq xatosi' }; }
}

const royxat = <T>(v: unknown): T[] => (Array.isArray(v) ? v as T[] : []);

export async function mjshHolatOl(p: { kompaniyaId: number; obyektId: number }): Promise<Natija<MjshHolat>> {
  const r = await oqi({ soro: 'sklad_mjsh_holat_v1', kompaniya_id: p.kompaniyaId, obyekt_id: p.obyektId }, 'MJSh holati o‘qilmadi.');
  if (!r.ok) return r;
  const n = r.natija;
  return { ok: true, natija: {
    obyekt_id: Number(n.obyekt_id), mjsh: (n.mjsh ?? null) as MjshShaxs | null, kutilmoqda: (n.kutilmoqda ?? null) as MjshShaxs | null,
    aktlar: royxat<MjshAkt>(n.aktlar), spisaniyalar: royxat<Spisaniya>(n.spisaniyalar).map((s) => ({ ...s, norma_ortiq: royxat<NormaOrtiq>(s.norma_ortiq) })),
    tasdiqlanmagan_kirim: Number(n.tasdiqlanmagan_kirim ?? 0), kirimlar: royxat<KirimQator>(n.kirimlar), qoldiq: royxat<QoldiqQator>(n.qoldiq),
  } };
}

export async function navbatimOl(kompaniyaId: number): Promise<Natija<Navbat>> {
  const r = await oqi({ soro: 'sklad_navbatim_v1', kompaniya_id: kompaniyaId }, 'Navbat o‘qilmadi.');
  if (!r.ok) return r;
  const n = r.natija;
  return { ok: true, natija: { pto: n.pto === true, bugalter: n.bugalter === true,
    pto_kutmoqda: royxat<Navbat['pto_kutmoqda'][number]>(n.pto_kutmoqda), mjsh_kutmoqda: royxat<Navbat['mjsh_kutmoqda'][number]>(n.mjsh_kutmoqda),
    bugalter_kutmoqda: royxat<Navbat['bugalter_kutmoqda'][number]>(n.bugalter_kutmoqda), qaytgan: royxat<Navbat['qaytgan'][number]>(n.qaytgan),
    aktlar: royxat<Navbat['aktlar'][number]>(n.aktlar), kirimlar: royxat<KirimQator>(n.kirimlar), balans: royxat<Navbat['balans'][number]>(n.balans) } };
}

export async function partiyaMateriallarOl(p: { kompaniyaId: number; obyektId: number }): Promise<Natija<PartiyaMaterial[]>> {
  const r = await oqi({ soro: 'sklad_partiya_izi_v1', kompaniya_id: p.kompaniyaId, obyekt_id: p.obyektId }, 'Partiya izi o‘qilmadi.');
  return r.ok ? { ok: true, natija: royxat<PartiyaMaterial>(r.natija.materiallar).map((m) => ({ ...m, variantlar: Array.isArray(m.variantlar) ? m.variantlar.map(String) : null })) } : r;
}

export async function partiyaIziOl(p: { kompaniyaId: number; obyektId: number; nomi: string }): Promise<Natija<PartiyaIzi>> {
  const r = await oqi({ soro: 'sklad_partiya_izi_v1', kompaniya_id: p.kompaniyaId, obyekt_id: p.obyektId, nomi: p.nomi }, 'Partiya izi o‘qilmadi.');
  if (!r.ok) return r;
  const n = r.natija;
  return { ok: true, natija: { nomi: String(n.nomi ?? p.nomi), variantlar: Array.isArray(n.variantlar) ? n.variantlar.map(String) : [p.nomi], kesildi: n.kesildi === true, usul: 'fifo',
    kirimlar: royxat<PartiyaKirim>(n.kirimlar), chiqimlar: royxat<PartiyaChiqim>(n.chiqimlar).map((c) => ({ ...c, smeta: (Array.isArray(c.smeta) ? c.smeta : []).map((x) => ({ ...x, miqdor: sonYoki(x.miqdor) })),
      partiyalar: Array.isArray(c.partiyalar) ? c.partiyalar : [] })) } };
}

/** M-29 materiallaridan spisaniya qoralamasi: miqdor va norma — davr norma sarfi (foydalanuvchi miqdorni o'zgartiradi). */
export function spisaniyaTaklifi(qatorlar: ReadonlyArray<{ nomi: string; birligi: string | null; miqdor: number; qatorlar?: Array<{ qator_id: number; miqdor?: number }> }>,
  normalar: ReadonlyMap<string, number>): SpisaniyaQator[] {
  return qatorlar.filter((q) => q.miqdor > 0).map((q) => ({ ...q, norma: normalar.get(q.nomi + '|' + (q.birligi ?? '')) ?? null }));
}
