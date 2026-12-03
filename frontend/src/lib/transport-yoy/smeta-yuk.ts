/**
 * SMETA IMPORTI → TRANSPORT PANELI: «Расчёт затрат транспорта» varag'ini smeta yuklash ustasi o'qiydi, taklif (`transport_yoy` yuki)
 * obyekt bo'yicha saqlanadi va Transport paneli (Hisob aktidan taqsimlash) uni tayyor holda ochadi (#744 «Qolgan»).
 * Toza mantiq + ombor (sessionStorage) — tarmoq/DB yo'q. Yuk faqat TAKLIF: yozish baribir preview → bitta «Tasdiqlash» (RPC himoyasi) orqali.
 * Pul hisoblanmaydi; o'qish mantiqi `varaq.ts` (bir manba) — `/api/f2-moslash` fayl_oqi javobi ham shu funksiyadan foydalanadi.
 */
import { daraxtPerevozka, daraxtResurslari, transportVaraqOqi, transportVaraqmi, transportYoyYuki, type TransportYoyYuk, type VaraqGrid } from './varaq';
import { yoyYukiAjrat, type YoyYuk } from './panel';

export type SmetaTransportTaklifi = { varaq: string } & TransportYoyYuk;

/** Kitobdagi birinchi transport hisobi varag'i (`chiqarish` — LRV/RES sifatida o'qilgan varaqlar, ular transport varag'i emas) → taklif. Yo'q bo'lsa null. */
export function smetaTransportTaklifi(varaqlar: ReadonlyArray<{ name: string; rows: unknown }>, tree: unknown, chiqarish: readonly string[] = []): SmetaTransportTaklifi | null {
  for (const sh of varaqlar) {
    if (chiqarish.includes(sh.name) || !transportVaraqmi(sh.name, sh.rows as VaraqGrid)) continue;
    const v = transportVaraqOqi(sh.rows as VaraqGrid);
    if (v) return { varaq: sh.name, ...transportYoyYuki(v, daraxtResurslari(tree), 0.5, daraxtPerevozka(tree)) };
  }
  return null;
}

export type Ombor = Pick<Storage, 'getItem' | 'setItem' | 'removeItem'>;
export const TAKLIF_UMRI_MS = 24 * 60 * 60 * 1000;
const kalit = (obyektId: number) => `t2-transport-taklif:${obyektId}`;

type Saqlangan = { v: 1; fayl: string | null; vaqt: number; taklif: SmetaTransportTaklifi };

/** Taklifni obyekt bo'yicha saqlaydi (guruhi yo'q taklif saqlanmaydi). Ombor xatosi — jim (import buzilmaydi). */
export function taklifniSaqla(ombor: Ombor | null | undefined, obyektId: number, taklif: SmetaTransportTaklifi, fayl: string | null, hozir = Date.now()): boolean {
  if (!ombor || !Number.isSafeInteger(obyektId) || obyektId <= 0 || taklif.qatorlar.length === 0) return false;
  try { ombor.setItem(kalit(obyektId), JSON.stringify({ v: 1, fayl, vaqt: hozir, taklif } satisfies Saqlangan)); return true; } catch { return false; }
}

/** Saqlangan taklif (24 soatdan eski yoki buzilgani — null va o'chiriladi). */
export function taklifniOl(ombor: Ombor | null | undefined, obyektId: number, hozir = Date.now()): { yuk: YoyYuk; fayl: string | null } | null {
  if (!ombor || !Number.isSafeInteger(obyektId) || obyektId <= 0) return null;
  try {
    const xom = ombor.getItem(kalit(obyektId));
    if (!xom) return null;
    const s = JSON.parse(xom) as Partial<Saqlangan>;
    const yuk = s.v === 1 && typeof s.vaqt === 'number' && hozir - s.vaqt <= TAKLIF_UMRI_MS && hozir >= s.vaqt - 60_000 ? yoyYukiAjrat({ transport_yoy: s.taklif }) : null;
    if (!yuk) { ombor.removeItem(kalit(obyektId)); return null; }
    return { yuk, fayl: typeof s.fayl === 'string' ? s.fayl : null };
  } catch { return null; }
}

export function taklifniOchir(ombor: Ombor | null | undefined, obyektId: number): void {
  try { ombor?.removeItem(kalit(obyektId)); } catch { /* jim */ }
}
