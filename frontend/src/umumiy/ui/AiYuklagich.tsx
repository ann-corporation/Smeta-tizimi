import { Suspense, lazy, useEffect, useMemo, useRef, useState } from 'react';

/* QURAI AI: AiHelper paneli og'ir, shuning uchun birinchi «ai:ochish» yoki «kamchilik:ochish» so'rovigacha yuklanmaydi;
   yuklangach oxirgi so'rov AiHelper tinglovchisi tayyor bo'lgach qayta yuboriladi. */
const AI_HODISALAR = ['ai:ochish', 'kamchilik:ochish'] as const;

/** `darhol` — so'rovni kutmasdan fonda yuklaydi (yuklanguncha bosilgan tugma ham yo'qolmaydi). */
export function useAiYuklagich(darhol = false) {
  const [soraldi, setSoraldi] = useState(false);
  const saqla = useRef<CustomEvent | null>(null);
  const tayyor = useRef(false);   // AiHelper o'zi tinglayapti: bu yerda endi hech narsa ushlanmaydi
  useEffect(() => {
    const f = (e: Event) => {
      if (tayyor.current) return;
      saqla.current = new CustomEvent(e.type, { detail: (e as CustomEvent).detail ?? {} });
      setSoraldi(true);
    };
    for (const h of AI_HODISALAR) window.addEventListener(h, f);
    return () => { for (const h of AI_HODISALAR) window.removeEventListener(h, f); };
  }, []);
  const Panel = useMemo(() => lazy(async () => {
    const m = await import('./AiHelper');
    return { default: function AiPanel() {
      useEffect(() => {
        tayyor.current = true;
        const e = saqla.current; saqla.current = null;
        if (e) window.dispatchEvent(e);
        return () => { tayyor.current = false; };
      }, []);
      return <m.AiHelper />;
    } };
  }), []);
  return soraldi || darhol ? <Suspense fallback={null}><Panel /></Suspense> : null;
}
