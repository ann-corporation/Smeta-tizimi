/**
 * t2-nazorat.ts — TEXNIK NAZORAT (texnadzor) klienti. Shlyuz: /api/tomon (nazorat bo'limlari). Hamma ruxsat serverda.
 * Tekshiruv (sayt tashrifi) -> nomuvofiq band -> avtomatik predpisaniya (t2_tomon_murojaat) -> pudratchi foto bilan javob -> qayta tekshiruv.
 */
import { yangiOperationId } from './supabase';
import { tomonOqi, tomonYoz, type Muhimlik } from './t2-tomon';

export type BandNatija = 'mos' | 'mos_emas' | 'yoq';
export type TekshiruvBand = { kod: string; nom: string; natija: BandNatija; izoh?: string | null; muhimlik?: Muhimlik; document_ids?: number[] };
export type TekshiruvHolat = 'qoralama' | 'yakunlandi' | 'bekor';

export type NazoratObyektSon = {
  obyekt_id: number; ochiq_pred: number; tekshirishda: number; kechikkan: number; aosr_kutayotgan: number; f2_kutayotgan: number; oxirgi_tekshiruv: string | null;
};
export type NazoratUy = {
  obyektlar: NazoratObyektSon[];
  /** Menga kelgan ko'rik chaqiruvlari (20270303183000); eski serverda kalit yo'q. */
  chaqiruvlar?: import('./t2-korik-chaqiruv').MengaChaqiruv[];
  jami: { aosr_kutayotgan: number; f2_kutayotgan: number; pred_ochiq: number; pred_qayta_tekshiruv: number; pred_kechikkan: number; bugungi_tekshiruv: number; qoralama_tekshiruv: number };
};
export type TekshiruvQisqa = {
  id: number; sana: string; obyekt_id: number; obyekt_nom: string | null; aloqa_id: number | null; ish_turi: string; joy: string | null; holat: TekshiruvHolat;
  natija: 'mos' | 'mos_emas' | null; izoh: string | null; bandlar: TekshiruvBand[]; predpisaniya_soni: number; yaratildi: string; yakunlandi_vaqti: string | null;
};
export type TekshiruvTafsilot = {
  tekshiruv: Omit<TekshiruvQisqa, 'predpisaniya_soni' | 'yaratildi' | 'yakunlandi_vaqti'> & { versiya: number };
  fotolar: Array<{ document_id: number; fayl: string | null; mime: string | null; olcham: number | null }>;
  predpisaniyalar: Array<{ id: number; sarlavha: string; band_kod: string | null; holat: string; raund: number; muddat: string | null; kechikkan: boolean }>;
};
export type AosrKorik = {
  taqdim_id: number; aosr_id: number;
  protokollar: Array<{ id: number; raqam: string | null; sana: string | null; sinov_turi: string | null; konstruksiya: string | null; marka: string | null; natija: string | null; laboratoriya: string | null; document_id: number | null; fayl: string | null; varaqlar?: Array<{ document_id: number; fayl: string | null }> }>;
  fotolar: Array<{ document_id: number; fayl: string | null; mime: string | null }>;
  ishlar: Array<{ qator_id: number; kod: string | null; nom: string | null; birlik: string | null }>;
};
export type F2Muammo = 'akt_yoq' | 'akt_kutmoqda' | 'hajm_oshgan';
export type F2Tekshiruv = {
  akt_id: number;
  xulosa: { jami_qator: number; yashirin_qator: number; akt_tasdiqlangan: number; akt_kutmoqda: number; akt_yoq: number; fakt_korinadi: boolean; hajm_oshgan: number | null; fakt_yoq: number | null };
  muammolar: Array<{ qator_id: number; kod: string | null; nom: string | null; birlik: string | null; f2_hajm: number | null; fakt_hajm: number | null; yashirin: boolean; akt_holat: string | null; muammo: F2Muammo }>;
};

const XATO: Record<string, string> = {
  FOTO_KERAK: 'Nomuvofiq band uchun foto va izoh shart', FOTO_BEGONA: 'Foto sizning kompaniyangizniki emas yoki hali saqlanmagan', OBYEKT_YOPIQ: 'Bu obyekt sizga ochilmagan',
  ALOQA_YOQ: 'Faol aloqa topilmadi', IZOH_KERAK: 'Nomuvofiq band uchun nima noto‘g‘riligini yozing', BOSH: 'Hech bo‘lmasa bitta bandni tekshiring',
};

export const nazoratUyOl = (k: number) => tomonOqi<NazoratUy>('nazorat_uy', k);
export const tekshiruvlarOl = (k: number, p: { dan?: string; gacha?: string; obyektId?: number | null; limit?: number } = {}) =>
  tomonOqi<TekshiruvQisqa[]>('tekshiruvlar', k, { dan: p.dan, gacha: p.gacha, obyekt_id: p.obyektId, limit: p.limit });
export const tekshiruvTafsilotOl = (k: number, id: number) => tomonOqi<TekshiruvTafsilot>('tekshiruv', k, { tekshiruv_id: id });
export const aosrKorikOl = (k: number, taqdimId: number) => tomonOqi<AosrKorik>('aosr_korik', k, { taqdim_id: taqdimId });
export const f2TekshiruvOl = (k: number, p: { taqdimId?: number | null; aktId?: number | null }) => tomonOqi<F2Tekshiruv>('f2_tekshiruv', k, { taqdim_id: p.taqdimId, akt_id: p.aktId });

export type TekshiruvYozuv = {
  id?: number | null; aloqaId?: number | null; obyektId: number; sana?: string; ishTuri: string; joy?: string; bandlar: TekshiruvBand[]; izoh?: string; yakunla?: boolean; muddatKun?: number | null;
  operationId?: string;
};
/** Qoralama saqlash yoki yakunlash. Yakunlashda nomuvofiq bandlar uchun predpisaniya server tomonida avtomatik yaratiladi. */
export async function tekshiruvYoz(k: number, p: TekshiruvYozuv) {
  const r = await tomonYoz<{ id: number; holat: TekshiruvHolat; natija?: 'mos' | 'mos_emas'; predpisaniyalar?: number[]; predpisaniya_yaratilmadi?: boolean }>('tekshiruv_yoz', k, {
    id: p.id ?? null, aloqa_id: p.aloqaId ?? null, obyekt_id: p.obyektId, sana: p.sana || null, ish_turi: p.ishTuri, joy: p.joy || null, bandlar: p.bandlar,
    izoh: p.izoh || null, yakunla: p.yakunla === true, muddat_kun: p.muddatKun ?? null, operation_id: p.operationId ?? yangiOperationId(),
  });
  return r.ok ? r : { ...r, error: (r.code && XATO[r.code]) || r.error };
}
export const aosrFotoBiriktir = (k: number, aosrId: number, documentIds: number[]) => tomonYoz<{ qoshildi: number }>('aosr_foto', k, { aosr_id: aosrId, document_ids: documentIds });

/* ───── АОСР <-> fakt <-> F-2 qamrov, remark sikli, texnadzor stoli (20270203000800) ───── */
export type QamrovHolat = 'qoplangan' | 'qisman' | 'hajm_nomalum' | 'kutmoqda' | 'yoq' | 'nomalum' | 'kerak_emas' | 'resurs_qatori';
export type AosrQamrov = {
  akt_id: number; qisqartirilgan: boolean;
  xulosa: { jami_qator: number; resurs_qatori: number; qoplangan: number; qisman: number; hajm_nomalum: number; kutmoqda: number; yoq: number; nomalum: number; kerak_emas: number; ochiq_soni: number; fakt_korinadi: boolean };
  qatorlar: Array<{ akt_qator_id: number; qator_id: number; kod: string | null; nom: string | null; birlik: string | null; f2_hajm: number | null; fakt_hajm: number | null; yashirin: boolean | null;
    holat: QamrovHolat; tasdiq_hajm: number | null; /** Hajmsiz eski aktlar bo'yicha pudratchi operatori tasdiqlagan hajm (20270303162000). */ oldingi_tasdiq_hajm?: number; aosrlar: Array<{ aosr_id: number; asos: string; hajm: number | null }> }>;
};
export type AosrRemark = {
  id: number; turi: string; sarlavha: string; matn: string | null; muhimlik: Muhimlik; muddat: string | null; holat: 'ochiq' | 'bajarildi' | 'yopildi' | 'bekor'; raund: number;
  taqdim_id: number | null; javob_matn: string | null; yopish_izoh: string | null; yaratildi: string; menga: boolean; kechikkan: boolean;
};
export type AosrRemarklar = { aosr_id: number; remarklar: AosrRemark[]; ochiq: number; tekshirishda: number };
export type AosrStolFiltr = 'kutayotgan' | 'remarkli' | 'hammasi' | 'lab';
export type AosrStol = {
  filtr: AosrStolFiltr; jami: { kutayotgan: number; ochiq_remark: number; tekshirishda: number; tuzatishda: number; lab_muammo?: number };
  qatorlar: Array<{ taqdim_id: number; aloqa_id: number; aosr_id: number; nom: string; obyekt_id: number | null; obyekt_nom: string | null; holat: string; taqdim_vaqti: string; qayta: boolean;
    ochiq_remark: number; tekshirishda: number; kechikkan: number; bog_soni: number; lab_nomos?: number; lab_kutilmoqda?: number; lab_soni?: number }>;
};
export const aosrQamrovOl = (k: number, p: { taqdimId?: number | null; aktId?: number | null }) => tomonOqi<AosrQamrov>('aosr_qamrov', k, { taqdim_id: p.taqdimId, akt_id: p.aktId });
export const aosrRemarklarOl = (k: number, aosrId: number) => tomonOqi<AosrRemarklar>('aosr_remarklar', k, { aosr_id: aosrId });
export const aosrStolOl = (k: number, p: { filtr?: AosrStolFiltr; obyektId?: number | null } = {}) => tomonOqi<AosrStol>('nazorat_aosr_stol', k, { filtr: p.filtr, obyekt_id: p.obyektId });
export const aosrRemarkYoz = (k: number, p: { taqdimId: number; turi?: 'remark' | 'predpisaniya'; sarlavha: string; matn?: string; muhimlik?: Muhimlik; muddat?: string; operationId?: string }) =>
  tomonYoz<{ id: number; holat: string; taqdim_holat?: string }>('aosr_remark', k, { taqdim_id: p.taqdimId, turi: p.turi ?? 'remark', sarlavha: p.sarlavha, matn: p.matn || null, muhimlik: p.muhimlik ?? 'oddiy', muddat: p.muddat || null, operation_id: p.operationId ?? yangiOperationId() });
export const aosrQaytaYubor = (k: number, aosrId: number, izoh?: string) => tomonYoz<{ id: number; holat: string }>('aosr_qayta_yubor', k, { aosr_id: aosrId, izoh: izoh || null, operation_id: yangiOperationId() });

/* ───── Texnadzor eslatmasi: smeta qatori + foto, F-2 qizil bayrog'i (20270212004995) ───── */
export type Eslatma = {
  id: number; turi: string; sarlavha: string; matn: string | null; muhimlik: Muhimlik; muddat: string | null; holat: 'ochiq' | 'bajarildi' | 'yopildi'; raund: number;
  obyekt_id: number | null; joy: string | null; qator_id: number | null; aosr_id: number | null; manba: 'lab_avto' | null; menga: boolean; kechikkan: boolean;
  qator_kod: string | null; qator_nom: string | null; foto_soni: number; javob_matn: string | null; yopish_izoh: string | null; yaratildi: string;
};
export type EslatmalarJavob = { jami: { ochiq: number; tekshirishda: number; kritik: number; kechikkan: number }; eslatmalar: Eslatma[] };
export type F2EslatmaBayroq = {
  bayroq: 'qizil' | 'yoq'; kritik_soni: number; tekshirishda: number; kechikkan: number; ogohlantirish: true; bloklaydi: false; obyekt_id: number; akt_id: number | null;
  eslatmalar: Array<{ id: number; sarlavha: string; muddat: string | null; holat: string; qator_id: number | null; joy: string | null; menga: boolean; manba: 'lab_avto' | null }>;
};
export const eslatmalarOl = (k: number, p: { yonalish?: 'menga' | 'mendan'; holat?: string; obyektId?: number | null; qatorId?: number | null } = {}) =>
  tomonOqi<EslatmalarJavob>('eslatmalar', k, { yonalish: p.yonalish, holat: p.holat, obyekt_id: p.obyektId, qator_id: p.qatorId });
export const f2EslatmaBayrogiOl = (k: number, p: { obyektId?: number | null; aktId?: number | null }) => tomonOqi<F2EslatmaBayroq>('f2_eslatma_bayroq', k, { obyekt_id: p.obyektId, akt_id: p.aktId });
/** Eslatma + smeta qatori + foto BIR tranzaksiyada (foto avval R2 ga yuklanadi, bu yerga document_ids keladi). */
export const eslatmaYoz = (k: number, p: { aloqaId: number; turi: 'remark' | 'predpisaniya'; sarlavha: string; matn?: string; muhimlik?: Muhimlik; muddat?: string; obyektId?: number | null; qatorId?: number | null; joy?: string; documentIds?: number[]; operationId?: string }) =>
  tomonYoz<{ id: number; holat: string; qator_id: number | null; foto_soni: number }>('murojaat_yarat', k, {
    aloqa_id: p.aloqaId, turi: p.turi, sarlavha: p.sarlavha, matn: p.matn || null, muhimlik: p.muhimlik ?? 'oddiy', muddat: p.muddat || null, obyekt_id: p.obyektId ?? null,
    qator_id: p.qatorId ?? null, joy: p.joy || null, document_ids: p.documentIds ?? [], operation_id: p.operationId ?? yangiOperationId() });
/** Texnik nazorat: qator bo'yicha qabul (20270302210000). Narx yo'q. */
export type QabulQator = import('./t2-tomon').HajmQator & {
  qoldiq_hajm: number | null;
  aosr_hujjat: Array<{ taqdim_id: number; nom: string; holat: string }>;
  lab: Array<{ protokol_id: number; raqam: string; sana: string | null; natija: string; document_id: number | null; varaqlar?: number[] | null }>;
  foto: number[];
  chizma: Array<{ taqdim_id: number; marka: string; varaq: string; revizya: number }>;
  /** 20270303182100 dan: yuborilgan AOSR ga tegishli sxema va sertifikatlar; eski serverda maydon yo'q. `document_id` — faqat fayl o'zi yuborilgan bo'lsa. */
  sxema?: Array<{ id: number; nom: string; raqam: string | null; varaq: string | null; sana: string; olchov_soni: number; chetda_soni: number; fayl_bor: boolean; document_id: number | null }>;
  sertifikat?: Array<{ id: number; material: string; turi: 'sertifikat' | 'pasport' | 'deklaratsiya' | null; raqam: string | null; sana: string | null; bergan: string | null; amal_gacha: string | null; natija: 'qabul' | 'izohli'; fayl_bor: boolean; document_id: number | null }>;
};
export type QabulMurojaat = { id: number; turi: string; sarlavha: string; muhimlik: Muhimlik; muddat: string | null; holat: string; joy: string | null; qator_id: number | null; meniki: boolean; raqam: string | null };
export type QabulJavob = { ruxsat: { smeta: boolean; f2: boolean; fakt: boolean; lab: boolean }; akt_soni: number; xulosa: { jami: number }; qatorlar: QabulQator[]; murojaatlar: QabulMurojaat[] };
export async function nazoratQabulOl(k: number, aloqaId: number, obyektId: number, offset = 0) {
  const r = await tomonOqi<QabulJavob>('nazorat_qabul', k, { aloqa_id: aloqaId, obyekt_id: obyektId, offset });
  if (r.ok && !(Array.isArray(r.natija?.qatorlar) && Array.isArray(r.natija.murojaatlar) && r.natija.ruxsat && r.natija.xulosa)) return { ok: false as const, error: 'Server javobi noto‘g‘ri', code: undefined };
  return r;
}
