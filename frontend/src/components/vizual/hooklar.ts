import { useEffect, useMemo, useRef, useState } from 'react';
import { useRahbarPanel } from '../../api/t2-rahbar-panel';
import type { IerarxiyaManba } from '../../lib/obyekt-ierarxiya';
import { panelManbasi } from '../../lib/vizual/guruh';

/** Obyekt qaysi loyiha va shartnomada: rahbar panelining keshdagi javobidan. O'qilmasa null — ro'yxat guruhsiz chiqadi, sahifa to'xtamaydi. */
export function useJoylashuv(kompaniyaId: number | null): IerarxiyaManba | null {
  const { data } = useRahbarPanel(kompaniyaId);
  return useMemo(() => (data ? panelManbasi(data.obyektlar) : null), [data]);
}

/** Og'ir o'qish blok ekranga yaqinlashganda boshlanadi. IntersectionObserver yo'q muhitda (test) — darhol. */
export function useKorindi<T extends Element>() {
  const ref = useRef<T>(null);
  const [korindi, setKorindi] = useState(() => typeof IntersectionObserver === 'undefined');
  useEffect(() => {
    if (korindi || !ref.current) return;
    const io = new IntersectionObserver((e) => { if (e.some((x) => x.isIntersecting)) { setKorindi(true); io.disconnect(); } }, { rootMargin: '200px' });
    io.observe(ref.current);
    return () => io.disconnect();
  }, [korindi]);
  return [ref, korindi] as const;
}
