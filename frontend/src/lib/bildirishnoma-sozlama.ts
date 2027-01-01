/**
 * bildirishnoma-sozlama.ts — foydalanuvchi bildirishnoma sozlamasi (tur guruhi x kanal, tinch soat). Sof modul: DOM/fetch yo'q.
 * Bitta manba: sozlamalar ekrani va yetkazuvchi (functions/_shared/bildirishnoma-tinch.ts).
 *
 * Kanallar (haqiqatda ishlatiladiganlar): ilova ichida (HAR DOIM yoziladi, o'chirib bo'lmaydi), push (FCM), Telegram.
 * Elektron pochta bildirishnoma kanali EMAS (faqat kirish kodi va faollashtirish eslatmasi) — matritsada yo'q.
 * Sozlama qatori yo'q = bugungi xatti-harakat: hamma kanal yoqiq, tinch soat yo'q.
 */
import { BILDIRISHNOMA_MATN } from './bildirishnoma-matn';

export const KANALLAR = ['push', 'telegram'] as const;
export type Kanal = (typeof KANALLAR)[number];

/** Guruh kodi -> mavzu prefikslari. Mavzular FAQAT BILDIRISHNOMA_MATN dagi haqiqiy mavzulardan (test tekshiradi). */
export const GURUHLAR: Readonly<Record<string, { nom: string; prefikslar: readonly string[] }>> = {
  hujjat: { nom: 'Hujjatlar va xatlar', prefikslar: ['hujjat.'] },
  akt: { nom: 'F-2 va texnadzor', prefikslar: ['akt.', 'tekshiruv.'] },
  tomon: { nom: 'Taqdim va qarorlar', prefikslar: ['tomon.', 'nazorat.'] },
  chizma: { nom: 'Chizmalar', prefikslar: ['chizma.'] },
  narx: { nom: 'Narx o‘zgarishi', prefikslar: ['narx.'] },
  bitim: { nom: 'Kafolat, nuqson va topshirish', prefikslar: ['kafolat.', 'nuqson.', 'topshirish.'] },
  hse: { nom: 'Mehnat muhofazasi', prefikslar: ['hse.'] },
  darvoza: { nom: 'Darvoza', prefikslar: ['darvoza.'] },
  yetkazish: { nom: 'Yetkazish muddati', prefikslar: ['taminot.', 'buyurtma.', 'yuk.'] },
};
export const GURUH_KODLARI = Object.keys(GURUHLAR);

export function mavzuGuruhi(mavzu: string): string | null {
  for (const [kod, g] of Object.entries(GURUHLAR)) if (g.prefikslar.some((p) => mavzu.startsWith(p))) return kod;
  return null;
}

export type GuruhKanal = Partial<Record<Kanal, boolean>>;
export type Tinch = { yoqilgan: boolean; boshi: string; oxiri: string };
export type Sozlama = { guruhlar: Record<string, GuruhKanal>; tinch: Tinch | null };

export const TINCH_STANDART: Tinch = { yoqilgan: true, boshi: '22:00', oxiri: '07:00' };
/** O'zbekiston: UTC+5, yozgi vaqt yo'q. */
export const TOSHKENT_OFFSET_DAQIQA = 5 * 60;
const KUN = 24 * 60;

export const vaqtYaroqli = (s: unknown): s is string => typeof s === 'string' && /^([01]\d|2[0-3]):[0-5]\d$/.test(s);
const daqiqa = (s: string) => Number(s.slice(0, 2)) * 60 + Number(s.slice(3, 5));

/** Berilgan lahzadagi Toshkent vaqti, kun boshidan daqiqalarda (0..1439). */
export function toshkentDaqiqa(d: Date): number {
  const m = Math.floor(d.getTime() / 60000) + TOSHKENT_OFFSET_DAQIQA;
  return ((m % KUN) + KUN) % KUN;
}

/**
 * Tinch soatmi? Boshi — kiradi, oxiri — kirmaydi (07:00 da yetkaziladi). Yarim tundan o'tishi mumkin (22:00-07:00).
 * boshi == oxiri yoki o'chiq/yaroqsiz — tinch soat yo'q.
 */
export function tinchSoatdami(tinch: Tinch | null | undefined, hozir: Date): boolean {
  if (!tinch || !tinch.yoqilgan || !vaqtYaroqli(tinch.boshi) || !vaqtYaroqli(tinch.oxiri)) return false;
  const a = daqiqa(tinch.boshi); const b = daqiqa(tinch.oxiri);
  if (a === b) return false;
  const m = toshkentDaqiqa(hozir);
  return a < b ? m >= a && m < b : m >= a || m < b;
}

/** Tinch soat tugaydigan eng yaqin lahza (hozirdan KEYIN; tinch soatda bo'lmasa ham hisoblanadi). */
export function tinchTugashi(tinch: Tinch, hozir: Date): Date {
  const b = daqiqa(tinch.oxiri);
  const hozirDaq = Math.floor(hozir.getTime() / 60000);
  const m = toshkentDaqiqa(hozir);
  const farq = ((b - m + KUN) % KUN) || KUN;
  return new Date((hozirDaq + farq) * 60000);
}

/** Tinch soatga bo'ysunmaydigan bildirishnomalar: xavfsizlik (kirish kodi, parol, yangi qurilma) va foydalanuvchi HOZIR kutayotgan. */
export const XAVFSIZ_PREFIKSLAR = ['xavfsizlik.', 'kirish.', 'parol.', 'qurilma.', 'kod.'] as const;
export function tinchSoatniOtkazadi(mavzu: string, parametrlar?: Record<string, unknown> | null): boolean {
  if (XAVFSIZ_PREFIKSLAR.some((p) => mavzu.startsWith(p))) return true;
  return parametrlar?.hozir_kutilmoqda === true;
}

export type Qaror =
  | { amal: 'yubor' }
  | { amal: 'otkaz'; sabab: 'KANAL_OCHIQ_EMAS' }
  | { amal: 'ushla'; qadar: Date };

/** Bitta (mavzu, kanal) uchun qaror. Sozlama yo'q (null) — bugungidek: yuboriladi. Ilova ichidagi yozuv bunga bog'liq emas. */
export function qarorChiqar(
  q: { mavzu: string; parametrlar?: Record<string, unknown> | null }, kanal: Kanal, s: Sozlama | null | undefined, hozir: Date,
): Qaror {
  if (!s) return { amal: 'yubor' };
  const g = mavzuGuruhi(q.mavzu);
  if (g && s.guruhlar[g]?.[kanal] === false) return { amal: 'otkaz', sabab: 'KANAL_OCHIQ_EMAS' };
  if (s.tinch && !tinchSoatniOtkazadi(q.mavzu, q.parametrlar) && tinchSoatdami(s.tinch, hozir)) return { amal: 'ushla', qadar: tinchTugashi(s.tinch, hozir) };
  return { amal: 'yubor' };
}

/** Server javobini (RPC) tekshirib, Sozlama ga aylantiradi. Yaroqsiz shakl — null (chaqiruvchi «bugungidek» deb oladi). */
export function sozlamaniOqi(x: unknown): Sozlama | null {
  if (!x || typeof x !== 'object') return null;
  const o = x as Record<string, unknown>;
  const guruhlar: Record<string, GuruhKanal> = {};
  if (o.guruhlar && typeof o.guruhlar === 'object' && !Array.isArray(o.guruhlar)) {
    for (const [k, v] of Object.entries(o.guruhlar as Record<string, unknown>)) {
      if (!GURUHLAR[k] || !v || typeof v !== 'object') continue;
      const gk: GuruhKanal = {};
      for (const kn of KANALLAR) if ((v as Record<string, unknown>)[kn] === false) gk[kn] = false;
      if (Object.keys(gk).length) guruhlar[k] = gk;
    }
  }
  let tinch: Tinch | null = null;
  const t = o.tinch;
  if (t && typeof t === 'object') {
    const tt = t as Record<string, unknown>;
    if (tt.yoqilgan === true && vaqtYaroqli(tt.boshi) && vaqtYaroqli(tt.oxiri)) tinch = { yoqilgan: true, boshi: tt.boshi, oxiri: tt.oxiri };
  }
  return { guruhlar, tinch };
}

/** Haqiqiy mavzular ro'yxati (test uchun): har biri bitta guruhga tushishi shart. */
export const HAQIQIY_MAVZULAR: readonly string[] = Object.keys(BILDIRISHNOMA_MATN);
