/** Shina hisobi (20270304110200): shakl tekshiruvi va oddiy hisoblar. Yurgan km serverdan; null = noma'lum (0 emas). Pul yo'q. */
export type ShinaHolat = 'zaxira' | 'ornatilgan' | 'chiqarilgan';
export type ShinaDavr = { mashina: string; joy: string; dan: string; km_dan: number | null; gacha: string | null; km_gacha: number | null; km: number | null; sabab: string | null };
export type Shina = {
  id: number; olcham: string; marka: string | null; seriya: string | null; resurs_km: number | null; holat: ShinaHolat; chiqarilgan_sana: string | null; sabab: string | null; versiya: number;
  ombordan: boolean; mashina_id: number | null; joy: string | null; dan: string | null; yurgan_km: number | null; davrlar: ShinaDavr[];
};
export type ShinaMashina = { id: number; nomi: string; davlat_raqami: string | null; km: number | null; holat: string };
export type ShinaXom = { bugun: string; yozish: boolean; ombor: boolean; mashinalar: ShinaMashina[]; shinalar: Shina[] };
export type ShinaChiqim = { id: number; sana: string; nomi: string; birligi: string | null; qoldi: number; ombor: string | null };

const ob = (x: unknown): x is Record<string, unknown> => !!x && typeof x === 'object' && !Array.isArray(x);
const royxat = (x: unknown): x is Record<string, unknown>[] => Array.isArray(x) && x.every(ob);
const HOLATLAR: readonly unknown[] = ['zaxira', 'ornatilgan', 'chiqarilgan'];
/** Mos kelmasa null: chaqiruvchi xato ko'rsatadi, bo'sh ro'yxat emas. */
export function shinaTekshir(x: unknown): ShinaXom | null {
  if (!ob(x) || x.ok !== true || typeof x.bugun !== 'string' || typeof x.yozish !== 'boolean' || typeof x.ombor !== 'boolean' || !royxat(x.mashinalar) || !royxat(x.shinalar)) return null;
  if (!x.mashinalar.every((m) => typeof m.id === 'number' && typeof m.nomi === 'string')) return null;
  if (!x.shinalar.every((s) => typeof s.id === 'number' && typeof s.versiya === 'number' && typeof s.olcham === 'string' && HOLATLAR.includes(s.holat) && royxat(s.davrlar))) return null;
  return x as unknown as ShinaXom;
}
export const chiqimTekshir = (x: unknown): ShinaChiqim[] | null => (ob(x) && x.ok === true && royxat(x.qatorlar) && x.qatorlar.every((q) => typeof q.id === 'number' && typeof q.qoldi === 'number') ? x.qatorlar as unknown as ShinaChiqim[] : null);

/** Bo'sh — null; o'qib bo'lmasa — undefined. "1 200,5" ham o'qiladi. */
export function kmOqi(v: string): number | null | undefined {
  const s = v.replace(/[\s\u00a0]/g, '').replace(',', '.');
  if (!s) return null;
  return /^\d+(\.\d+)?$/.test(s) && Number(s) <= 9999999 ? Number(s) : undefined;
}
/** Me'yorni odam yozadi. Me'yor yoki yurgan km noma'lum bo'lsa — xulosa yo'q. */
export function resursHolati(s: Pick<Shina, 'resurs_km' | 'yurgan_km'>): { tur: 'otgan' | 'yetarli'; km: number } | null {
  if (s.resurs_km == null || s.yurgan_km == null) return null;
  const q = s.resurs_km - s.yurgan_km;
  return q <= 0 ? { tur: 'otgan', km: -q } : { tur: 'yetarli', km: q };
}
/** Mashina bo'yicha: faqat shinasi borlari, almashtirish vaqti kelganlari tepada. */
export function mashinaBoyicha(d: Pick<ShinaXom, 'mashinalar' | 'shinalar'>): { mashina: ShinaMashina; shinalar: Shina[]; otgan: number }[] {
  return d.mashinalar.map((m) => {
    const xs = d.shinalar.filter((s) => s.holat === 'ornatilgan' && s.mashina_id === m.id).sort((a, b) => (a.joy ?? '').localeCompare(b.joy ?? '', 'uz', { numeric: true }));
    return { mashina: m, shinalar: xs, otgan: xs.filter((s) => resursHolati(s)?.tur === 'otgan').length };
  }).filter((g) => g.shinalar.length > 0).sort((a, b) => b.otgan - a.otgan || a.mashina.nomi.localeCompare(b.mashina.nomi, 'uz'));
}
/** «Ortga qaytarish» aynan nimani qaytaradi (server ham shu tartibda ishlaydi). */
export function qaytarishTuri(s: Pick<Shina, 'holat' | 'davrlar' | 'chiqarilgan_sana' | 'sabab'>): 'karta' | 'ornatish' | 'yechish' | 'chiqarish' {
  const d = s.davrlar[0];
  if (s.holat === 'ornatilgan') return 'ornatish';
  if (!d) return s.holat === 'zaxira' ? 'karta' : 'chiqarish';
  if (s.holat === 'chiqarilgan' && ((d.gacha ?? '') < (s.chiqarilgan_sana ?? '') || d.sabab !== s.sabab)) return 'chiqarish';
  return 'yechish';
}
