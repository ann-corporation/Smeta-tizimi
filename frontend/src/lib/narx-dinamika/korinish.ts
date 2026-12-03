/**
 * NARX DINAMIKASI F5 — ko'rinish qoidalari (toza funksiyalar; React'siz, testlanadi).
 * Pul: QQS SIZ. Asosiy raqam USTAMASIZ; ustamali HAR DOIM «taxminiy» yorlig'i bilan (F4 shartnomasi, doc §4).
 * NULL != 0: noma'lum — «—» / «noma'lum»; joriy narxi noma'lum qism hech qachon 0 yoki «joriy» sifatida ko'rsatilmaydi.
 * Hisob bu yerda YO'Q: faqat serverdan kelgan raqamlarni formatlash va ulush/chiziq uchun foiz ajratish.
 */
import { t } from '../../i18n/til';
import { NOMALUM, foizMatni, hajmMatni, pulMatni } from '../format-yagona';
import type { NarxKeshHolati, NarxManba, NarxIshonch, NarxQamrov } from './tiplar';

/**
 * «narx kiritish» havolasi: ombor kirimi (prixod) formasi — OmborKiritish (F2 shu yerga narx maydonini qo'shadi).
 * Haqiqiy yo'l: /admin/logistika (reestr 'logistika', Ta'minot va sklad) -> TestSklad ('omborchi' tabi, sukut) -> OmborIshJoyi -> OmborKiritish.
 * Sahifa URL orqali tab/obyekt qabul QILMAYDI (tab holati lokal; sukut tab «Zayavkalar»), shuning uchun parametrsiz.
 */
export const NARX_KIRITISH_YOLI = '/admin/logistika';
export function narxKiritishHavolasi(_obyektId?: number | null): string {
  return NARX_KIRITISH_YOLI;
}

const son = (v: unknown): v is number => typeof v === 'number' && Number.isFinite(v);

/** Pul (QQS siz): null/NaN — «—». */
export const pul = (v: number | null | undefined): string => (son(v) ? pulMatni(v, 0) : NOMALUM);
/** Ishorali farq: +1 234 / -1 234 / 0; null — «—». */
export function farq(v: number | null | undefined): string {
  if (!son(v)) return NOMALUM;
  const m = pulMatni(v, 0);
  return v > 0 && m !== '0' ? '+' + m : m;
}
export const hajm = (v: number | null | undefined): string => (son(v) ? hajmMatni(v) : NOMALUM);
export function farqFoiz(v: number | null | undefined): string {
  if (!son(v)) return NOMALUM;
  const m = foizMatni(v);
  return v > 0 && !m.startsWith('0,0') ? '+' + m : m;
}
/** ISO sana -> «DD.MM.YYYY»; yo'q — «—». */
export function sanaMatni(s: string | null | undefined): string {
  const m = typeof s === 'string' ? /^(\d{4})-(\d{2})-(\d{2})/.exec(s) : null;
  return m ? `${m[3]}.${m[2]}.${m[1]}` : NOMALUM;
}

export function manbaYorliq(m: NarxManba | null | undefined): string {
  switch (m) {
    case 'protokol': return t('Protokol narxi');
    case 'xarid': return t('Haqiqiy xarid');
    case 'kp_katalog': return t('KP / katalog');
    case 'indeks': return t('Indeks bahosi');
    default: return NOMALUM;
  }
}
export function ishonchYorliq(i: NarxIshonch | null | undefined): string {
  switch (i) {
    case 'tasdiqlangan': return t('Tasdiqlangan');
    case 'kuzatilgan': return t('Kuzatilgan');
    case 'taxminiy': return t('Taxminiy');
    default: return t('Noma‘lum');
  }
}
export function eskirganYorliq(kun: number | null | undefined): string {
  return son(kun) ? t('{n} kun oldin', { n: kun }) : NOMALUM;
}

export function keshYorliq(k: NarxKeshHolati): { matn: string; chip: string } {
  if (k === 'toza') return { matn: t('Kesh: toza'), chip: 'fz-chip fz-chip--accent' };
  if (k === 'eskirgan') return { matn: t('Kesh: eskirgan'), chip: 'fz-chip fz-chip--warn' };
  return { matn: t('Kesh: yo‘q'), chip: 'fz-chip fz-chip--danger' };
}

/** Qamrov chizig'i: qolgan ish qiymati (|baza|) ichida — aniq ma'lum / indeks bahosi (taxminiy) / noma'lum ulush. null — qolgan ish qiymati 0 (ulush aniqlanmaydi). */
export interface QamrovChizigi { aniq: number; taxminiy: number; nomalum: number }
export function qamrovChizigi(q: NarxQamrov | null | undefined): QamrovChizigi | null {
  if (!q || !son(q.jami) || q.jami <= 0 || !son(q.malum) || !son(q.nomalum)) return null;
  const tax = son(q.taxminiy) ? Math.min(Math.max(q.taxminiy, 0), q.malum) : 0;
  const f = (x: number) => (x / q.jami) * 100;
  return { aniq: f(q.malum - tax), taxminiy: f(tax), nomalum: f(q.nomalum) };
}

/** Rahbar plitkasi (gateway `rahbar`): t2_narx_dinamika_rahbar_v1 javobi. */
export interface NarxRahbarObyekt { obyekt_id: number; nom: string | null; farq: number | null; ustamali_farq: number | null; nomalum_baza: number | null; malum_foiz: number | null; hisoblandi: string | null }
export interface NarxRahbarJavob {
  ok: true; kompaniya_id: number; hisob_sana: string;
  obyekt_soni: number; toza_soni: number; eskirgan_soni: number; yoq_soni: number;
  /** null — toza keshli obyekt yo'q (jami 0 EMAS, «noma'lum»). */
  jami: { qoldiq_farq_ustamasiz: number | null; ustamali_farq_taxminiy: number | null; ustamali_obyekt_soni: number; nomalum_baza: number | null } | null;
  obyektlar: NarxRahbarObyekt[];
  eskirgan_obyektlar: Array<{ obyekt_id: number; nom: string | null; kesh: 'eskirgan' | 'yoq' }>;
}

const obyektmi = (x: unknown): x is Record<string, unknown> => !!x && typeof x === 'object' && !Array.isArray(x);
const sonYoki = (x: unknown): number | null => {
  if (typeof x === 'string' && x.trim() !== '') { const n = Number(x); return Number.isFinite(n) ? n : null; }
  return son(x) ? x : null;
};
const sanoq = (x: unknown): number => { const n = sonYoki(x); return n != null && n >= 0 ? Math.trunc(n) : 0; };

/** Server javobini tekshiradi: buzuq/yo'q qism — null (0 emas). */
export function rahbarTozala(x: unknown): NarxRahbarJavob | null {
  if (!obyektmi(x) || x.ok !== true) return null;
  const j = obyektmi(x.jami) ? x.jami : null;
  const obs = Array.isArray(x.obyektlar) ? x.obyektlar.filter(obyektmi) : [];
  const esk = Array.isArray(x.eskirgan_obyektlar) ? x.eskirgan_obyektlar.filter(obyektmi) : [];
  return {
    ok: true, kompaniya_id: sanoq(x.kompaniya_id), hisob_sana: String(x.hisob_sana ?? ''),
    obyekt_soni: sanoq(x.obyekt_soni), toza_soni: sanoq(x.toza_soni), eskirgan_soni: sanoq(x.eskirgan_soni), yoq_soni: sanoq(x.yoq_soni),
    jami: j ? { qoldiq_farq_ustamasiz: sonYoki(j.qoldiq_farq_ustamasiz), ustamali_farq_taxminiy: sonYoki(j.ustamali_farq_taxminiy), ustamali_obyekt_soni: sanoq(j.ustamali_obyekt_soni), nomalum_baza: sonYoki(j.nomalum_baza) } : null,
    obyektlar: obs.map((o) => ({ obyekt_id: sanoq(o.obyekt_id), nom: typeof o.nom === 'string' ? o.nom : null, farq: sonYoki(o.farq), ustamali_farq: sonYoki(o.ustamali_farq),
      nomalum_baza: sonYoki(o.nomalum_baza), malum_foiz: sonYoki(o.malum_foiz), hisoblandi: typeof o.hisoblandi === 'string' ? o.hisoblandi : null })),
    eskirgan_obyektlar: esk.map((o) => ({ obyekt_id: sanoq(o.obyekt_id), nom: typeof o.nom === 'string' ? o.nom : null, kesh: o.kesh === 'yoq' ? 'yoq' : 'eskirgan' })),
  };
}
