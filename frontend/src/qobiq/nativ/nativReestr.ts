/**
 * Iframesiz (native) asboblar: /q ichida to'g'ridan-to'g'ri chiziladigan, o'zi to'liq (self-contained) mavjud sahifalar.
 * Ro'yxatda YO'Q yo'l — eski usul (AsbobOyna, iframe) bilan ochiladi (zaxira). Yangi asbobni ko'chirish = shu ro'yxatga
 * qo'shish + NativOyna.tsx dagi KOMPONENT jadvaliga lazy import. Sahifaning o'zi o'zgarmaydi (mantiq /admin dagi bilan bir xil).
 */
import { SAHIFALAR } from '../../lib/reestr/sahifa';
import { QOBIQ_REESTR } from '../reestr';

export type NativAsbob = { kalit: string; /** Mavjud /admin yo'l shablonlari (react-router sintaksisi). */ marshrut: readonly string[]; /** Asosiy yo'l (sarlavha uchun). */ yol: string };

export const NATIV_ASBOBLAR: readonly NativAsbob[] = [
  { kalit: 'holat', yol: '/admin/holat', marshrut: ['/admin/holat/:id', '/admin/holat'] },
  { kalit: 'fakt', yol: '/admin/fakt', marshrut: ['/admin/fakt'] },
  { kalit: 'f2-tayyorlash', yol: '/admin/f2-tayyorlash', marshrut: ['/admin/f2-tayyorlash'] },
  { kalit: 'nakopitelniy', yol: '/admin/nakopitelniy', marshrut: ['/admin/nakopitelniy'] },
  { kalit: 'aosr', yol: '/admin/aosr', marshrut: ['/admin/aosr'] },
  { kalit: 'shartnoma-liniya', yol: '/admin/shartnoma-liniya', marshrut: ['/admin/shartnoma-liniya'] },
  { kalit: 'logistika', yol: '/admin/logistika', marshrut: ['/admin/logistika'] },
];

const asbobYoldan = (yol: string): NativAsbob | null => {
  const p = yol.split('?')[0].split('#')[0].replace(/\/+$/, '');
  for (const a of NATIV_ASBOBLAR) {
    if (p === a.yol) return a;
    if (a.kalit === 'holat' && /^\/admin\/holat\/\d{1,12}$/.test(p)) return a;
  }
  return null;
};

/** Manzil (`/admin/...` + ixtiyoriy `?...`) iframesiz ochiladigan asbobnikimi. */
export function nativKalit(manzil: string | null | undefined): string | null {
  return manzil ? asbobYoldan(manzil)?.kalit ?? null : null;
}

/** Asbob sarlavhasi (reestr nomi); native bo'lmasa null. */
export function nativSarlavha(manzil: string): string | null {
  const a = asbobYoldan(manzil);
  if (!a) return null;
  const s = SAHIFALAR.find((x) => x.kalit === a.kalit);
  return QOBIQ_REESTR.asbobNomlari[a.kalit] ?? s?.nom ?? null;
}
