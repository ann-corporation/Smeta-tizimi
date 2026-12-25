/**
 * Ichki aylanadigan quti (Fakt jadvali, bo'limlar daraxti): o'rtada turganda aylantirish sahifaga sizib o'tmaydi
 * (CSS `overscroll-contain` klassi), lekin quti CHETIDA turganda (tepasida, oxirida yoki umuman aylanmaydigan) g'ildirak
 * sahifaga o'tadi — aks holda sahifa pastda qolib ketardi.
 */
import { useCallback, useEffect, useRef } from 'react';

type Olcham = { scrollTop: number; scrollHeight: number; clientHeight: number };

/** `'auto'` — sahifaga o'tkazilsin; `''` — CSS klass hukm qiladi. O'lchab bo'lmasa (balandlik 0) — tegilmaydi. */
export function chetHolati({ scrollTop, scrollHeight, clientHeight }: Olcham): 'auto' | '' {
  if (clientHeight <= 0) return '';
  return scrollTop <= 1 || scrollTop >= scrollHeight - clientHeight - 1 ? 'auto' : '';
}

const qoll = (el: HTMLElement) => { const v = chetHolati(el); if (el.style.overscrollBehaviorY !== v) el.style.overscrollBehaviorY = v; };
const HODISALAR = ['scroll', 'wheel', 'pointerenter'] as const;

/** Qutiga qo'yiladigan barqaror ref. */
export function useChetdanOtish(): (el: HTMLElement | null) => void {
  const quti = useRef<HTMLElement | null>(null);
  const yangila = useCallback(() => { if (quti.current) qoll(quti.current); }, []);
  const ref = useCallback((el: HTMLElement | null) => {
    for (const h of HODISALAR) quti.current?.removeEventListener(h, yangila);
    quti.current = el;
    for (const h of HODISALAR) el?.addEventListener(h, yangila, { passive: true });
    yangila();
  }, [yangila]);
  useEffect(yangila); // mazmun balandligi o'zgarsa (filtr, bo'lim)
  return ref;
}
