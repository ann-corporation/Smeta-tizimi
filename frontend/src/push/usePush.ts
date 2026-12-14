/**
 * Push React ulagichlari (F3). `usePushYangila(k, fn)` — server signali kelganda `fn` BIR marta chaqiriladi; WS uzilib qayta ulanganda ham
 * (o'tkazib yuborilgan hodisalar uchun); WS umuman tushib turganda — faqat ko'rinib turgan varaqda SEKIN zaxira (>= 10 daqiqa).
 * Ochiq WS bo'lsa davriy so'rov YO'Q.
 */
import { useEffect, useRef, useSyncExternalStore } from 'react';
import { korinishliDavriy } from '../lib/yagona-sorov';
import type { SignalTuri } from '../../../workers/suhbat/src/kontrakt';
import { pushMarkaz, type Snap } from './pushMarkaz';

/** WS tushganda zaxira o'qish oralig'i (AGENTS §7.4: polling sikli yo'q; faqat zaxira). */
export const ZAXIRA_MS = 600_000;

const BOSH: Snap = { ochiq: false, oqilmagan: 0 };

/** Ulanishni ushlab turadi (abunachi sanagichi) va holatini beradi. */
export function usePushHolat(): Snap {
  useEffect(() => pushMarkaz.abuna(), []);
  return useSyncExternalStore(pushMarkaz.snapTingla, pushMarkaz.snap, () => BOSH);
}

/** Qobiq nishoni: jami o'qilmagan suhbat xabarlari (push dan; HTTP so'rovi yo'q). */
export const usePushOqilmagan = (): number => usePushHolat().oqilmagan;

export function usePushYangila(k: SignalTuri, yangila: (kompaniya: number | null) => void, zaxiraMs = ZAXIRA_MS): void {
  const ref = useRef(yangila);
  ref.current = yangila;
  const { ochiq } = usePushHolat();
  useEffect(() => pushMarkaz.signalTingla(k, kid => ref.current(kid)), [k]);
  useEffect(() => pushMarkaz.qaytaTingla(() => ref.current(null)), []);
  useEffect(() => (ochiq ? undefined : korinishliDavriy(() => ref.current(null), zaxiraMs, { darhol: false })), [ochiq, zaxiraMs]);
}