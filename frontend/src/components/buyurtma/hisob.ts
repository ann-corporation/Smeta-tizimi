import type { T2Zayavka } from '../../api/t2-zayavka';
import type { BuyurtmaRoyxatQator } from '../../api/t2-buyurtma';
import { NDS_SUKUT_FOIZ, ndsFoizTozala } from '../../lib/hisob-yadro';
import { kunlarSoni } from '../../lib/pul-va-zarar/qotgan';

/** Zayavkaning yetkazilmagan qismi (noma'lum bo'lsa - to'liq so'ralgan miqdor). */
export function buyurtmaMiqdori(z: Pick<T2Zayavka, 'requestedQty' | 'deliveredQty' | 'remainingQty'>): number {
  const qolgan = z.remainingQty ?? z.requestedQty - (z.deliveredQty || 0);
  return qolgan > 0 ? qolgan : z.requestedQty;
}

/** QQS tanlovi: '' — noma'lum (sukut), '0' — QQSsiz, umumiy stavka yoki o'zi yozadi. */
export type QqsTanlov = '' | '0' | 'umumiy' | 'boshqa';
/** Tanlovdan stavka: noma'lum — null (12 ham, 0 ham emas); noto'g'ri yozilgan — 'XATO'. */
export function qqsStavkasi(tanlov: QqsTanlov, boshqa: string): number | null | 'XATO' {
  if (tanlov === '') return null;
  if (tanlov !== 'boshqa') return tanlov === '0' ? 0 : NDS_SUKUT_FOIZ;
  const m = boshqa.trim().replace(',', '.');
  return (/^\d{1,2}(\.\d{1,2})?$/.test(m) ? ndsFoizTozala(Number(m)) : null) ?? 'XATO';
}

/** Hali topshirilmagan buyurtma muddatidan necha kun o'tgan. Muddat yo'q, o'qib bo'lmaydi yoki o'tmagan — 0. */
export function buyurtmaKechikishi(b: Pick<BuyurtmaRoyxatQator, 'holat' | 'muddat'>, bugun: string): number {
  if (!b.muddat || !['yuborildi', 'qabul_qilindi', 'bajarilmoqda', 'tayyor'].includes(b.holat)) return 0;
  return kunlarSoni(b.muddat, bugun) ?? 0;
}
