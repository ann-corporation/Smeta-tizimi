import { useEffect, useRef, useState } from 'react';
import { f2QoralamaPreview, type F2PreviewQator } from '../../api/t2-f2-qoralama-preview';
import type { SummaPaket } from '../../lib/summa-paket';

export type F2ServerJami = {
  /** `bosh` - so'rov yo'q; `hisoblanmoqda` - kutilmoqda (oldingi server paketi saqlanadi); `tayyor`; `xato`. */
  holat: 'bosh' | 'hisoblanmoqda' | 'tayyor' | 'xato';
  /** Oxirgi SERVER paketi (hisoblanmoqda paytida eskisi); hech qachon mijozda hisoblanmaydi. */
  paket: SummaPaket | null;
  xato: string | null;
};

/** Debounce (>= 500 ms): har tahrirdan keyin kutiladi; yangi tahrir - oldingi so'rov BEKOR (bir vaqtda bitta so'rov). */
export const F2_PREVIEW_DEBOUNCE_MS = 600;

export function useF2QoralamaServerJami(p: { obyektId: number | null; aktId: number | null; qatorlar: readonly F2PreviewQator[] | null }, debounceMs = F2_PREVIEW_DEBOUNCE_MS): F2ServerJami {
  const [s, setS] = useState<F2ServerJami>({ holat: 'bosh', paket: null, xato: null });
  const kalit = p.obyektId == null || !p.qatorlar || p.qatorlar.length === 0 ? null : `${p.obyektId}|${p.aktId ?? ''}|${JSON.stringify(p.qatorlar)}`;
  const joriy = useRef({ ...p });
  joriy.current = p;
  const obyektRef = useRef<number | null>(null);
  useEffect(() => {
    if (kalit == null) { setS({ holat: 'bosh', paket: null, xato: null }); return; }
    const c = new AbortController();
    // Boshqa obyektga o'tilsa eski paket ko'rsatilmaydi.
    const yangiObyekt = obyektRef.current !== joriy.current.obyektId; obyektRef.current = joriy.current.obyektId;
    setS((o) => ({ holat: 'hisoblanmoqda', paket: yangiObyekt ? null : o.paket, xato: null }));
    const taymer = setTimeout(() => {
      const { obyektId, aktId, qatorlar } = joriy.current;
      if (obyektId == null || !qatorlar) return;
      f2QoralamaPreview({ obyektId, aktId, qatorlar, signal: c.signal })
        .then((r) => { if (!c.signal.aborted) setS({ holat: 'tayyor', paket: r.paket, xato: null }); })
        .catch((e: unknown) => { if (!c.signal.aborted) setS(() => ({ holat: 'xato', paket: null, xato: e instanceof Error ? e.message : 'xato' })); });
    }, debounceMs);
    return () => { clearTimeout(taymer); c.abort(); };
  }, [kalit, debounceMs]);
  return s;
}
