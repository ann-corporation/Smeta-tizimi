import { useEffect, useRef, useState, type RefObject } from 'react';

/**
 * Og'ir panel faqat ko'rinish maydoniga kirganda so'rov boshlashi uchun (IntersectionObserver).
 * Bir marta ko'ringach `true` bo'lib qoladi (panel qayta yashirinsa so'rov takrorlanmaydi). IntersectionObserver yo'q
 * muhitda (eski brauzer / jsdom) — darhol `true` (panel ishlashda davom etadi).
 */
export function useKorinadi<T extends Element = HTMLDivElement>(oldindan = false): [RefObject<T | null>, boolean] {
  const ref = useRef<T | null>(null);
  const [korindi, setKorindi] = useState(oldindan);
  useEffect(() => {
    if (korindi) return;
    const el = ref.current;
    if (!el || typeof IntersectionObserver === 'undefined') { setKorindi(true); return; }
    const io = new IntersectionObserver((e) => { if (e.some((x) => x.isIntersecting)) { setKorindi(true); io.disconnect(); } }, { rootMargin: '120px' });
    io.observe(el);
    return () => io.disconnect();
  }, [korindi]);
  return [ref, korindi];
}
