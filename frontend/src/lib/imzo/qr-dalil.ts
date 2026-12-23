/**
 * lib/imzo/qr-dalil.ts - QR DALILI: kim, qachon (sana va soat), qanday imzolagan yoki tasdiqlagan, kim hali yo'q, nusxani kim chiqargan.
 * Manba: SQL `t2_nashr_dalil_v1` + tekshirilgan elektron imzolar (`t2_imzo`). Shlyuz shu yerda BITTA ro'yxat yasaydi; sayt, Android va Windows uni faqat chizadi.
 * Yozilmagan narsa o'ylab topilmaydi: ism yoki vaqt noma'lum bo'lsa null, ro'yxat bo'sh bo'lsa sababi matn bilan aytiladi. Shakl: docs/HUJJAT_ISHONCH.md §3.
 */
import type { QrTomon } from './qr-holat';

export type QadamHolat = 'bajarildi' | 'navbatda' | 'kutilmoqda' | 'qogozda' | 'rad' | 'yaroqsiz';
export type QrQadamYoli = {
  nom: string; holat: QadamHolat; holat_nom: string; kim: string | null; rol: string | null; tashkilot: string | null;
  /** To'liq vaqt (ISO) yoki faqat sana (`YYYY-MM-DD`, soat yozilmagan). Ikkalasi ham null - yozilmagan. */
  vaqt: string | null; sana: string | null; muddat: string | null; usul: string | null;
};
export type YoliHolat = 'bor' | 'qisman' | 'kutilmoqda' | 'yoq' | 'eski' | 'oqilmadi';
export type QrImzoYoli = {
  holat: YoliHolat; matn: string; qadamlar: QrQadamYoli[];
  chiqargan: { kim: string | null; tashkilot: string | null; vaqt: string | null };
  /** loyiha › shartnoma › obyekt (faqat tomonga). */
  yol: { tur: 'loyiha' | 'shartnoma' | 'obyekt'; nom: string }[];
  /** Faqat egasi kompaniyaning moliya huquqi bor xodimiga. null - ko'rsatilmaydi (0 EMAS). */
  summa: { qiymat: number; nom: string } | null;
};

export const YOLI_MATNI: Readonly<Record<YoliHolat, string>> = {
  bor: 'Tizimda yozilgan imzo va tasdiqlar.',
  qisman: 'Bir qismi imzolagan yoki tasdiqlagan, qolganlari hali yo‘q.',
  kutilmoqda: 'Hali hech kim imzolamagan yoki tasdiqlamagan.',
  yoq: 'Bu hujjat bo‘yicha tizimda imzo yoki tasdiq yozilmagan. Qog‘ozdagi imzolarni o‘zingiz tekshiring.',
  eski: 'Bu nusxa tekshiruv tizimidan oldin chiqarilgan yoki tizimdagi yozuvga bog‘lanmagan: kim va qachon imzolagani yozilmagan.',
  oqilmadi: 'Imzo va tasdiqlar tarixini hozir o‘qib bo‘lmadi. Bu imzo yo‘q degani emas.',
};
export const QADAM_NOMI: Readonly<Record<string, string>> = {
  topshirdi: 'Tasdiqlashga topshirdi', tekshirdi: 'Tekshirdi', tasdiqladi: 'Tasdiqladi', qaytardi: 'Tuzatishga qaytardi', bekor_qildi: 'Bekor qildi',
  qogoz_imzo: 'Qog‘ozda imzolangan', texnadzor_qabul: 'Texnik nazorat qabuli', imzoli_skan: 'Imzolangan nusxa skani yuklangan', komissiya: 'Komissiya a’zosi imzosi',
  shartnoma_imzo: 'Shartnomani imzoladi', zanjir: 'Tasdiqlash', imzo: 'Elektron imzo',
};
const KUTISH_NOMI: Readonly<Record<string, string>> = { tasdiqladi: 'Tasdiqlash' };
export const QADAM_HOLATI: Readonly<Record<QadamHolat, string>> = {
  bajarildi: 'Bajarilgan', navbatda: 'Hozir navbat unda', kutilmoqda: 'Hali yo‘q', qogozda: 'Qog‘ozdan tekshiring', rad: 'Qaytarilgan yoki rad etilgan', yaroqsiz: 'Imzo tekshiruvdan o‘tmadi',
};
export const USUL_NOMI: Readonly<Record<string, string>> = {
  hisob: 'Tizimda, o‘z hisobi bilan', yozilmagan: 'Kim va qachon tasdiqlagani yozilmagan (eski akt)', qogoz: 'Qog‘ozda', qogoz_skan: 'Qog‘ozda, skani tizimda bor',
  kod: 'Bir martalik kod bilan kirgan', havola: 'Havola orqali, shaxsi tekshirilmagan', tizim: 'Tizim ichidagi elektron imzo', eri: 'ERI (E-IMZO)',
};
export const ROL_NOMI: Readonly<Record<string, string>> = {
  boss: 'Rahbar', rahbar: 'Rahbar', director: 'Rahbar', admin: 'Administrator', superadmin: 'Administrator', pto: 'PTO', bugalter: 'Buxgalter', buyurtmachi: 'Buyurtmachi',
  texnadzor: 'Texnik nazorat', pudratchi: 'Pudratchi', bosh_pudratchi: 'Bosh pudratchi', subpudratchi: 'Subpudratchi', loyihachi: 'Loyihachi', prorab: 'Prorab', omborchi: 'Omborchi', brigadir: 'Brigadir',
};

const matn = (v: unknown): string | null => (typeof v === 'string' && v.trim() ? v.trim() : null);
const vaqtmi = (v: unknown): string | null => { const s = matn(v); return s && !Number.isNaN(Date.parse(s)) ? s : null; };
const obyekt = (v: unknown): Record<string, unknown> => (v && typeof v === 'object' && !Array.isArray(v) ? v as Record<string, unknown> : {});
const royxat = (v: unknown): Record<string, unknown>[] => (Array.isArray(v) ? v.map(obyekt) : []);
const rolNomi = (v: unknown) => { const r = matn(v); return r ? ROL_NOMI[r.toLowerCase()] ?? r : null; };
const HOLATLAR = Object.keys(QADAM_HOLATI);

type ImzoKirish = { imzolovchi?: unknown; rol?: unknown; imzolovchi_kompaniya?: unknown; nomidan_kompaniya?: unknown; usul?: unknown; vaqt?: unknown; holat?: unknown };
function imzoQadami(i: ImzoKirish): QrQadamYoli {
  const h = String(i.holat);
  const holat: QadamHolat = h === 'haqiqiy' || h === 'hujjat_almashtirilgan' ? 'bajarildi' : 'yaroqsiz';
  return {
    nom: QADAM_NOMI.imzo, holat, holat_nom: h === 'hujjat_ozgargan' || h === 'hujjat_ochirilgan' ? 'Imzodan keyin fayl o‘zgargan yoki o‘chirilgan' : QADAM_HOLATI[holat],
    kim: matn(i.imzolovchi), rol: rolNomi(i.rol), tashkilot: matn(i.nomidan_kompaniya) ?? matn(i.imzolovchi_kompaniya), vaqt: vaqtmi(i.vaqt), sana: null, muddat: null, usul: USUL_NOMI[String(i.usul)] ?? USUL_NOMI.tizim,
  };
}
function yoliQadami(e: Record<string, unknown>): QrQadamYoli | null {
  const tur = String(e.tur); const holat = String(e.holat) as QadamHolat;
  if (!Object.hasOwn(QADAM_NOMI, tur) || !HOLATLAR.includes(holat)) return null;   // tanilmagan bosqich taxmin qilinmaydi
  const kutadi = holat === 'kutilmoqda' || holat === 'navbatda';
  return {
    nom: (kutadi ? KUTISH_NOMI[tur] : null) ?? QADAM_NOMI[tur], holat, holat_nom: QADAM_HOLATI[holat], kim: matn(e.kim), rol: rolNomi(e.rol), tashkilot: matn(e.tashkilot),
    vaqt: vaqtmi(e.vaqt), sana: /^\d{4}-\d\d-\d\d$/.test(String(e.sana)) ? String(e.sana) : null, muddat: vaqtmi(e.muddat), usul: kutadi ? null : USUL_NOMI[String(e.usul)] ?? null,
  };
}
const ZANJIR_HOLAT: Readonly<Record<string, QadamHolat>> = { tasdiqlandi: 'bajarildi', rad: 'rad', qaytarildi: 'rad', navbat: 'navbatda', kutilmoqda: 'kutilmoqda' };
/** Server hali yangilanmagan: tomonga avvaldan qaytadigan tasdiqlash yo'lidan yig'iladi. */
const zanjirdan = (m: QrTomon | null): QrQadamYoli[] => (m?.zanjir?.qadamlar ?? [])
  .map((q) => yoliQadami({ tur: 'zanjir', holat: ZANJIR_HOLAT[q.holat] ?? 'kutilmoqda', usul: 'hisob', kim: q.kim, rol: q.rol, tashkilot: q.kompaniya, vaqt: q.vaqt, muddat: q.muddat }))
  .filter((q): q is QrQadamYoli => !!q);

const tartib = (q: QrQadamYoli) => (q.holat === 'navbatda' ? 2 : q.holat === 'kutilmoqda' || q.holat === 'qogozda' ? 3 : 1);
/** Sana (soatsiz) o'sha kunning oxirida turadi: soati bor yozuvlardan keyin. */
const payt = (q: QrQadamYoli) => (q.vaqt ? Date.parse(q.vaqt) : q.sana ? Date.parse(q.sana + 'T23:59:59+05:00') : Number.POSITIVE_INFINITY);

/**
 * `dalil` - `t2_nashr_dalil_v1` javobi yoki null (o'qilmadi / funksiya hali yo'q / nashrsiz imzo). `nashrsiz` - imzo QR i, manba yozuvi umuman yo'q.
 */
export function qrImzoYoli(dalil: Record<string, unknown> | null, imzolar: readonly ImzoKirish[], o: { tomon: QrTomon | null; kompaniya: string | null; chiqarilgan: string | null; nashrsiz?: boolean }): QrImzoYoli {
  const bor = dalil?.ok === true && Array.isArray(dalil.yoli);
  const yozuvlar = bor ? royxat(dalil!.yoli).map(yoliQadami).filter((q): q is QrQadamYoli => !!q) : zanjirdan(o.tomon);
  const qadamlar = [...imzolar.map(imzoQadami), ...yozuvlar].map((q, i) => ({ q, i }))
    .sort((a, b) => tartib(a.q) - tartib(b.q) || (tartib(a.q) === 1 ? payt(a.q) - payt(b.q) || 0 : 0) || a.i - b.i).map((x) => x.q);
  const tayyor = qadamlar.some((q) => q.holat === 'bajarildi'); const kutish = qadamlar.some((q) => q.holat === 'navbatda' || q.holat === 'kutilmoqda');
  const holat: YoliHolat = tayyor ? (kutish ? 'qisman' : 'bor') : kutish ? 'kutilmoqda' : qadamlar.length ? 'bor' : bor ? (dalil!.boglangan === true ? 'yoq' : 'eski') : o.nashrsiz ? 'yoq' : 'oqilmadi';
  const c = obyekt(dalil?.chiqargan);
  const s = bor && dalil!.summa != null && Number.isFinite(Number(dalil!.summa)) ? Number(dalil!.summa) : null;
  return {
    holat, matn: YOLI_MATNI[holat], qadamlar,
    chiqargan: { kim: matn(c.kim) ?? (bor ? null : o.tomon?.chiqargan ?? null), tashkilot: matn(c.tashkilot) ?? o.kompaniya, vaqt: vaqtmi(c.vaqt) ?? o.chiqarilgan },
    yol: bor ? royxat(dalil!.yol).flatMap((y) => (matn(y.nom) && (y.tur === 'loyiha' || y.tur === 'shartnoma' || y.tur === 'obyekt') ? [{ tur: y.tur, nom: matn(y.nom)! }] : [])) : [],
    summa: s == null ? null : { qiymat: s, nom: 'Qatorlar jami (ustamasiz, QQSsiz)' },
  };
}
