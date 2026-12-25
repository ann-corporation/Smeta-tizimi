/**
 * Haydovchining yuk topishi (docs/HAYDOVCHI_YOLI.md): sof yordamchilar — mashina turlari va sig'im tanlovi, taxminiy yo'l vaqti, qidiruv joyi xotirasi,
 * server javobini chegarada tekshirish. Noma'lum qiymat — null (0 emas). Koordinata foydalanuvchiga ko'rsatilmaydi.
 */
import { ORTACHA_TEZLIK, YOL_KOEF } from '../transport/geo';
import type { Nuqta } from './geo';

/** t2_yb_mashina.turi (server check bilan bir xil ro'yxat). */
export const MASHINA_TURLARI = [
  { kalit: 'yuk', nom: 'Bortli', izoh: 'Ochiq kuzov' },
  { kalit: 'samosval', nom: 'Samosval', izoh: 'Qum, shag‘al' },
  { kalit: 'tent', nom: 'Tentli', izoh: 'Yopiq, brezent' },
  { kalit: 'ref', nom: 'Refrijerator', izoh: 'Sovutgichli' },
  { kalit: 'boshqa', nom: 'Boshqa', izoh: 'Boshqa tur' },
] as const;
export type MashinaTuri = (typeof MASHINA_TURLARI)[number]['kalit'];
export const mashinaTurNomi = (k: string | null | undefined): string => MASHINA_TURLARI.find((x) => x.kalit === k)?.nom ?? 'Boshqa';
/** Ko'p uchraydigan sig'imlar, tonna. Ro'yxatda yo'g'i qo'lda yoziladi. */
export const SIGIMLAR = [1.5, 3, 5, 10, 15, 20, 25] as const;

/** Tonna matni → son; bo'sh, manfiy, 0 yoki 100 dan katta — null (xato kiritish yuk ro'yxatini buzmasin). */
export function tonnaOl(matn: string): number | null {
  const n = Number(matn.trim().replace(',', '.'));
  return matn.trim() !== '' && Number.isFinite(n) && n > 0 && n <= 100 ? n : null;
}
/** Davlat raqami: katta harf, bo'shliqsiz — «01 a 123 bc» va «01A123BC» bitta mashina. */
export const raqamTozala = (s: string): string => s.toUpperCase().replace(/[\s-]+/g, '').slice(0, 30);
export const raqamYaroqli = (s: string): boolean => /^(?=.*\d)[\p{L}\d]{4,12}$/u.test(raqamTozala(s));
/**
 * Yangi O‘zbekiston davlat raqami: 2 xonali viloyat kodi, keyin 5–6 ta lotin harfi/raqami (kamida 1 harf va 3 raqam): 01 A 123 BC, 01 123 ABC.
 * Xato bo‘lsa sababi (i18n kaliti), to‘g‘ri bo‘lsa null. Boshqa turdagi raqam uchun — raqamYaroqli (odam o‘zi belgilaydi).
 */
export function raqamXato(s: string): string | null {
  const r = s.toUpperCase().replace(/[\s-]+/g, '');
  if (!r) return 'Davlat raqamini yozing.';
  if (/[^A-Z0-9]/.test(r)) return 'Raqamda faqat lotin harflari va sonlar bo‘ladi (masalan 01 A 123 BC).';
  if (!/^\d{2}/.test(r)) return 'Raqam viloyat kodidan boshlanadi: 01, 10, 20 … (masalan 01 A 123 BC).';
  if (r.length < 7) return 'Raqam to‘liq emas (masalan 01 A 123 BC).';
  if (r.length > 8) return 'Raqam juda uzun (masalan 01 A 123 BC).';
  if (!/[A-Z]/.test(r.slice(2)) || (r.slice(2).match(/\d/g)?.length ?? 0) < 3) return 'Raqam ko‘rinishi mos emas (masalan 01 A 123 BC yoki 01 123 ABC).';
  return null;
}

/** Yo'l vaqti, soat (taxminiy): mavjud o'rtacha tezlik (lib/transport/geo). `togri` — to'g'ri chiziq masofasi, yo'l koeffitsienti qo'shiladi. */
export function taxminiyDaqiqa(km: number | null | undefined, togri = false): number | null {
  if (km == null || !Number.isFinite(km) || km < 0) return null;
  return Math.max(5, Math.round((km * (togri ? YOL_KOEF : 1) / ORTACHA_TEZLIK) * 60 / 5) * 5);
}
export const soatDaqiqa = (daq: number): { soat: number; daqiqa: number } => ({ soat: Math.floor(daq / 60), daqiqa: daq % 60 });

/* ── Qidiruv joyi: haydovchi bir marta tanlaydi, keyin so'ralmaydi ── */
export type QidiruvJoyi = { nom: string; p: Nuqta; manba: 'qurilma' | 'nom' | 'xarita' };
const KALIT = 'haydovchi:qidiruv-joyi';
export function joyEslab(): QidiruvJoyi | null {
  try {
    const x = JSON.parse(localStorage.getItem(KALIT) ?? 'null') as QidiruvJoyi | null;
    return x && typeof x.nom === 'string' && Number.isFinite(x.p?.lat) && Number.isFinite(x.p?.lng) ? x : null;
  } catch { return null; }
}
export function joySaqla(j: QidiruvJoyi): void { try { localStorage.setItem(KALIT, JSON.stringify(j)); } catch { /* xotira yopiq: keyingi safar qayta tanlanadi */ } }

/* ── Server javoblari (qoida 16: chegarada tekshiriladi) ── */
export type YukEgasi = { yuk_id: number; nom: string | null; stir_tasdiqlangan: boolean; yakunlangan: number | null; reyting: number | null; reyting_soni: number | null };
export const TAKLIF_NATIJA = ['kutilmoqda', 'qarshi', 'qabul', 'rad', 'boshqasi', 'qaytarildi', 'yuk_bekor', 'reys_bekor', 'muddat'] as const;
export type TaklifNatija = (typeof TAKLIF_NATIJA)[number];
export type MeningTaklifim = { id: number; yuk_id: number; yuk: string; a_nom: string | null; b_nom: string | null; narx_qqs_siz: number | null; mening_narxim: number | null; natija: TaklifNatija };

const obyekt = (x: unknown): Record<string, unknown> => { if (!x || typeof x !== 'object' || Array.isArray(x)) throw new Error('JAVOB_NOTOGRI'); return x as Record<string, unknown>; };
const son = (v: unknown): number | null => (v == null || v === '' || !Number.isFinite(Number(v)) ? null : Number(v));
const matn = (v: unknown): string | null => (typeof v === 'string' && v.trim() ? v : null);
const royxat = (x: unknown, kalit: string): Record<string, unknown>[] => { const r = obyekt(x)[kalit]; if (!Array.isArray(r)) throw new Error('JAVOB_NOTOGRI'); return r.map(obyekt); };
const idOl = (v: unknown): number => { const n = son(v); if (n == null || n <= 0) throw new Error('JAVOB_NOTOGRI'); return n; };

export const yukEgalariTekshir = (x: unknown): YukEgasi[] => royxat(x, 'egalar').map((e) => ({
  yuk_id: idOl(e.yuk_id), nom: matn(e.nom), stir_tasdiqlangan: e.stir_tasdiqlangan === true, yakunlangan: son(e.yakunlangan), reyting: son(e.reyting), reyting_soni: son(e.reyting_soni),
}));
export const takliflarimTekshir = (x: unknown): MeningTaklifim[] => royxat(x, 'takliflar').map((e) => {
  const natija = e.natija as TaklifNatija;
  if (!TAKLIF_NATIJA.includes(natija)) throw new Error('JAVOB_NOTOGRI');
  return { id: idOl(e.id), yuk_id: idOl(e.yuk_id), yuk: matn(e.yuk) ?? '—', a_nom: matn(e.a_nom), b_nom: matn(e.b_nom), narx_qqs_siz: son(e.narx_qqs_siz), mening_narxim: son(e.mening_narxim), natija };
});

/** Sahifa ma'lumotini qayta o'qish — haydovchi ekranlarining umumiy callback turi. */
export type Yangilash = () => PromiseLike<void>;
