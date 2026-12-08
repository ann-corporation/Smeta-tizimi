/**
 * Asbob oynasi (iframe) <-> Qobiq (ota) xabarlashuvi: oyna ichida havola bosilsa ota /q/a/... manzili yangilanadi,
 * shunda orqaga/oldinga va yangilash (F5) ochiq sahifani saqlaydi. Faqat o'z origin va faqat `/admin/<ichki yo'l>`.
 */
import { useEffect } from 'react';
import { useLocation } from 'react-router-dom';
import { oynaManzili, qobiqOynaMi, qobiqYoliga } from './reestr';

export const OYNA_YOL_XABARI = 'qobiq:oyna-yol';

/** Oyna xabaridan ota uchun /q/a/... yo'li; yaroqsiz (boshqa origin, boshqa tur, /admin tashqarisi) bo'lsa null. */
export function xabardanQobiqYol(data: unknown, origin: string, ownOrigin: string): string | null {
  if (origin !== ownOrigin || !data || typeof data !== 'object') return null;
  const d = data as { tur?: unknown; yol?: unknown };
  if (d.tur !== OYNA_YOL_XABARI || typeof d.yol !== 'string') return null;
  const m = /^(\/admin\/[^?#]*)(\?[^#]*)?/.exec(d.yol);
  if (!m) return null;
  const manzil = oynaManzili(m[1].slice('/admin/'.length), m[2] ?? '');
  return manzil ? qobiqYoliga(manzil) : null;
}

/** Oyna ichidagi admin qobig'ida: har marshrut o'zgarishida otaga joriy yo'lni yuboradi (faqat Qobiq oynasida). */
export function useQobiqOynaYoliniYubor(): void {
  const joy = useLocation();
  useEffect(() => {
    if (!qobiqOynaMi()) return;
    try { window.parent.postMessage({ tur: OYNA_YOL_XABARI, yol: joy.pathname + joy.search }, window.location.origin); } catch { /* ota yo'q */ }
  }, [joy.pathname, joy.search]);
}
