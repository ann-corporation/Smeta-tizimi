/**
 * hujjat-boshqa/umumiy.ts — «har amal rasmiy hujjat qoldiradi» (egasi 22.12.2026) uchun umumiy yordamchilar.
 * Bu fayl YANGI ma'lumot manbai emas: yozuvdagi raqam/sana, kompaniya profili va kontragent reestri, imzochilar reestri (Kontekst)
 * mavjud o'quvchilardan keladi. Yetishmagan qiymat — bo'sh chiziq + «to'ldirilmagan» ro'yxati (hech qachon 0 yoki o'ylab topilgan emas).
 */
import type { ImzoNomlar, RasmiyVaraq } from '../hujjat-yozuvchi';
import { sanaRu, type Kontekst } from '../hujjat-aylanish/bir-marta';
import type { KompaniyaProfil } from '../../api/kompaniya-profil-yuklovchi';
import type { Kontragent } from '../../api/t2-kontragent';

export { sanaRu };

/** Doimiy to'ldiriladigan joy: yo'l + o'zbekcha nom (UI) + ruscha nom (hujjat ichida). */
export type Joy = { yol: string; nom: string; ru: string };
export const JOYLAR = {
  profil: { yol: '/admin/kompaniya', nom: 'Kompaniya profili', ru: 'Профиль компании' },
  kontragent: { yol: '/admin/tomonlar', nom: 'Kontragentlar (tomonlar)', ru: 'Контрагенты (стороны)' },
  shartnoma: { yol: '/admin/shartnoma-liniya', nom: 'Shartnomalar va tomonlar', ru: 'Договоры и стороны' },
  imzo: { yol: '/admin/obyektlar', nom: 'Hujjat imzolari (obyekt)', ru: 'Подписанты объекта' },
  yozuv: { yol: '', nom: 'Shu yozuvning o‘zida', ru: 'в самой записи' },
} as const satisfies Record<string, Joy>;

/** `sabab` — bo'sh emas, lekin noto'g'ri qiymat uchun (masalan, hisob raqam 20 xona emas); berilmasa «не заполнено». */
export type Yetishmaydi = { kalit: string; nom: string; joy: Joy | null; sabab?: string };
export type HujjatNatija = { bytes: Uint8Array; faylNomi: string; yetishmaydi: Yetishmaydi[] };

export const toza = (v: unknown): string | null => (typeof v === 'string' && v.trim() ? v.trim() : null);
/** Son yoki sonli matn; aks holda null (0 EMAS). */
export function sonOl(v: unknown): number | null {
  if (typeof v === 'number') return Number.isFinite(v) ? v : null;
  if (typeof v === 'string' && v.trim() !== '') { const n = Number(v.replace(/\s/g, '').replace(',', '.')); return Number.isFinite(n) ? n : null; }
  return null;
}

/** To'ldirilmagan qiymatlar to'plagichi: `ol(qiymat, ...)` qiymatni o'zini qaytaradi, bo'sh bo'lsa ro'yxatga qo'shadi. */
export function yetishmaydiYigish() {
  const r: Yetishmaydi[] = [];
  return {
    royxat: r,
    ol<T>(qiymat: T | null | undefined, kalit: string, nom: string, joy: Joy | null): T | null {
      const bosh = qiymat == null || (typeof qiymat === 'string' && !qiymat.trim());
      if (bosh) { if (!r.some((x) => x.kalit === kalit)) r.push({ kalit, nom, joy }); return null; }
      return qiymat as T;
    },
    qosh(kalit: string, nom: string, joy: Joy | null, sabab?: string) { if (!r.some((x) => x.kalit === kalit)) r.push({ kalit, nom, joy, ...(sabab ? { sabab } : {}) }); },
  };
}

/** Bir tomon rekvizitlari (bank: kompaniya profilida bor; kontragent reestrida bank nomi yo'q — MFO bankni aniqlaydi). */
export type Rekvizit = { nom: string | null; inn: string | null; bank: string | null; hisob: string | null; mfo: string | null; manzil: string | null; rahbar: string | null; /** Faqat o'z kompaniyamizda (profil). */ boshHisobchi?: string | null };

export function profildanRekvizit(p: Pick<KompaniyaProfil, 'nom' | 'toliq_nom' | 'inn' | 'manzil' | 'rahbar' | 'bank' | 'hisob_raqam' | 'mfo' | 'bosh_hisobchi'> | null | undefined): Rekvizit {
  return { nom: toza(p?.toliq_nom) ?? toza(p?.nom), inn: toza(p?.inn), bank: toza(p?.bank), hisob: toza(p?.hisob_raqam), mfo: toza(p?.mfo), manzil: toza(p?.manzil), rahbar: toza(p?.rahbar), boshHisobchi: toza(p?.bosh_hisobchi) };
}
export function kontragentdanRekvizit(k: Pick<Kontragent, 'nom' | 'inn' | 'manzil' | 'rahbar' | 'mfo' | 'hisob_raqam'> | null | undefined): Rekvizit {
  return { nom: toza(k?.nom), inn: toza(k?.inn), bank: null, hisob: toza(k?.hisob_raqam), mfo: toza(k?.mfo), manzil: toza(k?.manzil), rahbar: toza(k?.rahbar) };
}

/** Kontragent nomi bo'yicha reestrdan topish (aniq moslik, registrsiz); bir nechta bir xil nom bo'lsa — aniqlanmagan (null). */
export function kontragentTop(royxat: readonly Kontragent[] | null | undefined, id: number | null | undefined, nom: string | null | undefined): Kontragent | null {
  const r = royxat ?? [];
  if (id != null) { const t = r.find((k) => k.id === id); if (t) return t; }
  const n = (nom ?? '').trim().toLocaleLowerCase('ru');
  if (!n) return null;
  const m = r.filter((k) => (k.nom ?? '').trim().toLocaleLowerCase('ru') === n);
  return m.length === 1 ? m[0] : null;
}

/** Imzochilar reestri (Kontekst) → hujjat imzo nomlari. Bo'sh — to'ldirish chizig'i. */
export function imzoNomlari(k: Kontekst | null | undefined): ImzoNomlar {
  const m = (x: { matn: string } | null | undefined) => x?.matn?.trim() || undefined;
  return {
    zakazchik: m(k?.imzo?.zakazchik), pudratchi: m(k?.imzo?.pudratchi), texnadzor: m(k?.imzo?.texnadzor), loyihachi: m(k?.imzo?.loyihachi),
    tuzuvchi: m(k?.tuzuvchi), tekshiruvchi: m(k?.tekshiruvchi),
  };
}

/** «ПОЗИЦИИ, ТРЕБУЮЩИЕ ВНИМАНИЯ»: to'ldirilmagan qiymatlar hujjat oxirida (qaysi joyda to'ldirilishi bilan). */
export function yetishmaydiYoz(v: RasmiyVaraq, y: readonly Yetishmaydi[]): void {
  v.diqqat(y.map((x) => ({ nom: x.nom, sabab: x.sabab ?? 'не заполнено', ...(x.joy && x.joy.yol ? { joy: `заполняется: ${x.joy.ru}` } : x.joy ? { joy: x.joy.ru } : {}) })), 'НЕ ЗАПОЛНЕНО В СИСТЕМЕ');
}

/** 1 234 567,89 (hujjat matni uchun; unknown — null). */
export function pulMatn(n: number | null | undefined): string | null {
  if (n == null || !Number.isFinite(n)) return null;
  return n.toLocaleString('ru-RU', { minimumFractionDigits: 2, maximumFractionDigits: 2 });
}
/** Hajm matni: ortiqcha nollarsiz (6 xonagacha). */
export function hajmMatn(n: number | null | undefined): string | null {
  if (n == null || !Number.isFinite(n)) return null;
  return n.toLocaleString('ru-RU', { minimumFractionDigits: 0, maximumFractionDigits: 6 });
}

/** Kartadagi tugma uchun hujjat quruvchi (bosilganda chaqiriladi). */
export type HujjatTayyorla = () => Promise<HujjatNatija>;
