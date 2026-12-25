/**
 * «Murojaat/predpisaniya o'zgardi» signali. Yangi qobiqda har asbob alohida iframe oynada ochiq turadi (qayta yuklanmaydi),
 * shuning uchun boshqa oynada yaratilgan yozuv ro'yxatda ko'rinmay qolardi. Ikki yo'l: `storage` hodisasi (boshqa oyna yozganda
 * darhol) va yashirin oynaning qayta ko'rinishi (boshqa xodim/serverda yaratilganlar uchun).
 */
import { useEffect, useRef, type RefObject } from 'react';

const KALIT = 'fz-murojaat-ozgardi';

export function murojaatOzgardi(): void {
  try { localStorage.setItem(KALIT, `${Date.now()}:${Math.random()}`); } catch { /* xotira yopiq — qayta ko'rinishda yangilanadi */ }
}

export function useMurojaatSignali(yangila: () => void, ref: RefObject<HTMLElement | null>, tayyor: boolean): void {
  const fn = useRef(yangila);
  fn.current = yangila;
  useEffect(() => {
    const f = (e: StorageEvent) => { if (e.key === KALIT) fn.current(); };
    window.addEventListener('storage', f);
    return () => window.removeEventListener('storage', f);
  }, []);
  useEffect(() => {
    if (!tayyor || !ref.current || typeof IntersectionObserver === 'undefined') return;
    let yashirin = false;
    const o = new IntersectionObserver((q) => {
      const korinadi = q[q.length - 1]?.isIntersecting === true;
      if (!korinadi) yashirin = true;
      else if (yashirin) { yashirin = false; fn.current(); }
    });
    o.observe(ref.current);
    return () => o.disconnect();
  }, [ref, tayyor]);
}
