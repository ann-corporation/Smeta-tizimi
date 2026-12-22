/**
 * t2-sifat.ts — SIFAT va GEODEZIYA (20270212014200): kirish nazorati jurnali, ijro sxemalari, geodezik hujjatlar.
 * O'qish — /api/sb (sklad_kirish_nazorat_royxat_v1, aosr_ijro_royxat_v1); yozish — /api/sb-yoz (oq ro'yxat: functions/_shared/sifat-yuk.ts).
 * Har javob chegarada tekshiriladi (lib/quruvchi/sifat.ts). Server funksiyasi hali yo'q bo'lsa — `{ ok: false, yoq: true }` (FUNKSIYA_YOQ):
 * UI eski «noma'lum» holatini va sababini ko'rsatadi, yozish tugmalari o'chadi. Fayl baytlari — mavjud kanonik yuklash (R2, hujjatYukla).
 */
import { hujjatYukla } from './t2-hujjat-canonical';
import { sbLoyihaUmumiy } from './t2-loyiha';
import { yangiOperationId } from './supabase';
import { ijroRoyxatOqi, nazoratRoyxatOqi, type IjroRoyxat, type NazoratRoyxat, type ChetlanishKirish, type NuqtaKirish, type GeodezTur, type NazoratNatija, type SertifikatTuri } from '../lib/quruvchi/sifat';

export type SifatOqish<T> = { ok: true; data: T; tashlandi: number } | { ok: false; yoq: boolean; sabab: string };
export const SIFAT_YOQ_SABAB = 'Kirish nazorati va ijro hujjatlari bu bazada hali yoqilmagan (server yangilanishi kutilmoqda).';

async function oqi(soro: string, kompaniyaId: number, obyektId: number): Promise<{ ok: true; natija: unknown } | { ok: false; yoq: boolean; sabab: string }> {
  try {
    const r = await fetch('/api/sb', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ soro, kompaniya_id: kompaniyaId, obyekt_id: obyektId }) });
    const j = await r.json().catch(() => null) as { ok?: unknown; code?: unknown; error?: unknown; natija?: unknown } | null;
    if (!j || j.ok !== true) {
      const yoq = j?.code === 'FUNKSIYA_YOQ';
      return { ok: false, yoq, sabab: yoq ? SIFAT_YOQ_SABAB : typeof j?.error === 'string' ? j.error : 'O‘qib bo‘lmadi' };
    }
    return { ok: true, natija: j.natija };
  } catch (e) { return { ok: false, yoq: false, sabab: 'Tarmoq: ' + (e instanceof Error ? e.message : String(e)) }; }
}

export async function nazoratRoyxatOl(kompaniyaId: number, obyektId: number): Promise<SifatOqish<NazoratRoyxat>> {
  const r = await oqi('sklad_kirish_nazorat_royxat_v1', kompaniyaId, obyektId);
  if (!r.ok) return r;
  const d = nazoratRoyxatOqi(r.natija);
  return d ? { ok: true, data: { yozuvlar: d.yozuvlar, karantin: d.karantin }, tashlandi: d.tashlandi } : { ok: false, yoq: false, sabab: 'Kirish nazorati javobi kutilgan shaklda emas' };
}

export async function ijroRoyxatOl(kompaniyaId: number, obyektId: number): Promise<SifatOqish<IjroRoyxat>> {
  const r = await oqi('aosr_ijro_royxat_v1', kompaniyaId, obyektId);
  if (!r.ok) return r;
  const d = ijroRoyxatOqi(r.natija);
  return d ? { ok: true, data: { sxemalar: d.sxemalar, geodez: d.geodez }, tashlandi: d.tashlandi } : { ok: false, yoq: false, sabab: 'Ijro hujjatlari javobi kutilgan shaklda emas' };
}

/** Server xato kodlari → odam tili (UI t() bilan ko'rsatadi). Noma'lum kod — server matni. */
export const SIFAT_XATO: Readonly<Record<string, string>> = {
  SERTIFIKAT_MUDDATI_OTGAN: 'Sifat hujjati muddati tekshiruv kunida o‘tgan — «Qabul» qilib bo‘lmaydi.',
  RAD_MIQDOR: 'Rad miqdori 0 dan katta va kirimdan oshmasin',
  SABAB_KERAK: 'Sababini yozing',
  NAZORAT_BOR: 'Bu kirim allaqachon tekshirilgan.',
  KIRIM_TOPILMADI: 'Kirim topilmadi yoki bu obyektga tegishli emas.',
  FAYL_BEGONA: 'Fayl boshqa kompaniyaga tegishli.',
  PROTOKOL_BEGONA: 'Laboratoriya protokoli bu obyektga tegishli emas.',
  QATOR_BEGONA: 'Ish bu obyektga tegishli emas.',
  AOSR_BEGONA: 'АОСР bu obyektga tegishli emas.',
  BOG_KERAK: 'Ish yoki АОСР tanlang.',
  ASBOB_MUDDATI_OTGAN: 'Asbob qiyoslash muddati hujjat sanasida amal qilmaydi',
  QIYOSLASH_KERAK: 'Asbob qiyoslash sanasi va muddatini yozing',
  DOPUSK_KERAK: 'Dopusk (mm) yozing',
  RAQAM_BAND: 'Bu raqamli akt shu obyektda allaqachon bor.',
  PERMISSION_DENIED: 'Bu amal uchun ruxsatingiz yo‘q (hujjat yozish huquqi kerak).',
};

export type SifatYozNatija ={ ok: true; id: number | null; ogoh: string[]; chetda: number | null; qayta: boolean } | { ok: false; yoq: boolean; code: string | null; xato: string };

async function yoz(yuk: Record<string, unknown>): Promise<SifatYozNatija> {
  try {
    const r = await fetch('/api/sb-yoz', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(yuk) });
    const j = await r.json().catch(() => null) as Record<string, unknown> | null;
    if (!j) return { ok: false, yoq: false, code: null, xato: 'Javob o‘qilmadi' };
    const n = j.natija && typeof j.natija === 'object' && !Array.isArray(j.natija) ? (j.natija as Record<string, unknown>) : j;
    if (j.ok !== true || n.ok !== true) {
      const code = typeof n.code === 'string' ? n.code : typeof j.code === 'string' ? j.code : null;
      return { ok: false, yoq: code === 'FUNKSIYA_YOQ', code, xato: code === 'FUNKSIYA_YOQ' ? SIFAT_YOQ_SABAB : code && SIFAT_XATO[code] ? SIFAT_XATO[code] : typeof n.error === 'string' ? n.error : typeof j.error === 'string' ? j.error : (code ?? 'Saqlanmadi') };
    }
    const id = typeof n.id === 'number' && Number.isSafeInteger(n.id) ? n.id : null;
    const chetda = typeof n.chetda_soni === 'number' ? n.chetda_soni : null;
    return { ok: true, id, ogoh: Array.isArray(n.ogoh) ? n.ogoh.filter((x): x is string => typeof x === 'string') : [], chetda, qayta: n.qayta === true };
  } catch (e) { return { ok: false, yoq: false, code: null, xato: 'Tarmoq: ' + (e instanceof Error ? e.message : String(e)) }; }
}

/** Faylni kanonik yo'l bilan (R2) yuklaydi; document_id qaytaradi. Fayl yo'q — null. */
export async function sifatFaylYukla(kompaniyaId: number, fayl: File | null, documentType: 'sifat_sertifikat' | 'ijro_sxema' | 'geodezik_akt'): Promise<{ ok: true; id: number | null } | { ok: false; xato: string }> {
  if (!fayl) return { ok: true, id: null };
  const lr = await sbLoyihaUmumiy(kompaniyaId);
  if (!lr.ok || !lr.id) return { ok: false, xato: lr.error || 'Fayl uchun loyiha topilmadi' };
  const y = await hujjatYukla({ file: fayl, kompaniyaId, loyihaId: lr.id, documentType });
  if (!y.ok) return { ok: false, xato: y.xato || 'Fayl yuklanmadi' };
  return { ok: true, id: y.data.document_id };
}

export type NazoratForma = {
  natija: NazoratNatija; izoh?: string; rad_miqdor?: string; yetkazuvchi_hujjat?: string; yetkazuvchi_hujjat_sana?: string;
  sertifikat_turi?: SertifikatTuri | ''; sertifikat_raqam?: string; sertifikat_sana?: string; sertifikat_bergan?: string; sertifikat_amal_gacha?: string;
  tekshirdi_fio?: string; tekshiruv_sana?: string; lab_namuna?: boolean;
};
const toza = (o: Record<string, unknown>) => Object.fromEntries(Object.entries(o).filter(([, v]) => v !== undefined && v !== ''));

export const kirishNazoratYoz = (p: { kompaniyaId: number; obyektId: number; harakatId: number; qatorId?: number | null; documentId?: number | null; protokolId?: number | null; forma: NazoratForma; operationId?: string }) =>
  yoz({ amal: 'sklad_kirish_nazorat_yoz_v1', kompaniya_id: p.kompaniyaId, obyekt_id: p.obyektId, harakat_id: p.harakatId, qator_id: p.qatorId ?? null,
    document_id: p.documentId ?? null, protokol_id: p.protokolId ?? null, malumot: toza(p.forma), operation_id: p.operationId ?? yangiOperationId() });

export const kirishNazoratYop = (p: { kompaniyaId: number; nazoratId: number; amal: 'qaytarildi' | 'bekor'; sabab: string }) =>
  yoz({ amal: 'sklad_kirish_nazorat_yop_v1', kompaniya_id: p.kompaniyaId, nazorat_id: p.nazoratId, yop_amal: p.amal, sabab: p.sabab, operation_id: yangiOperationId() });

export const ijroSxemaYoz = (p: { kompaniyaId: number; obyektId: number; aosrId?: number | null; qatorId?: number | null; documentId?: number | null;
  forma: { nom: string; raqam?: string; varaq?: string; sana?: string; chizdi_fio: string; tekshirdi_fio?: string; chetlanishlar: ChetlanishKirish[] }; operationId?: string }) =>
  yoz({ amal: 'aosr_ijro_sxema_yoz_v1', kompaniya_id: p.kompaniyaId, obyekt_id: p.obyektId, aosr_id: p.aosrId ?? null, qator_id: p.qatorId ?? null, document_id: p.documentId ?? null,
    malumot: { ...toza({ ...p.forma, chetlanishlar: undefined }), chetlanishlar: p.forma.chetlanishlar }, operation_id: p.operationId ?? yangiOperationId() });

export type GeodezForma = {
  tur: GeodezTur; raqam: string; sana?: string; joy?: string; asbob_nom: string; asbob_raqam?: string; asbob_tekshiruv_sana: string; asbob_amal_gacha: string;
  dopusk_plan_mm?: string; dopusk_balandlik_mm?: string; bajardi_fio: string; izoh?: string; nuqtalar: NuqtaKirish[]; imzochi_rollar: string[];
};
export const geodezYoz = (p: { kompaniyaId: number; obyektId: number; aosrId?: number | null; qatorId?: number | null; documentId?: number | null; forma: GeodezForma; operationId?: string }) =>
  yoz({ amal: 'aosr_ijro_geodez_yoz_v1', kompaniya_id: p.kompaniyaId, obyekt_id: p.obyektId, aosr_id: p.aosrId ?? null, qator_id: p.qatorId ?? null, document_id: p.documentId ?? null,
    malumot: { ...toza({ ...p.forma, nuqtalar: undefined, imzochi_rollar: undefined }), nuqtalar: p.forma.nuqtalar, imzochi_rollar: p.forma.imzochi_rollar }, operation_id: p.operationId ?? yangiOperationId() });

export const ijroBekor = (p: { kompaniyaId: number; tur: 'sxema' | 'geodez'; yozuvId: number; sabab: string }) =>
  yoz({ amal: 'aosr_ijro_bekor_v1', kompaniya_id: p.kompaniyaId, tur: p.tur, yozuv_id: p.yozuvId, sabab: p.sabab, operation_id: yangiOperationId() });
