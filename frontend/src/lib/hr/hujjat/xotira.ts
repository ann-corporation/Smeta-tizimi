/**
 * lib/hr/hujjat/xotira.ts — «bir marta kiritish»: kadr hujjatida qo'lda yozilgan qiymatlar (raqam, asos, bo'lim …) xodim + hujjat turi bo'yicha
 * mahalliy saqlanadi va qayta ochilganda qaytadi. Buyruq raqami tizim tomonidan O'YLAB TOPILMAYDI va avtomatik oshirilmaydi:
 * oxirgi yozilgan raqam faqat TAKLIF sifatida ko'rsatiladi. Saqlangan hujjatlar bu yerdan o'zgarmaydi (faqat yangi qoralama).
 */
import type { OmborLike } from '../../hujjat-aylanish/defekt';
import type { HrHujjatTuri, KadrQolda } from './kirish';
import { Q_KALITLAR } from './kirish';

const qoldaKaliti = (kid: number, kadrId: number, tur: HrHujjatTuri) => `kadr-hujjat:${kid}:${kadrId}:${tur}`;
const raqamKaliti = (kid: number, tur: HrHujjatTuri) => `kadr-raqam:${kid}:${tur}`;

export function qoldaOl(ombor: OmborLike | null | undefined, kid: number, kadrId: number, tur: HrHujjatTuri): KadrQolda {
  try {
    const x = JSON.parse(ombor?.getItem(qoldaKaliti(kid, kadrId, tur)) || 'null') as Record<string, unknown> | null;
    if (!x || typeof x !== 'object') return {};
    const r: KadrQolda = {};
    for (const k of Q_KALITLAR) if (typeof x[k] === 'string') r[k] = x[k] as string;
    return r;
  } catch { return {}; }
}

export function qoldaYoz(ombor: OmborLike | null | undefined, kid: number, kadrId: number, tur: HrHujjatTuri, q: KadrQolda): void {
  try { ombor?.setItem(qoldaKaliti(kid, kadrId, tur), JSON.stringify(q)); } catch { /* xotira yopiq — faqat shu sessiya */ }
}

/** Shu kompaniyada shu turdagi oxirgi yozilgan raqam (faqat taklif). */
export function oxirgiRaqam(ombor: OmborLike | null | undefined, kid: number, tur: HrHujjatTuri): string | null {
  try { const x = ombor?.getItem(raqamKaliti(kid, tur)); return x && x.trim() ? x.trim() : null; } catch { return null; }
}
export function raqamniEslab(ombor: OmborLike | null | undefined, kid: number, tur: HrHujjatTuri, raqam: string | null | undefined): void {
  const r = (raqam ?? '').trim();
  if (!r) return;
  try { ombor?.setItem(raqamKaliti(kid, tur), r); } catch { /* xotira yopiq */ }
}
