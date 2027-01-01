/**
 * kamchilik.ts - YAGONA KAMCHILIK RO'YXATI (punch list) uchun sof mantiq: tarmoq yo'q, DB yo'q, pul yo'q.
 * Yangi jadval yo'q: mavjud manbalar o'z o'qish funksiyalari bilan o'qiladi va bitta shaklga keltiriladi:
 *   - eslatmalar (t2_tomon_murojaat: remark / predpisaniya; texnadzor, buyurtmachi, muallif nazorati, laboratoriya avtomatik) -> 'remark' | 'predpisaniya' | 'lab'
 *   - UK topshirish / kafolat davridagi nuqsonlar (t2_bitim_nuqson, bitim qatori) -> 'nuqson'
 *   - oddiy shartnoma bo'yicha yakuniy qabuldan keyingi nuqsonlar (o'sha jadval, shartnoma qatori) -> 'kafolat'
 * Nusxa ko'chirilmaydi, hech narsa yozilmaydi: yopish/javob berish asl modul orqali (havola `havola`).
 * Noma'lum maydon null (0 emas): foto soni noma'lum bo'lsa null.
 */
import type { Eslatma } from '../../api/t2-nazorat';
import type { Nuqson, Taraf } from '../bitim/uk-topshirish';
import { tarafga } from '../bitim/uk-topshirish';
import type { KafolatNuqson } from './kafolat';
import type { TomonRol } from '../bitim/bitim';
import { muddatHolati, type PredpisaniyaHolat } from '../nazorat/predpisaniya';
import type { HseChora } from '../hse/kengaytma';

export type KamchilikManba = 'remark' | 'predpisaniya' | 'lab' | 'nuqson' | 'kafolat' | 'hse';
export const MANBALAR: readonly KamchilikManba[] = ['remark', 'predpisaniya', 'lab', 'nuqson', 'kafolat', 'hse'];
export type KamchilikHolat = 'ochiq' | 'tekshiruvda' | 'yopilgan' | 'rad';

export type Kamchilik = {
  /** Noyob kalit: `<manba-jadval>:<id>`. */
  kalit: string;
  manba: KamchilikManba;
  obyektId: number | null;
  /** Joy / bo'lim matni (manbada nima yozilgan bo'lsa). */
  joy: string | null;
  /** Smeta qatori (bor bo'lsa). */
  qatorId: number | null;
  qatorMatn: string | null;
  sarlavha: string;
  matn: string | null;
  fotoSoni: number | null;
  bildirgan: string | null;
  /** YYYY-MM-DD */
  sana: string | null;
  muddat: string | null;
  masul: string | null;
  holat: KamchilikHolat;
  /** Mening kompaniyam tuzatishi kerakmi. null - aniqlab bo'lmadi. */
  menga: boolean | null;
  muhimlik: string | null;
  /** Asl yozuvga havola (yopish/javob shu modulda). */
  havola: string;
};

export type ManbaNomi = 'eslatmalar' | 'nuqsonlar' | 'kafolat' | 'hse';
export type YetishmaydiManba = { manba: ManbaNomi; sabab: string };
export type KamchilikToplam = { royxat: Kamchilik[]; yetishmaydi: YetishmaydiManba[]; toliqEmas: boolean };

const kun = (v: string | null | undefined): string | null => {
  const m = typeof v === 'string' ? /^(\d{4}-\d{2}-\d{2})/.exec(v) : null;
  return m ? m[1] : null;
};

/* ───── Eslatma (remark / predpisaniya) -> Kamchilik ───── */
export function eslatmaDan(e: Eslatma, obyektId: number | null): Kamchilik {
  const manba: KamchilikManba = e.manba === 'lab_avto' ? 'lab' : e.turi === 'predpisaniya' ? 'predpisaniya' : 'remark';
  const holat: KamchilikHolat = e.holat === 'bajarildi' ? 'tekshiruvda' : e.holat === 'yopildi' ? 'yopilgan' : e.holat === 'ochiq' || e.holat === 'qoralama' ? 'ochiq' : 'rad';
  const qatorMatn = [e.qator_kod, e.qator_nom].filter((x) => x && String(x).trim()).join(' ') || null;
  return {
    kalit: `murojaat:${e.id}`, manba, obyektId: e.obyekt_id ?? obyektId, joy: e.joy ?? null, qatorId: e.qator_id ?? null, qatorMatn,
    sarlavha: e.sarlavha, matn: e.matn ?? null, fotoSoni: Number.isFinite(e.foto_soni) ? e.foto_soni : null,
    bildirgan: null, sana: kun(e.yaratildi), muddat: kun(e.muddat), masul: null,
    holat, menga: typeof e.menga === 'boolean' ? e.menga : null, muhimlik: e.muhimlik ?? null,
    havola: `/admin/murojaatlar?id=${e.id}&yonalish=${e.menga ? 'menga' : 'mendan'}`,
  };
}

const nuqsonHolati = (h: Nuqson['holat']): KamchilikHolat => (h === 'bartaraf' ? 'tekshiruvda' : h === 'tasdiqlandi' ? 'yopilgan' : h === 'bekor' ? 'rad' : 'ochiq');

/* ───── Bitim nuqsoni -> Kamchilik ───── */
export function nuqsonDan(n: Nuqson, bitimRoli: TomonRol | null, obyektId: number | null): Kamchilik {
  const holat = nuqsonHolati(n.holat);
  const mening: Taraf | null = bitimRoli ? tarafga(bitimRoli) : null;
  return {
    kalit: `bitim_nuqson:${n.id}`, manba: 'nuqson', obyektId, joy: n.joy ?? null, qatorId: null, qatorMatn: null,
    sarlavha: n.sarlavha, matn: n.tavsif ?? null, fotoSoni: null, bildirgan: n.bildirgan_nom || null, sana: kun(n.yaratildi), muddat: kun(n.muddat),
    masul: n.masul_nom ?? null,
    holat, menga: mening ? n.masul_tomon === mening : null, muhimlik: null,
    havola: `/admin/bitimlar?bitim=${n.bitim_id ?? ''}`,
  };
}

/* ───── Shartnoma bo'yicha kafolat nuqsoni -> Kamchilik ───── */
export function kafolatDan(n: KafolatNuqson): Kamchilik {
  return {
    kalit: `bitim_nuqson:${n.id}`, manba: 'kafolat', obyektId: n.obyekt_id, joy: n.joy, qatorId: null, qatorMatn: null,
    sarlavha: n.sarlavha, matn: n.tavsif, fotoSoni: null, bildirgan: n.bildirgan_nom || null, sana: kun(n.aniqlangan_sana), muddat: kun(n.muddat), masul: n.masul_nom,
    // Pudratchi biz bo'lgan shartnomada biz tuzatamiz; subpudrat shartnomasida subpudratchi.
    holat: nuqsonHolati(n.holat), menga: n.yonalish === 'debitor', muhimlik: null,
    havola: `/admin/shartnoma-liniya?shartnoma=${n.shartnoma_id}&kafolat=1`,
  };
}

/* ───── Mehnat muhofazasi chorasi (t2_hse_chora: hodisa tergovi, naryad, tekshiruv) -> Kamchilik ───── */
export function hseChoraDan(c: HseChora, obyektId: number | null): Kamchilik {
  const holat: KamchilikHolat = c.holat === 'bajarildi' ? 'yopilgan' : c.holat === 'bekor' ? 'rad' : 'ochiq';
  const manbaNomi = c.manba === 'hodisa' ? 'Hodisa tergovi chorasi' : c.manba === 'naryad' ? 'Naryad-dopusk chorasi' : 'Mehnat muhofazasi tekshiruvi';
  return {
    kalit: `hse_chora:${c.id}`, manba: 'hse', obyektId: c.obyektId ?? obyektId, joy: null, qatorId: null, qatorMatn: null,
    sarlavha: c.matn, matn: c.izoh, fotoSoni: null, bildirgan: manbaNomi, sana: null, muddat: c.muddat, masul: c.masul,
    holat, menga: true, muhimlik: null, havola: '/admin/hr?tab=mehnat&bolim=bugun',
  };
}

/* ───── Muddat / hisoblagich ───── */
const PRED_HOLAT: Record<KamchilikHolat, PredpisaniyaHolat> = { ochiq: 'ochiq', tekshiruvda: 'bajarildi', yopilgan: 'yopildi', rad: 'bekor' };
export const kechikkanmi = (k: Pick<Kamchilik, 'holat' | 'muddat'>, bugun: string): boolean =>
  muddatHolati({ holat: PRED_HOLAT[k.holat], muddat: k.muddat }, bugun) === 'otgan';

export type Hisoblagich = { ochiq: number; kechikkan: number; tekshiruvda: number };
/** «Ochiq» = hali yopilmagan va bekor emas (tekshiruvda ham ochiq ish hisoblanadi); «tekshiruvda» - tuzatilgan, tekshiruv kutmoqda. */
export function hisoblagich(r: readonly Kamchilik[], bugun: string): Hisoblagich {
  return {
    ochiq: r.filter((k) => k.holat === 'ochiq' || k.holat === 'tekshiruvda').length,
    kechikkan: r.filter((k) => kechikkanmi(k, bugun)).length,
    tekshiruvda: r.filter((k) => k.holat === 'tekshiruvda').length,
  };
}

export type Filtr = { menga?: boolean; kechikkan?: boolean; manba?: KamchilikManba | ''; joy?: string; yopiqlarniKorsat?: boolean };
export function filtrla(r: readonly Kamchilik[], f: Filtr, bugun: string): Kamchilik[] {
  return r.filter((k) => (f.yopiqlarniKorsat || k.holat === 'ochiq' || k.holat === 'tekshiruvda')
    && (!f.menga || k.menga === true) && (!f.kechikkan || kechikkanmi(k, bugun))
    && (!f.manba || k.manba === f.manba) && (!f.joy || (k.joy ?? '') === f.joy));
}
/** Bo'lim/joy filtri variantlari (manbada yozilgan matn, bo'sh joylar tushadi). */
export const joylar = (r: readonly Kamchilik[]): string[] => [...new Set(r.map((k) => (k.joy ?? '').trim()).filter(Boolean))].sort((a, b) => a.localeCompare(b));

/** Tartib: muddati o'tganlar, keyin muddat bo'yicha (muddatsiz oxirda), keyin id. */
export function tartiblash(r: readonly Kamchilik[], bugun: string): Kamchilik[] {
  const og = (k: Kamchilik) => (kechikkanmi(k, bugun) ? 0 : 1);
  return [...r].sort((a, b) => og(a) - og(b) || (a.muddat ?? '9999-12-31').localeCompare(b.muddat ?? '9999-12-31') || a.kalit.localeCompare(b.kalit));
}

/** Birlashtirish: kalit bo'yicha takrorlar tushadi; yetishmagan manbalar ro'yxatda qoladi. */
export function birlashtir(qismlar: Kamchilik[][], yetishmaydi: YetishmaydiManba[], toliqEmas: boolean): KamchilikToplam {
  const m = new Map<string, Kamchilik>();
  for (const q of qismlar) for (const k of q) if (!m.has(k.kalit)) m.set(k.kalit, k);
  return { royxat: [...m.values()], yetishmaydi, toliqEmas };
}

/* ───── Eksport: mavjud `nuqson_dalolatnoma` shabloni (Дефектный акт / ведомость) kirishi ───── */
const RU_HOLAT: Record<KamchilikHolat, string> = { ochiq: 'не устранено', tekshiruvda: 'устранено, ожидает проверки', yopilgan: 'закрыто', rad: 'отменено' };
export function shablonKirishi(r: readonly Kamchilik[], p: { obyekt: string | null; sana: string }) {
  return {
    obyekt: p.obyekt, sana: p.sana, raqam: null as string | null,
    nuqsonlar: r.filter((k) => k.holat === 'ochiq' || k.holat === 'tekshiruvda').map((k) => ({
      matn: `${[k.sarlavha, k.matn].filter(Boolean).join('. ')} [${RU_HOLAT[k.holat]}]`,
      joy: [k.joy, k.qatorMatn].filter(Boolean).join(' / ') || null,
      muddat: k.muddat,
    })),
    xulosa: null as string | null,
  };
}
