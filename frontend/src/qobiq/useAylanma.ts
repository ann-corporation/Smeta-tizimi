/**
 * Gorizontal aylanadigan chip/tab qatori (Telegram uslubi): scrollbar ko'rinmaydi (qobiq-a.css `.qb-aylanma`),
 * faol element (aria-selected="true" yoki aria-current) ko'rinadigan joyga aylanadi, qator chetida kesilgan
 * tomon `data-kesik` ("l" | "r" | "lr") orqali belgilanadi (yumshoq fade). Hisob-kitobga aloqasi yo'q.
 */
import { useEffect, useRef } from 'react';

export function useAylanma<T extends HTMLElement = HTMLDivElement>(faolKalit?: unknown) {
  const ref = useRef<T>(null);

  useEffect(() => {
    const el = ref.current;
    if (!el) return;
    const belgila = () => {
      const chap = el.scrollLeft > 1;
      const ong = el.scrollLeft + el.clientWidth < el.scrollWidth - 1;
      const q = `${chap ? 'l' : ''}${ong ? 'r' : ''}`;
      if (q) el.dataset.kesik = q;
      else delete el.dataset.kesik;
    };
    belgila();
    el.addEventListener('scroll', belgila, { passive: true });
    window.addEventListener('resize', belgila);
    return () => {
      el.removeEventListener('scroll', belgila);
      window.removeEventListener('resize', belgila);
    };
  }, []);

  useEffect(() => {
    const el = ref.current;
    if (!el) return;
    const faol = el.querySelector<HTMLElement>('[aria-selected="true"], [aria-current="page"], [aria-current="true"]');
    if (!faol) return;
    /* Faqat qator ichida gorizontal: scrollIntoView sahifani ham surib, «orqaga»dan keyin tiklangan o'rinni buzardi. */
    const q = el.getBoundingClientRect();
    const f = faol.getBoundingClientRect();
    if (f.left < q.left) el.scrollLeft -= q.left - f.left;
    else if (f.right > q.right) el.scrollLeft += f.right - q.right;
  }, [faolKalit]);

  return ref;
}
