/**
 * api/t2-qr-holat.ts - QR holati (/api/qr-holat): /t/<token> sahifasi uchun. Kim ekani va nimani ko'rishi serverda (cookie) hal qilinadi.
 */
import type { QrHolat } from '../lib/imzo/qr-holat';
import type { QrImzoYoli } from '../lib/imzo/qr-dalil';
import type { ImzoKorinish } from './t2-imzo';

export type QrHolatNatija = { ok: true; holat: QrHolat; imzolar: ImzoKorinish[]; yoli: QrImzoYoli | null } | { ok: false; code: string };

/** Chala yoki eski server javobi - null: sahifa imzolar ro'yxatini avvalgidek ko'rsatadi. */
export function yoliOl(v: unknown): QrImzoYoli | null {
  const y = v as QrImzoYoli | null | undefined;
  return y && typeof y.matn === 'string' && Array.isArray(y.qadamlar) && Array.isArray(y.yol) && y.chiqargan ? y : null;
}

export async function qrHolatOl(token: string): Promise<QrHolatNatija> {
  try {
    const r = await fetch('/api/qr-holat?token=' + encodeURIComponent(token));
    const j = await r.json().catch(() => null) as (QrHolat & { imzolar?: unknown; imzo_yoli?: unknown; code?: unknown }) | null;
    // Chala javob (masalan faqat {ok:true}) hech qachon «haqiqiy» deb ko'rsatilmaydi
    if (r.ok && j?.ok === true && typeof j.xulosa === 'string' && typeof j.sarlavha === 'string' && j.hujjat && j.dalil && Array.isArray(j.amallar) && Array.isArray(j.imzolar))
      return { ok: true, holat: j, imzolar: j.imzolar as ImzoKorinish[], yoli: yoliOl(j.imzo_yoli) };
    return { ok: false, code: !r.ok && typeof j?.code === 'string' ? j.code : 'SERVER_XATO' };
  } catch { return { ok: false, code: 'TARMOQ' }; }
}
