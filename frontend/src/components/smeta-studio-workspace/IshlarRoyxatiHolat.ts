/**
 * Ishlar ro‘yxati oynasining holati: oynani yopib-ochganda (va sahifa yangilanganda) tuzatishlar yo‘qolmaydi.
 * Kalit: kompaniya + qoralama + katalog nashri (tanlangan normalar id si shu nashrga tegishli).
 */
import { t } from '../../i18n/til';
import type { EstimateDoc } from '../../lib/smeta-studio/model';
import type { OtkazilganSatr, RoyxatIshi, RoyxatManba, RoyxatNatija, RoyxatQatori } from '../../lib/smeta-royxat/turlar';
import { qatorHolati } from '../../lib/smeta-royxat/moslash';
import type { IncludedWorkReview } from '../../lib/smeta-ai/included-work';

export type KorinishHolati = 'TAYYOR' | 'TASDIQ' | 'NORMA_YOQ' | 'HAJM_YOQ' | 'CHIQARILGAN';
export const HOLATLAR: readonly KorinishHolati[] = ['TAYYOR', 'TASDIQ', 'NORMA_YOQ', 'HAJM_YOQ', 'CHIQARILGAN'];
export const HOLAT_NOMI: Record<KorinishHolati, () => string> = { TAYYOR: () => t('Tayyor'), TASDIQ: () => t('Tasdiq kerak'), NORMA_YOQ: () => t('Norma topilmadi'),
  HAJM_YOQ: () => t('Hajm yo‘q'), CHIQARILGAN: () => t('Chiqarib qo‘yilgan') };
/** «Лист1, 12-qator» — foydalanuvchi asl hujjatdan shu joyni topadi. */
export const manbaMatni = (m: RoyxatManba) => [m.varaq, m.sahifa != null ? t('{n}-sahifa', { n: m.sahifa }) : null, t('{n}-qator', { n: m.qator })].filter(Boolean).join(', ');
/** Bitta «Smetaga qo‘shish» bosilishi: undo qilinsa, qatorlar ro‘yxatga shu yerdan qaytadi. */
export type QoshilganGuruh = { idlar: string[]; qatorlar: RoyxatQatori[] };
export type RoyxatHolati = {
  v: 1;
  fayl: string;
  /** O‘qilgan, lekin hali normaga moslanmagan ishlar (oyna yopilib ochilsa, moslash davom etadi). */
  kutmoqda: RoyxatIshi[];
  qatorlar: RoyxatQatori[];
  otkazilgan: OtkazilganSatr[];
  skanSahifalar: number[];
  /** Qator id → oxirgi urinishda nega qo‘shilmagani. */
  sabablar: Record<string, string>;
  /** Qator id → foydalanuvchi qo‘lda yozgan formula (birlik o‘zgarganda qayta qo‘yiladi). */
  formulalar: Record<string, string>;
  qoshilgan: QoshilganGuruh[];
};

export const royxatKaliti = (kompaniyaId: number, draftId: string, revision: string) => `${kompaniyaId}:${draftId}:${revision}`;
const PREFIKS = 'smeta-royxat:v1:';
const XOTIRA = new Map<string, RoyxatHolati>();
export function holatOl(kalit: string): RoyxatHolati | null {
  const bor = XOTIRA.get(kalit);
  if (bor) return bor;
  try {
    const x = JSON.parse(sessionStorage.getItem(PREFIKS + kalit) ?? 'null') as RoyxatHolati | null;
    return x && x.v === 1 && [x.kutmoqda, x.qatorlar, x.otkazilgan, x.qoshilgan].every(Array.isArray) ? x : null;
  } catch { return null; }
}
export function holatEslab(kalit: string, h: RoyxatHolati | null): void { if (h) XOTIRA.set(kalit, h); else XOTIRA.delete(kalit); }
/** Sahifa yangilanishidan himoya. Joy yetmasa — jim: oyna shu sessiyada xotiradan ishlayveradi. */
export function holatYoz(kalit: string): void {
  try {
    const h = XOTIRA.get(kalit);
    if (h) qoldiqYoz(kalit, h);
    if (h) sessionStorage.setItem(PREFIKS + kalit, JSON.stringify(h)); else sessionStorage.removeItem(PREFIKS + kalit);
  } catch {
    // Joy yetmadi: eski nusxa qolsa, sahifa yangilanganda qo‘shilgan qatorlar yana «qo‘shilmagan» bo‘lib chiqardi.
    try { sessionStorage.removeItem(PREFIKS + kalit); } catch { /* storage off */ }
  }
}

/** Ro'yxatning bir qismi smetaga o'tib, qolgani tasdiqlanmagan: smeta to'liq emas. Oyna yopilsa va sahifa qayta ochilsa ham eslab turiladi. */
export type RoyxatQoldigi = { fayl: string; soni: number };
type QoldiqYozuvi = RoyxatQoldigi & { /** Shu ro'yxatdan qo'shilgan ishlar: hammasi bekor qilingan bo'lsa, qoldiq hisoblanmaydi. */ idlar: string[] };
const qoldiqKaliti = (kompaniyaId: number | string, draftId: string) => `smeta-royxat:qoldiq:v1:${kompaniyaId}:${draftId}`;
export const tasdiqlanmagan = (h: RoyxatHolati): number => h.kutmoqda.filter(x => !h.qatorlar.some(q => q.ish.id === x.id)).length + h.qatorlar.filter(q => !q.chiqarilgan).length + h.otkazilgan.filter(o => o.oxshash).length;
function qoldiqOqi(k: string): QoldiqYozuvi | null {
  try { const x = JSON.parse(localStorage.getItem(k) ?? 'null') as QoldiqYozuvi | null; return x && x.soni > 0 && Array.isArray(x.idlar) ? x : null; } catch { return null; }
}
function qoldiqYoz(kalit: string, h: RoyxatHolati): void {
  const [kompaniyaId, draftId] = kalit.split(':'), k = qoldiqKaliti(kompaniyaId, draftId), soni = tasdiqlanmagan(h), eski = qoldiqOqi(k);
  try {
    const idlar = h.qoshilgan.flatMap(g => g.idlar);
    if (soni && (idlar.length || eski?.fayl === h.fayl)) localStorage.setItem(k, JSON.stringify({ fayl: h.fayl, soni, idlar: [...new Set([...idlar, ...(eski?.fayl === h.fayl ? eski.idlar : [])])].slice(0, 500) } satisfies QoldiqYozuvi));
    else if (!soni && (idlar.length || eski?.fayl === h.fayl)) localStorage.removeItem(k);
  } catch { /* storage off */ }
}
export function royxatQoldigi(kompaniyaId: number | null, doc: EstimateDoc): RoyxatQoldigi | null {
  const x = kompaniyaId == null ? null : qoldiqOqi(qoldiqKaliti(kompaniyaId, doc.draftId));
  return x && x.idlar.some(id => doc.occurrences[id]) ? { fayl: x.fayl, soni: x.soni } : null;
}
/** Foydalanuvchi «qolgani kerak emas» dedi. */
export function qoldiqYop(kompaniyaId: number, draftId: string): void { try { localStorage.removeItem(qoldiqKaliti(kompaniyaId, draftId)); } catch { /* storage off */ } }

export const yangiHolat = (fayl: string, n: RoyxatNatija): RoyxatHolati => ({ v: 1, fayl, kutmoqda: n.ishlar, qatorlar: [], otkazilgan: n.otkazilgan,
  skanSahifalar: n.skanSahifalar, sabablar: {}, formulalar: {}, qoshilgan: [] });

/** Smetada (yoki ro'yxatning o'zida, shu bo'limda) xuddi shu norma xuddi shu hajm bilan bormi: bir ro'yxat ikki marta qo'shilsa, smeta ikki barobar bo'ladi. */
export type NusxaJoyi = 'SMETA' | 'ROYXAT';
export function nusxalar(qatorlar: readonly RoyxatQatori[], doc: EstimateDoc): Map<string, NusxaJoyi> {
  const out = new Map<string, NusxaJoyi>(), bor = new Set<string>(), oldin = new Set<string>();
  const kalit = (norma: string, son: number) => `${norma}|${Number(son.toPrecision(9))}`;
  for (const o of Object.values(doc.occurrences)) if (o.quantity != null) bor.add(kalit(o.source.workId, Math.abs(Number(o.quantity))));
  for (const q of qatorlar) {
    const { tanlangan, hajm, birlikOtkazish } = q.niyat;
    if (q.chiqarilgan || !tanlangan || !hajm) continue;
    const k = kalit(tanlangan.workId, Number(hajm.qiymat) * Number(birlikOtkazish?.koef ?? 1)), r = `${q.ish.bolim}|${q.ish.nom.toLowerCase()}|${k}`;
    if (!q.takrorRuxsat) { if (bor.has(k)) out.set(q.ish.id, 'SMETA'); else if (oldin.has(r)) out.set(q.ish.id, 'ROYXAT'); }
    oldin.add(r);
  }
  return out;
}

/** Takrorlanish xavfi (norma tarkibidagi ish alohida ham turibdi) ham foydalanuvchi qarorini kutadi. */
export function korinishHolati(q: RoyxatQatori, takror: IncludedWorkReview | undefined, nusxa?: NusxaJoyi): KorinishHolati {
  if (q.chiqarilgan) return 'CHIQARILGAN';
  const h = qatorHolati(q);
  return h === 'TAYYOR' && (takror || nusxa) ? 'TASDIQ' : h;
}

const joyi = (m: RoyxatManba) => `${m.fayl} ${m.varaq ?? ''} ${m.sahifa ?? ''}`;
/** Moslangan qatorlar: bori almashtiriladi, yangisi hujjatdagi o‘rniga qo‘yiladi. */
export function qatorlarniQoy(eski: readonly RoyxatQatori[], yangi: readonly RoyxatQatori[]): RoyxatQatori[] {
  if (!eski.length) return [...yangi];
  const out = [...eski];
  for (const q of yangi) {
    const bor = out.findIndex(x => x.ish.id === q.ish.id);
    if (bor >= 0) { out[bor] = { ...q, chiqarilgan: out[bor].chiqarilgan }; continue; }
    const j = joyi(q.ish.manba);
    const keyin = out.findIndex(x => joyi(x.ish.manba) === j && x.ish.manba.qator > q.ish.manba.qator);
    let oxirgi = -1;
    if (keyin < 0) out.forEach((x, i) => { if (joyi(x.ish.manba) === j) oxirgi = i; });
    out.splice(keyin >= 0 ? keyin : oxirgi >= 0 ? oxirgi + 1 : out.length, 0, q);
  }
  return out;
}

/** O‘tkazilgan satrni ishga aylantirish: matn qayta o‘qiladi; ish deb olinmasa, matn nom bo‘ladi, hajm va birlik noma’lum qoladi. */
export function satrdanIsh(s: OtkazilganSatr, qatorlar: readonly RoyxatQatori[], oqi: (matn: string) => RoyxatNatija): RoyxatIshi {
  const oldingi = qatorlar.filter(q => joyi(q.ish.manba) === joyi(s.manba) && q.ish.manba.qator < s.manba.qator).at(-1);
  let ish: RoyxatIshi | null = null;
  try { const r = oqi(s.matn); if (r.ishlar.length === 1) ish = r.ishlar[0]; } catch { ish = null; }
  return { raqam: null, nom: s.matn.trim(), birlik: null, hajm: null, kod: null, izoh: null, ogoh: ['BIRLIK_YOQ', 'HAJM_YOQ'], ...ish,
    id: `satr-${crypto.randomUUID()}`, bolim: oldingi?.ish.bolim ?? '', manba: s.manba };
}

/** Undo qilingan (smetada birorta ham ishi qolmagan) guruhlar. */
export const bekorQilingan = (h: RoyxatHolati, doc: EstimateDoc): QoshilganGuruh[] => h.qoshilgan.filter(g => g.idlar.length > 0 && !g.idlar.some(id => doc.occurrences[id]));
