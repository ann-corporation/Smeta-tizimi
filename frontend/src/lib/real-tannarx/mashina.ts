/**
 * «Mashina ishi» (docs/REAL_TANNARX.md): ijara aktlari va reyslar obyekt xarajatiga yozilganmi. Summa va holat serverdan (20270304110000);
 * bu yerda faqat shakl tekshiruvi, yig'indi va oddiy gaplar. null = noma'lum (0 emas).
 */
import { t } from '../../i18n/til';
import { som, type Gap } from './xulosa';

type Son = number | null;
export type MashinaTur = 'ijara' | 'ijara_kun' | 'reys' | 'yuk';
export type MashinaHolat = 'yozilgan' | 'yozilmagan' | 'tasdiqlanmagan' | 'aktsiz' | 'narxsiz';
export type MashinaHujjat = {
  tur: MashinaTur; id: number; oy: string; sana: string; nom: string | null; raqam: string | null; egasi: string | null; oz: boolean; soat: Son; miqdor: Son; birlik: string | null; narx: Son; summa: Son;
  holat: MashinaHolat; akt_holat: string | null; xarajat_id: number | null; yetishmaydi: string[]; shubha: string[];
};
export type MashinaObyekt = {
  obyekt_id: number; nom: string | null; loyiha_id: number | null; yozilgan: { soni: number; summa: Son }; yozilmagan: { soni: number; summa: Son; shubhali_soni: number };
  tasdiqlanmagan_soni: number; aktsiz_soni: number; aktsiz_soat: Son; narxsiz_soni: number; qolda: { soni: number; summa: Son };
};
export type MashinaXom = { yozish: boolean; obyektlar: MashinaObyekt[]; hujjatlar: MashinaHujjat[] | null; qolda: { id: number; sana: string; summa: Son; hujjat_ref: string | null; izoh: string | null }[] | null; smeta_mash: Son; f2_mash: Son };

const ob = (x: unknown): x is Record<string, unknown> => !!x && typeof x === 'object' && !Array.isArray(x);
const royxat = (x: unknown): x is Record<string, unknown>[] => Array.isArray(x) && x.every(ob);
const yigindimi = (x: unknown) => ob(x) && typeof x.soni === 'number';
/** Mos kelmasa null: chaqiruvchi xato ko'rsatadi, bo'sh ro'yxat emas. */
export function mashinaTekshir(x: unknown): MashinaXom | null {
  if (!ob(x) || x.ok !== true || typeof x.yozish !== 'boolean' || !royxat(x.obyektlar)) return null;
  if (!x.obyektlar.every((o) => typeof o.obyekt_id === 'number' && yigindimi(o.yozilgan) && yigindimi(o.yozilmagan) && yigindimi(o.qolda))) return null;
  if (x.hujjatlar !== null && !(royxat(x.hujjatlar) && x.hujjatlar.every((h) => typeof h.id === 'number' && typeof h.holat === 'string' && Array.isArray(h.shubha) && Array.isArray(h.yetishmaydi)))) return null;
  if (x.qolda !== null && !royxat(x.qolda)) return null;
  return x as unknown as MashinaXom;
}

export type MashinaYigma = { yozilgan: Son; yozilganSoni: number; yozilmagan: Son; yozilmaganSoni: number; shubhali: number; tasdiqlanmagan: number; aktsiz: number; narxsiz: number; qolda: Son };
const qosh = (a: Son, b: Son): Son => (b == null ? a : (a ?? 0) + b);
export const mashinaYigma = (xs: readonly MashinaObyekt[]): MashinaYigma => xs.reduce<MashinaYigma>((s, o) => ({
  yozilgan: qosh(s.yozilgan, o.yozilgan.summa), yozilganSoni: s.yozilganSoni + o.yozilgan.soni, yozilmagan: qosh(s.yozilmagan, o.yozilmagan.summa), yozilmaganSoni: s.yozilmaganSoni + o.yozilmagan.soni,
  shubhali: s.shubhali + o.yozilmagan.shubhali_soni, tasdiqlanmagan: s.tasdiqlanmagan + o.tasdiqlanmagan_soni, aktsiz: s.aktsiz + o.aktsiz_soni, narxsiz: s.narxsiz + o.narxsiz_soni, qolda: qosh(s.qolda, o.qolda.summa),
}), { yozilgan: null, yozilganSoni: 0, yozilmagan: null, yozilmaganSoni: 0, shubhali: 0, tasdiqlanmagan: 0, aktsiz: 0, narxsiz: 0, qolda: null });

export function mashinaXulosa(y: MashinaYigma): Gap {
  const jami = qosh(y.yozilgan, y.qolda);
  const bosh = y.yozilmaganSoni > 0 ? t('{pul} lik mashina ishi hali xarajatga yozilmagan, tannarx shuncha kam ko‘rinyapti.', { pul: som(y.yozilmagan ?? 0) })
    : jami != null ? t('Tasdiqlangan mashina ishining hammasi xarajatga yozilgan.') : t('Mashina ishi bo‘yicha tasdiqlangan hujjat yo‘q.');
  return { bosh, ikkinchi: jami != null ? t('Tannarxga kirgan mashina xarajati: {pul}.', { pul: som(jami) }) : null, izohlar: [
    ...(y.shubhali > 0 ? [t('{n} ta hujjat boshqa yozuvda ham bo‘lishi mumkin, yozishdan oldin tekshiring', { n: y.shubhali })] : []),
    ...(y.tasdiqlanmagan > 0 ? [t('{n} ta ijara akti hali qabul qilinmagan', { n: y.tasdiqlanmagan })] : []),
    ...(y.aktsiz > 0 ? [t('{n} ta oyda imzolangan soat bor, lekin ijara akti tuzilmagan', { n: y.aktsiz })] : []),
    ...(y.narxsiz > 0 ? [t('{n} ta hujjatning summasi noma’lum, u hisobga kirmagan', { n: y.narxsiz })] : []),
  ] };
}

/** Yangi ko'ringan kod ham yashirilmaydi: umumiy gap chiqadi. */
export function shubhaMatni(kod: string): string {
  switch (kod) {
    case 'REYS_HAM_BOR': return t('Shu mashinaning shu oyda shu obyektga reysi ham bor');
    case 'IJARA_HAM_BOR': return t('Shu mashina shu oyda shu obyektga ijara hisobida ham yozilgan');
    case 'YUK_HAM_BOR': return t('Shu tashish yuk birjasida ham narxi bilan turibdi');
    case 'XARAJAT_OXSHASH': return t('Shu oyda o‘xshash mashina xarajati qo‘lda yozilgan');
    case 'YOQILGI_KIRIM': return t('Shu oyda obyektga yoqilg‘i kirimi bor, u material ichida allaqachon hisoblangan');
    case 'OZ_MASHINA': return t('Bu o‘z mashinangiz: haydovchi oyligi alohida yozilgan bo‘lsa, ikki marta sanaladi');
    case 'TOLIQ_EMAS': return t('Reys tannarxi to‘liq emas, faqat ma’lum qismi yoziladi');
    default: return t('Bu ish boshqa hujjatda ham bo‘lishi mumkin');
  }
}
export const yetishmaydiMatni = (k: string): string => ({ yoqilgi: t('yoqilg‘i narxi'), haydovchi: t('haydovchi haqi'), amortizatsiya: t('mashina stavkasi'), kutish: t('kutish narxi') } as Record<string, string>)[k] ?? k;
export const turMatni = (h: Pick<MashinaHujjat, 'tur'>): string => (h.tur === 'reys' ? t('Reys') : h.tur === 'yuk' ? t('Yuk tashish') : h.tur === 'ijara_kun' ? t('Ijara, akti yo‘q') : t('Ijara akti'));
/** Buxgalter shu ekrandan yoza oladigan hujjat. Yuk birjasi reysi o'z sahifasida yoziladi. */
export const yozsaBoladi = (h: MashinaHujjat): boolean => h.holat === 'yozilmagan' && (h.tur === 'ijara' || h.tur === 'reys');
