/**
 * davlat-nazorat.ts - DAVLAT QURILISH NAZORATI (GASN / Davarxitektqurilishnazorat inspeksiyasi) uchun sof mantiq. React ham, DB ham yo'q.
 * Yangi mexanizm EMAS: inspeksiya = tomon (t2_yonalish 'inspeksiya'), obyekt unga aloqa + grant orqali ochiladi, predpisaniya = mavjud
 * t2_tomon_murojaat (turi 'predpisaniya'), natijani qabul/rad = mavjud murojaat_qaror. Bu yerda faqat:
 *  - PULSIZ proyeksiya (inspektor va laboratoriya hech qachon narx/smeta puli/tijorat ma'lumotini ko'rmaydi: allow-list, deny emas);
 *  - ijro hujjatlari to'plami holati (AOSR, laboratoriya protokollari: bor / yetishmaydi);
 *  - pudratchi kartasi uchun predpisaniya qatorlari va «yopish uchun nima kerak» qadamlari.
 * NULL noma'lum - 0 emas. Sana Toshkent: chaqiruvchi bugunToshkent() beradi.
 */
import { kechikkanKun, muddatHolati, type MuddatHolati, type PredpisaniyaHolat } from './predpisaniya';

export const DAVLAT_ROL = 'inspeksiya';
export const davlatAloqami = (rol: string | null | undefined): boolean => rol === DAVLAT_ROL;

/** API chegarasi (qoida 16): kutilgan ro'yxat massiv bo'lmasa - oddiy xato; sahifani yiqitmaydi. */
export function royxatKerak<T>(v: unknown, nom: string): T[] {
  if (!Array.isArray(v)) throw new Error(`${nom}: server ro‘yxat qaytarmadi`);
  return v as T[];
}

/** Pulga o'xshash kalit nomlari: faqat TEST va ish vaqtidagi tekshiruv uchun (proyeksiya allow-list, bu ro'yxat himoya emas, isbot). */
const PUL_KALIT = /(^|_)(summa|narx|narxi|jami|ustama|ustamali|nds|qqs|pul|qarz|tolov|invoys|hisob|foyda|marja|tannarx|usd|shartnoma|smeta|f2|pryamye|podval|itogo\d?|vsego|ish_haqi|oylik)(_|$)/i;

/** Ob'ektning (chuqur) pulga o'xshash kalit yo'llari. Bo'sh massiv = pul maydoni yo'q. */
export function pulKalitlari(v: unknown, yol = ''): string[] {
  if (v == null || typeof v !== 'object') return [];
  if (Array.isArray(v)) return v.flatMap((x, i) => pulKalitlari(x, `${yol}[${i}]`));
  const chiq: string[] = [];
  for (const [k, x] of Object.entries(v as Record<string, unknown>)) {
    const y = yol ? `${yol}.${k}` : k;
    if (PUL_KALIT.test(k)) chiq.push(y);
    chiq.push(...pulKalitlari(x, y));
  }
  return chiq;
}

/** Inspektorga ko'rinadigan obyekt: faqat nom/tomon/hujjat navbati. shartnoma va f2 (pul) HECH QACHON o'tmaydi. */
export type PulsizObyekt = {
  aloqa_id: number; qarshi_kompaniya_id: number; qarshi_nom: string; qarshi_rol: string;
  obyekt_id: number; obyekt_nom: string; kutayotgan_taqdim: number;
};
type XomObyekt = Partial<Record<keyof PulsizObyekt, unknown>>;
const son = (v: unknown): number => (typeof v === 'number' && Number.isFinite(v) ? v : Number(v) || 0);
export function pulsizObyektlar(v: unknown): PulsizObyekt[] {
  return royxatKerak<XomObyekt>(v, 'obyektlar').map((o) => ({
    aloqa_id: son(o.aloqa_id), qarshi_kompaniya_id: son(o.qarshi_kompaniya_id), qarshi_nom: String(o.qarshi_nom ?? ''), qarshi_rol: String(o.qarshi_rol ?? ''),
    obyekt_id: son(o.obyekt_id), obyekt_nom: String(o.obyekt_nom ?? ''), kutayotgan_taqdim: son(o.kutayotgan_taqdim),
  }));
}

/** Laboratoriya natijasi uchinchi tomonga (inspektor): faqat natija maydonlari; summa, invoys, qarz, hisob o'tmaydi. */
export type PulsizLabNatija = {
  id: number; sinov_turi: string; sinov_nom: string; natija: 'mos' | 'mos_emas' | 'nomalum'; protokol_raqam: string | null; protokol_sana: string | null;
  xulosa: string | null; obyekt_id: number; obyekt_nom: string | null; konstruksiya: string | null; qayta_sinov: boolean;
};
type XomLab = Partial<Record<keyof PulsizLabNatija, unknown>>;
const matnYoki = (v: unknown): string | null => (v == null || v === '' ? null : String(v));
export function pulsizLabNatijalar(v: unknown): PulsizLabNatija[] {
  return royxatKerak<XomLab>(v, 'laboratoriya natijalari').map((x) => ({
    id: son(x.id), sinov_turi: String(x.sinov_turi ?? ''), sinov_nom: String(x.sinov_nom ?? ''),
    // «nomalum» HECH QACHON «mos» emas: noma'lum qiymat shunday qoladi.
    natija: x.natija === 'mos' ? 'mos' : x.natija === 'mos_emas' ? 'mos_emas' : 'nomalum',
    protokol_raqam: matnYoki(x.protokol_raqam), protokol_sana: matnYoki(x.protokol_sana), xulosa: matnYoki(x.xulosa),
    obyekt_id: son(x.obyekt_id), obyekt_nom: matnYoki(x.obyekt_nom), konstruksiya: matnYoki(x.konstruksiya), qayta_sinov: x.qayta_sinov === true,
  }));
}

/* ───── Ijro hujjatlari to'plami (AOSR + laboratoriya) ───── */
export type AosrQator = { holat: string; ochiq_remark: number; lab_nomos?: number; lab_kutilmoqda?: number; lab_soni?: number };
export type HujjatYetishmaydi = { kalit: 'aosr_kutmoqda' | 'aosr_remark' | 'lab_yoq' | 'lab_nomos' | 'lab_kutilmoqda'; soni: number };
export type HujjatToplami = {
  aosr: { soni: number; qabul: number; kutmoqda: number };
  lab: { soni: number; mos: number; mos_emas: number; nomalum: number };
  yetishmaydi: HujjatYetishmaydi[];
  /** Ijro jurnallari (umumiy ish jurnali, beton ishlari jurnali...) tizimda reestr emas: inspektorga ochilmaydi. */
  jurnallar: 'ochilmagan';
};
const n0 = (v: unknown): number => (typeof v === 'number' && Number.isFinite(v) ? v : 0);

export function hujjatToplami(aosr: readonly AosrQator[], lab: ReadonlyArray<{ natija: string }>): HujjatToplami {
  const qabul = aosr.filter((a) => a.holat === 'qabul').length;
  const yet: HujjatYetishmaydi[] = [];
  const kutmoqda = aosr.length - qabul;
  if (kutmoqda > 0) yet.push({ kalit: 'aosr_kutmoqda', soni: kutmoqda });
  const remark = aosr.reduce((s, a) => s + (n0(a.ochiq_remark) > 0 ? 1 : 0), 0);
  if (remark > 0) yet.push({ kalit: 'aosr_remark', soni: remark });
  // lab_soni aniq 0 bo'lsagina «protokol yo'q»; maydon yo'q (eski server) = noma'lum, yetishmaydi deb hisoblanmaydi.
  const labYoq = aosr.filter((a) => typeof a.lab_soni === 'number' && a.lab_soni === 0).length;
  if (labYoq > 0) yet.push({ kalit: 'lab_yoq', soni: labYoq });
  const nomos = aosr.reduce((s, a) => s + n0(a.lab_nomos), 0);
  if (nomos > 0) yet.push({ kalit: 'lab_nomos', soni: nomos });
  const kutil = aosr.reduce((s, a) => s + n0(a.lab_kutilmoqda), 0);
  if (kutil > 0) yet.push({ kalit: 'lab_kutilmoqda', soni: kutil });
  return {
    aosr: { soni: aosr.length, qabul, kutmoqda },
    lab: { soni: lab.length, mos: lab.filter((x) => x.natija === 'mos').length, mos_emas: lab.filter((x) => x.natija === 'mos_emas').length, nomalum: lab.filter((x) => x.natija !== 'mos' && x.natija !== 'mos_emas').length },
    yetishmaydi: yet,
    jurnallar: 'ochilmagan',
  };
}

/* ───── Predpisaniya qatorlari (pudratchi kartasi va inspektor ro'yxati) ───── */
export type PredEslatma = {
  id: number; sarlavha: string; matn?: string | null; muhimlik: string; muddat: string | null; holat: 'ochiq' | 'bajarildi' | 'yopildi' | 'bekor' | string; raund: number;
  foto_soni?: number | null; yaratildi: string; obyekt_id?: number | null; joy?: string | null;
};
export type YopishQadam = { kalit: 'bartaraf_foto' | 'qayta_tekshiruv' | 'yopildi'; bajarildi: boolean };
export type PredQator = {
  id: number; sarlavha: string; muddat: string | null; holat: string; raund: number; muhimlik: string; muddatHolati: MuddatHolati; kechikkanKun: number;
  qadamlar: YopishQadam[]; keyingi: YopishQadam['kalit'] | null;
};

/** «Yopish uchun nima kerak»: server qoidasiga mos (predpisaniya foto bilan «bajarildi» bo'ladi, keyin beruvchi qabul qiladi). */
export function yopishQadamlari(holat: string): YopishQadam[] {
  const bajarildi = holat === 'bajarildi' || holat === 'yopildi';
  const yopildi = holat === 'yopildi';
  return [
    { kalit: 'bartaraf_foto', bajarildi },
    { kalit: 'qayta_tekshiruv', bajarildi: yopildi },
    { kalit: 'yopildi', bajarildi: yopildi },
  ];
}

export function predQator(e: PredEslatma, bugun: string): PredQator {
  const h: PredpisaniyaHolat = e.holat === 'ochiq' || e.holat === 'bajarildi' || e.holat === 'yopildi' || e.holat === 'bekor' ? e.holat : 'ochiq';
  const q = { holat: h, muddat: e.muddat };
  const qadamlar = yopishQadamlari(e.holat);
  return {
    id: e.id, sarlavha: e.sarlavha, muddat: e.muddat, holat: e.holat, raund: e.raund, muhimlik: e.muhimlik,
    muddatHolati: muddatHolati(q, bugun), kechikkanKun: kechikkanKun(q, bugun),
    qadamlar, keyingi: e.holat === 'bekor' ? null : (qadamlar.find((x) => !x.bajarildi)?.kalit ?? null),
  };
}

/** Pudratchi kartasi: ochiqlar (eng kechikkani birinchi) va yopilganlar; muddatsiz ochiq - oxirida. */
export function davlatKarta(royxat: readonly PredEslatma[], bugun: string): {
  ochiq: PredQator[]; yopilgan: PredQator[]; jami: { ochiq: number; kechikkan: number; tekshiruvda: number }; yozilganKunlar: string[];
} {
  const hammasi = royxat.map((e) => predQator(e, bugun));
  const ochiq = hammasi.filter((q) => q.holat === 'ochiq' || q.holat === 'bajarildi')
    .sort((a, b) => b.kechikkanKun - a.kechikkanKun || (a.muddat ?? '9999').localeCompare(b.muddat ?? '9999') || a.id - b.id);
  const yopilgan = hammasi.filter((q) => q.holat === 'yopildi' || q.holat === 'bekor').sort((a, b) => b.id - a.id);
  const kunlar = [...new Set(royxat.map((e) => e.yaratildi.slice(0, 10)).filter((x) => /^\d{4}-\d{2}-\d{2}$/.test(x)))].sort().reverse();
  return {
    ochiq, yopilgan,
    jami: { ochiq: ochiq.length, kechikkan: ochiq.filter((q) => q.muddatHolati === 'otgan').length, tekshiruvda: ochiq.filter((q) => q.holat === 'bajarildi').length },
    yozilganKunlar: kunlar,
  };
}
