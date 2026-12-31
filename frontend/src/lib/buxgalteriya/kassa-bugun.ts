/** Kassir ekrani uchun toza hisob: kassa kitobidan (server) kun boshi, kirim, chiqim, kun oxiri. Yangi pul formulasi yo'q — kitobdagi sonlar tanlanadi. */
import type { KassaKitob, KassaRoyxat } from '../../api/t2-bux-hisob';

export type KassaTur = 'kirim' | 'chiqim';
export type KassaKun = { ochilish: number; kirim: number; chiqim: number; yopilish: number };

/** `kun` — kitob oralig'i ichidagi kun. Shu kunda harakat bo'lmasa kirim va chiqim haqiqatan 0, qoldiq oldingi kunniki. */
export function kassaKuni(k: Pick<KassaKitob, 'ochilish' | 'kunlar'>, kun: string): KassaKun {
  let ochilish = k.ochilish;
  for (const x of k.kunlar) {
    if (x.sana < kun) ochilish = x.qoldiq;
    else if (x.sana === kun) return { ochilish, kirim: x.kirim, chiqim: x.chiqim, yopilish: x.qoldiq };
  }
  return { ochilish, kirim: 0, chiqim: 0, yopilish: ochilish };
}

/** Kassirga tanish maqsadlar -> standart (BHMS 21) hisob kodi. Faqat kompaniya rejasida BOR va faol hisoblar tugma bo'ladi. */
const MAQSAD: Readonly<Record<KassaTur, readonly (readonly [string, string])[]>> = {
  kirim: [['4010', 'Mijozdan tushum'], ['6310', 'Mijozdan avans'], ['5110', 'Bankdan olingan naqd pul'], ['4230', 'Hisobdor shaxs qaytardi']],
  chiqim: [['6710', 'Ish haqi'], ['4230', 'Hisobdor shaxsga'], ['4220', 'Xizmat safariga'], ['6010', 'Yetkazib beruvchiga'], ['4310', 'Yetkazib beruvchiga avans'], ['5110', 'Bankka topshirish']],
};
export const kassaMaqsadlari = (hisoblar: KassaRoyxat['hisoblar'], tur: KassaTur) =>
  MAQSAD[tur].filter(([kod]) => hisoblar.some((h) => h.kod === kod)).map(([kod, nom]) => ({ kod, nom }));

const past = (s: string) => s.trim().toLowerCase();
/** «Kimdan / kimga» uchun takliflar: kontragent va xodim nomlari bitta qidiruvda. */
export function kimTakliflari(r: Pick<KassaRoyxat, 'kontragentlar' | 'xodimlar'>, matn: string, max = 6): Array<{ nom: string; kontragentId: number | null }> {
  const q = past(matn);
  if (q.length < 2) return [];
  return [...r.kontragentlar.map((x) => ({ nom: x.nom, kontragentId: x.id as number | null })), ...r.xodimlar.map((nom) => ({ nom, kontragentId: null }))]
    .filter((x) => past(x.nom).includes(q)).slice(0, max);
}
/** Qo'lda to'liq yozilgan nom bitta kontragentga aynan teng bo'lsa — o'sha; bir nechta bo'lsa odam ro'yxatdan tanlaydi. */
export function aynanKontragent(r: Pick<KassaRoyxat, 'kontragentlar'>, matn: string): number | null {
  const m = r.kontragentlar.filter((x) => past(x.nom) === past(matn));
  return matn.trim() && m.length === 1 ? m[0].id : null;
}
/** Orderda xodim uchun alohida ustun yo'q: kontragent bo'lmagan odamning ismi asosning boshiga yoziladi (bosma orderda ham ko'rinadi). */
export function orderAsosi(kim: string, kontragentId: number | null, asos: string): string | null {
  const s = [kontragentId == null ? kim.trim() : '', asos.trim()].filter(Boolean).join(': ');
  return s ? s.slice(0, 300) : null;
}
export const oyOraligi = (oy: string): { dan: string; gacha: string } => {
  const [y, m] = oy.split('-').map(Number);
  return { dan: `${oy}-01`, gacha: `${oy}-${String(new Date(Date.UTC(y, m, 0)).getUTCDate()).padStart(2, '0')}` };
};
