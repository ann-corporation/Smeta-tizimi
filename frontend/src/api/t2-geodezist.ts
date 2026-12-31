/**
 * t2-geodezist.ts — syomkadan hajm va cho'kish kuzatuvi (20270304120000, 20270304120100). O'qish /api/sb, yozish /api/sb-yoz (functions/_shared/sifat-yuk.ts).
 * Fakt bu yerdan YOZILMAYDI: `hajmHolat('taklif')` hajmni prorabning «Tasdiqlash kutilmoqda» ro'yxatiga qo'yadi.
 */
import { yangiOperationId } from './supabase';
import { SIFAT_XATO, SIFAT_YOQ_SABAB, sbOqish, sifatYoz, type SifatYozNatija } from './t2-sifat';
import { chokishOqi, type Chokish } from '../lib/quruvchi/geodezist-chokish';
import { hajmRoyxatOqi, kiritmaOqi, kiritmaYuki, obyektmi, type HajmIsh, type HajmYozuv, type HajmUsul, type Kiritma, type Olchov, type Sirt } from '../lib/quruvchi/geodezist-hajm';

/** Shu bo'limlarning xato kodlari → odam tili; qolgani umumiy ro'yxatdan. */
export const GEO_XATO: Readonly<Record<string, string>> = {
  ...SIFAT_XATO,
  JOY_KERAK: 'Joy nomini yozing (masalan: kotlovan, PK 0–PK 5)',
  SANA_NOTOGRI: 'Sana kelajakda bo‘lmasin, oldingi syomka sanasi hozirgisidan oldin bo‘lsin.',
  FAYL_KERAK: 'Boshqa dastur natijasi uchun hisob faylini biriktiring.',
  HISOB_OTMETKA: 'Bitta otmetkasi yozilmagan nuqta bor. Yozing yoki «tashqarida» deb belgilang.',
  HISOB_SHAKL: 'O‘lchamlar to‘liq emas: setka qadami, kesimlar tartibi yoki maydonni tekshiring.',
  HISOB_SON: 'Raqamlardan biri noto‘g‘ri yozilgan.',
  HISOB_QALINLIK: 'Qatlam usti otmetkasi tagidan past chiqdi. Otmetkalarni tekshiring.',
  OLCHOV_YOQ: 'Bu hisobda tanlangan tomon (qazish, to‘kish yoki maydon) hajmi yo‘q.',
  QISM_KOP: 'Qism umumiy hajmdan katta bo‘lmasin.',
  BIRLIK_MOS_EMAS: 'Ish birligi tanlangan o‘lchovga to‘g‘ri kelmaydi (hajm: m³ yoki t, maydon: m²).',
  ZICHLIK_KERAK: 'Tonnaga o‘tkazish uchun zichlikni va uning manbasini yozing.',
  TAKLIF_BOR: 'Bu ish bo‘yicha taklif allaqachon yuborilgan.',
  LOYIHA_SIRTI: 'Loyiha sirtigacha hisoblangan hajm reja: faktga taklif qilinmaydi.',
  KUTAYOTGAN_BOR: 'Shu davrda bu ish bo‘yicha tasdiq kutayotgan boshqa hajm bor. Avval prorab uni hal qilsin, keyin yuboring.',
  FAKTGA_OTGAN: 'Hajm faktga o‘tgan. Avval prorab faktni bekor qilsin.',
  TOPILMADI: 'Yozuv topilmadi yoki bekor qilingan.',
  MARKA_KERAK: 'Marka nomini yozing.',
  MARKA_BAND: 'Bu nomli marka shu obyektda bor.',
  MARKA_BEGONA: 'Marka topilmadi. Ro‘yxatni yangilang.',
  MARKA_YOQOLGAN: 'Yo‘qolgan markaga o‘lchov yozib bo‘lmaydi.',
  MARKA_OLCHANGAN: 'Bu markada o‘lchov bor: o‘chirilmaydi, «yo‘qolgan» deb belgilang.',
  CHEGARA_MANBA: 'Chegara loyihadan olinadi: qaysi varaq yoki hujjatdan ekanini yozing.',
  REPER_KERAK: 'Qaysi reperdan o‘lchanganini yozing.',
  OLCHOV_KERAK: 'Kamida bitta markaning otmetkasini yozing.',
  SANA_BAND: 'Bu kunda o‘lchov sikli bor.',
};
const yoz = (yuk: Record<string, unknown>) => sifatYoz(yuk, SIFAT_YOQ_SABAB, GEO_XATO);

export type GeoOqish<T> = { ok: true; data: T; xom: unknown } | { ok: false; code: string | null; xato: string };
const SHAKL = 'Server javobi kutilgan shaklda emas';
async function oqi<T>(soro: string, kid: number, oid: number, f: (j: unknown) => T | null, qoshimcha?: Record<string, unknown>): Promise<GeoOqish<T>> {
  const r = await sbOqish(soro, kid, oid, qoshimcha);
  if (!r.ok) { const code = r.code ?? null; return { ok: false, code, xato: r.yoq ? SIFAT_YOQ_SABAB : code === 'NETWORK' ? 'Internet yo‘q yoki server javob bermadi' : (code && GEO_XATO[code]) || r.sabab }; }
  const code = obyektmi(r.natija) && r.natija.ok !== true && typeof r.natija.code === 'string' ? r.natija.code : null; const d = f(r.natija);
  return d ? { ok: true, data: d, xom: r.natija } : { ok: false, code, xato: (code && GEO_XATO[code]) || SHAKL };
}
export type HajmRoyxat = { yozuvlar: HajmYozuv[]; ishlar: HajmIsh[] };
export const hajmlarOl = (kid: number, oid: number): Promise<GeoOqish<HajmRoyxat>> => oqi('aosr_ijro_geodezist_hajm_v1', kid, oid, hajmRoyxatOqi);
export const chokishOl = (kid: number, oid: number): Promise<GeoOqish<Chokish>> => oqi('aosr_ijro_geodezist_chokish_v1', kid, oid, chokishOqi);
export const hajmKiritmaOl = (kid: number, oid: number, y: { id: number; usul: HajmUsul }): Promise<GeoOqish<Kiritma>> =>
  oqi('aosr_ijro_geodezist_hajm_v1', kid, oid, (j) => (obyektmi(j) && j.ok === true ? kiritmaOqi(y.usul, j.kiritma) : null), { yozuv_id: y.id });

export type AsbobYuki = { asbob_nom: string; asbob_raqam?: string; asbob_tekshiruv_sana: string; asbob_amal_gacha: string; bajardi_fio: string };
export type HajmYuki = AsbobYuki & { raqam: string; sana: string; oldingi_sana?: string; joy: string; sirt_1: Sirt; sirt_2: Sirt; izoh?: string; kiritma: Kiritma };
type Joy = { kompaniyaId: number; obyektId: number; documentId?: number | null; operationId?: string };
export const hajmYoz = (p: Joy & { forma: HajmYuki }): Promise<SifatYozNatija> => yoz({ amal: 'aosr_ijro_hajm_yoz_v1', kompaniya_id: p.kompaniyaId, obyekt_id: p.obyektId, document_id: p.documentId ?? null,
  malumot: { ...p.forma, usul: p.forma.kiritma.usul, kiritma: kiritmaYuki(p.forma.kiritma) }, operation_id: p.operationId ?? yangiOperationId() });
export type BogYuki = { qator_id: number; olchov: Olchov; qism?: string; zichlik?: string; zichlik_manba?: string };
export const hajmHolat = (p: { kompaniyaId: number; hajmId: number } & ({ amal: 'bogla' | 'taklif'; malumot: BogYuki } | { amal: 'bekor'; malumot: { sabab: string } })): Promise<SifatYozNatija> =>
  yoz({ amal: 'aosr_ijro_hajm_holat_v1', kompaniya_id: p.kompaniyaId, hajm_id: p.hajmId, hajm_amal: p.amal, malumot: p.malumot, operation_id: yangiOperationId() });

export type SiklYuki = AsbobYuki & { sana: string; reper: string; yuklama?: string; izoh?: string; olchovlar: { marka_id: number; h: string; izoh?: string }[] };
export type MarkaYuki = { id?: number; nom: string; joy?: string; chegara_mm?: string; chegara_manba?: string };
export type ChokishYuki = { amal: 'olchov'; malumot: SiklYuki } | { amal: 'markalar'; malumot: { markalar: MarkaYuki[] } } | { amal: 'marka_holat'; malumot: { marka_id: number; holat: 'yoqolgan' | 'bekor'; sana?: string; sabab: string } }
  | { amal: 'bekor'; malumot: { yozuv_id: number; sabab: string } };
export const chokishYoz = (p: Joy & { forma: ChokishYuki }): Promise<SifatYozNatija> => yoz({ amal: 'aosr_ijro_chokish_yoz_v1', kompaniya_id: p.kompaniyaId, obyekt_id: p.obyektId, document_id: p.documentId ?? null,
  chokish_amal: p.forma.amal, malumot: p.forma.malumot, operation_id: p.operationId ?? yangiOperationId() });
