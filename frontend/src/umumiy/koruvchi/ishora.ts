/** G'ildirak, ikki barmoq (pinch) va sichqoncha bilan surish — barcha rendererlar uchun bitta. */
import { useEffect, useRef, type RefObject } from 'react';

export type Ishora = {
  /** Masshtabni `nisbat` marta o'zgartirish; x/y — element ichidagi nuqta. */
  onKatta?: (nisbat: number, x: number, y: number) => void;
  /** true — g'ildirak faqat Ctrl/⌘ bilan kattalashtiradi (oddiy g'ildirak varaqni aylantiradi). */
  ctrlKerak?: boolean;
  /** Sichqoncha bilan tortib surish; berilmasa element scroll qilinadi. false — o'chiq. */
  onSur?: ((dx: number, dy: number) => void) | false;
};

export function useIshora(ref: RefObject<HTMLElement | null>, o: Ishora, faol: boolean = true) {
  const joriy = useRef(o);
  joriy.current = o;
  useEffect(() => {
    const el = ref.current;
    if (!el || !faol) return;
    const ichki = (x: number, y: number) => { const r = el.getBoundingClientRect(); return [x - r.left, y - r.top] as const; };

    const gildirak = (e: WheelEvent) => {
      const { onKatta, ctrlKerak } = joriy.current;
      if (!onKatta || (ctrlKerak && !(e.ctrlKey || e.metaKey))) return;
      e.preventDefault();
      const d = e.deltaMode === 1 ? e.deltaY * 16 : e.deltaY;
      onKatta(Math.exp(-Math.max(-100, Math.min(100, d)) * 0.0025), ...ichki(e.clientX, e.clientY));
    };

    let masofa = 0;
    const barmoq = (e: TouchEvent) => Math.hypot(e.touches[0].clientX - e.touches[1].clientX, e.touches[0].clientY - e.touches[1].clientY);
    const tegdi = (e: TouchEvent) => { masofa = e.touches.length === 2 ? barmoq(e) : 0; };
    const surildi = (e: TouchEvent) => {
      const { onKatta } = joriy.current;
      if (!onKatta || e.touches.length !== 2 || !masofa) return;
      e.preventDefault();
      const yangi = barmoq(e);
      onKatta(yangi / masofa, ...ichki((e.touches[0].clientX + e.touches[1].clientX) / 2, (e.touches[0].clientY + e.touches[1].clientY) / 2));
      masofa = yangi;
    };

    let oldingi: [number, number] | null = null;
    const bosdi = (e: PointerEvent) => {
      if (joriy.current.onSur === false || e.pointerType !== 'mouse' || e.button !== 0) return;
      const n = e.target as Element;
      // Matn (belgilash uchun), tugma va maydonlar ustida surilmaydi.
      if (n.closest('button, a, input, select, textarea, [data-matn]')) return;
      oldingi = [e.clientX, e.clientY];
      el.setPointerCapture?.(e.pointerId);
      el.style.cursor = 'grabbing';
      e.preventDefault();
    };
    const yurdi = (e: PointerEvent) => {
      if (!oldingi) return;
      const dx = e.clientX - oldingi[0], dy = e.clientY - oldingi[1];
      oldingi = [e.clientX, e.clientY];
      const s = joriy.current.onSur;
      if (s) s(dx, dy); else { el.scrollLeft -= dx; el.scrollTop -= dy; }
    };
    const qoydi = () => { oldingi = null; el.style.cursor = ''; };

    el.addEventListener('wheel', gildirak, { passive: false });
    el.addEventListener('touchstart', tegdi, { passive: true });
    el.addEventListener('touchmove', surildi, { passive: false });
    el.addEventListener('pointerdown', bosdi);
    el.addEventListener('pointermove', yurdi);
    el.addEventListener('pointerup', qoydi);
    el.addEventListener('pointercancel', qoydi);
    return () => {
      el.removeEventListener('wheel', gildirak);
      el.removeEventListener('touchstart', tegdi);
      el.removeEventListener('touchmove', surildi);
      el.removeEventListener('pointerdown', bosdi);
      el.removeEventListener('pointermove', yurdi);
      el.removeEventListener('pointerup', qoydi);
      el.removeEventListener('pointercancel', qoydi);
    };
  }, [ref, faol]);
}
