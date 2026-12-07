import { useCallback, useEffect, useRef, useState } from 'react';

const NONE: readonly number[] = [];

/**
 * Ildiz ko'rinishda faqat ekranda (yoki unga yaqin) ko'ringan qatorlar/kartalar obyekt id'larini to'playdi.
 * Bir marta ko'ringan id ro'yxatda qoladi (qayta yashirinsa so'rov takrorlanmaydi). IntersectionObserver
 * yo'q muhitda (eski brauzer / jsdom) — id'lar darhol ko'rinadi deb olinadi (eski xatti-harakat).
 * `track(kalit)` — `<tr ref={track(kalit, ids)}>` uchun ref qaytaradi.
 */
export function useVisibleObjects(active: boolean) {
  const [visible, setVisible] = useState<readonly number[]>(NONE);
  const observer = useRef<IntersectionObserver | null>(null);
  const idsOf = useRef(new Map<Element, readonly number[]>());
  const elOf = useRef(new Map<string, Element>());
  const add = useCallback((ids: readonly number[]) => {
    setVisible(prev => {
      const have = new Set(prev);
      const fresh = ids.filter(id => !have.has(id));
      return fresh.length ? [...prev, ...fresh] : prev;
    });
  }, []);
  const io = useCallback(() => {
    if (observer.current || typeof IntersectionObserver === 'undefined') return observer.current;
    observer.current = new IntersectionObserver(entries => {
      const ids: number[] = [];
      for (const e of entries) if (e.isIntersecting) ids.push(...(idsOf.current.get(e.target) ?? NONE));
      if (ids.length) add(ids);
    }, { rootMargin: '200px' });
    return observer.current;
  }, [add]);
  useEffect(() => () => { observer.current?.disconnect(); observer.current = null; }, []);
  const track = useCallback((key: string, ids: readonly number[]) => (el: Element | null) => {
    const prev = elOf.current.get(key);
    if (!el) {
      if (prev) { observer.current?.unobserve(prev); idsOf.current.delete(prev); elOf.current.delete(key); }
      return;
    }
    if (!active) return;
    idsOf.current.set(el, ids);
    if (prev === el) return;
    if (prev) { observer.current?.unobserve(prev); idsOf.current.delete(prev); }
    elOf.current.set(key, el);
    const o = io();
    if (o) o.observe(el); else queueMicrotask(() => add(ids));
  }, [active, io, add]);
  return { visible, track };
}
