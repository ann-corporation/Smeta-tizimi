/**
 * Huquqiy rozilik (clickwrap) - mijoz tomoni yagona holat: ro'yxat oynasidagi 3 ta belgilanmagan katakcha qiymati va so'rov yuki.
 * Hamma ro'yxat yo'llari (Google, Telegram, email kod, taklif) so'rov tanasiga `...rozilikYuk()` qo'shadi: katakchalar belgilanmagan bo'lsa - bo'sh obyekt
 * (server rozilik yozmaydi; kirgandan keyin to'sib turuvchi darvoza so'raydi). Versiya raqamlari deploy paketidagi generated.json dan;
 * matn xeshini server bazadan oladi (mijozga ishonilmaydi).
 */
import versiyalar from './versiyalar.generated.json';

export type HujjatKodi = 'shartlar' | 'maxfiylik' | 'shaxsiy_malumot';
export const HUJJAT_KODLARI: readonly HujjatKodi[] = ['shartlar', 'maxfiylik', 'shaxsiy_malumot'];
export type RozilikQiymat = Record<HujjatKodi, boolean>;
export const BOSH_ROZILIK: RozilikQiymat = { shartlar: false, maxfiylik: false, shaxsiy_malumot: false };

const V = versiyalar as Record<HujjatKodi, { versiya: string; hash: string; sahifa: string }>;
export const hujjatVersiyalari = (): Record<HujjatKodi, string> => ({ shartlar: V.shartlar.versiya, maxfiylik: V.maxfiylik.versiya, shaxsiy_malumot: V.shaxsiy_malumot.versiya });
/** Hujjat sahifasi (til bo'yicha): uz -> /sinov-shartlar, ru -> /ru/sinov-shartlar. */
export const hujjatSahifa = (k: HujjatKodi, ru: boolean): string => (ru ? '/ru' : '') + V[k].sahifa;

export const rozilikToliqmi = (q: RozilikQiymat): boolean => HUJJAT_KODLARI.every((k) => q[k] === true);

let hozirgi: RozilikQiymat = { ...BOSH_ROZILIK };
export function rozilikBelgila(q: RozilikQiymat): void { hozirgi = { ...q }; }

/** So'rov tanasiga qo'shiladigan yuk: faqat uchala katakcha belgilangan bo'lsa. */
export function rozilikYuk(): { rozilik?: RozilikQiymat & { versiyalar: Record<HujjatKodi, string> } } {
  return rozilikToliqmi(hozirgi) ? { rozilik: { ...hozirgi, versiyalar: hujjatVersiyalari() } } : {};
}
