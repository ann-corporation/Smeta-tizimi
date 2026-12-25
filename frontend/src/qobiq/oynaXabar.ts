/**
 * Asbob oynasi (iframe) <-> Qobiq (ota) xabarlashuvi: oyna ichida havola bosilsa ota /q/a/... manzili yangilanadi,
 * shunda orqaga/oldinga va yangilash (F5) ochiq sahifani saqlaydi. Faqat o'z origin va faqat `/admin/<ichki yo'l>`.
 */
import { useEffect } from 'react';
import { useLocation, useNavigate } from 'react-router-dom';
import { oynaManzili, qobiqOynaMi, qobiqYoliga } from './reestr';

export const OYNA_YOL_XABARI = 'qobiq:oyna-yol';
/** Ota -> oyna: ochiq oyna ichida (qayta yuklamasdan) shu /admin manziliga o'tish. */
export const OYNA_BOR_XABARI = 'qobiq:oyna-bor';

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

/** Otadan kelgan «shu yerga o't» xabaridan oyna ichidagi /admin yo'li; yaroqsiz bo'lsa null. */
export function xabardanOynaYol(data: unknown, origin: string, ownOrigin: string): string | null {
  if (origin !== ownOrigin || !data || typeof data !== 'object') return null;
  const d = data as { tur?: unknown; yol?: unknown };
  if (d.tur !== OYNA_BOR_XABARI || typeof d.yol !== 'string') return null;
  const m = /^\/admin\/([^?#]*)(\?[^#]*)?$/.exec(d.yol);
  return m ? oynaManzili(m[1], m[2] ?? '') : null;
}

/** Ota: ochiq oynaga ichki yo'l yuboradi (o'z origin). */
export function oynagaYolYubor(w: Window | null, yol: string): void {
  try { w?.postMessage({ tur: OYNA_BOR_XABARI, yol }, window.location.origin); } catch { /* oyna yopilgan */ }
}

/** Oyna ichidagi admin qobig'ida: har marshrut o'zgarishida otaga joriy yo'lni yuboradi va otaning «shu yerga o't»
 *  xabarini bajaradi (faqat Qobiq oynasida). */
export function useQobiqOynaYoliniYubor(): void {
  const joy = useLocation();
  const navigate = useNavigate();
  useEffect(() => {
    if (!qobiqOynaMi()) return;
    try { window.parent.postMessage({ tur: OYNA_YOL_XABARI, yol: joy.pathname + joy.search }, window.location.origin); } catch { /* ota yo'q */ }
  }, [joy.pathname, joy.search]);
  useEffect(() => {
    if (!qobiqOynaMi()) return;
    const f = (e: MessageEvent) => {
      if (e.source !== window.parent) return;
      const yol = xabardanOynaYol(e.data, e.origin, window.location.origin);
      /* replace: ota tarix yozuvini allaqachon ochgan (takrorlanmasin). */
      if (yol) navigate(yol, { replace: true });
    };
    window.addEventListener('message', f);
    return () => window.removeEventListener('message', f);
  }, [navigate]);
}
