/**
 * jurnallar/sinx.ts — umumiy jurnalning kunlik qismi: brauzer qoralamasi (qoshimcha.ts, o'chirilmaydi) <-> server.
 * Qoidalar:
 *  - server bor bo'lsa server yozuvi asosiy; brauzer nusxasi zaxira sifatida qoladi (HECH QACHON o'chirilmaydi);
 *  - birinchi ochilishda brauzerdagi kunlar serverga ko'chiriladi; serverda bor kun ustiga yozilmaydi (RPC ham shunday);
 *  - yuborilmagan tahrir (tarmoq yo'q) «navbatda» deb belgilanadi va keyingi ochilishda o'sha kutilgan versiya bilan yuboriladi.
 */
import type { KunQoshimcha, OmborLike, QoshimchaXarita } from '../ish-jurnali/qoshimcha';
import type { ServerKun } from '../../api/t2-jurnallar';

export const kochdiKalit = (k: number, o: number) => `ish-jurnali-kochirildi:${k}:${o}`;
export const navbatKalit = (k: number, o: number) => `ish-jurnali-navbat:${k}:${o}`;
/** Navbat: sana -> tahrir boshlangan paytdagi server versiyasi (null = serverda kun yo'q edi). */
export type Navbat = Record<string, number | null>;

export const bushKunmi = (q: KunQoshimcha): boolean => !q.tasdiq && q.toxtashSoat == null && !q.obHavo.trim() && !q.harorat.trim() && !q.sharoit.trim() && !q.toxtash.trim() && !q.izoh.trim();
export const kochadiganKunlar = (x: QoshimchaXarita): Array<{ sana: string } & KunQoshimcha> =>
  Object.entries(x).filter(([, q]) => !bushKunmi(q)).map(([sana, q]) => ({ sana, ...q })).sort((a, b) => a.sana.localeCompare(b.sana)).slice(-400);

export function navbatOl(ombor: OmborLike | null | undefined, k: number, o: number): Navbat {
  try {
    const x = JSON.parse(ombor?.getItem(navbatKalit(k, o)) || 'null') as unknown;
    if (!x || typeof x !== 'object' || Array.isArray(x)) return {};
    return Object.fromEntries(Object.entries(x).filter(([s, v]) => /^\d{4}-\d{2}-\d{2}$/.test(s) && (v === null || typeof v === 'number'))) as Navbat;
  } catch { return {}; }
}
export function navbatYoz(ombor: OmborLike | null | undefined, k: number, o: number, n: Navbat): void {
  try { ombor?.setItem(navbatKalit(k, o), JSON.stringify(n)); } catch { /* xotira yopiq */ }
}

/** Ekranda ko'rsatiladigan xarita: brauzer nusxasi ustiga server kunlari; navbatdagi (yuborilmagan) kunlar brauzerniki qoladi. */
export function birlashtir(mahalliy: QoshimchaXarita, server: readonly ServerKun[], navbat: Navbat): QoshimchaXarita {
  const out: QoshimchaXarita = { ...mahalliy };
  for (const { sana, versiya: _v, ...q } of server) if (!(sana in navbat)) out[sana] = q;
  return out;
}
