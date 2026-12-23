/**
 * api/t2-qr-holat.ts - QR holati (/api/qr-holat): /t/<token> sahifasi uchun. Kim ekani va nimani ko'rishi serverda (cookie) hal qilinadi.
 */
import type { QrHolat } from '../lib/imzo/qr-holat';
import type { ImzoKorinish } from './t2-imzo';

export type QrHolatNatija = { ok: true; holat: QrHolat; imzolar: ImzoKorinish[] } | { ok: false; code: string };

export async function qrHolatOl(token: string): Promise<QrHolatNatija> {
  try {
    const r = await fetch('/api/qr-holat?token=' + encodeURIComponent(token));
    const j = await r.json().catch(() => null) as (QrHolat & { imzolar?: unknown; code?: unknown }) | null;
    // Chala javob (masalan faqat {ok:true}) hech qachon «haqiqiy» deb ko'rsatilmaydi
    if (r.ok && j?.ok === true && typeof j.xulosa === 'string' && typeof j.sarlavha === 'string' && j.hujjat && j.dalil && Array.isArray(j.amallar) && Array.isArray(j.imzolar))
      return { ok: true, holat: j, imzolar: j.imzolar as ImzoKorinish[] };
    return { ok: false, code: !r.ok && typeof j?.code === 'string' ? j.code : 'SERVER_XATO' };
  } catch { return { ok: false, code: 'TARMOQ' }; }
}
