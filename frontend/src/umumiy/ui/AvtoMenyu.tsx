/**
 * Ichidagi HAR joyda o‘ng tugma bizning menyuni ochadi. Sahifa o‘zi menyu ulagan joyda (`useKontekstMenyu`) o‘shaniki
 * ishlaydi (u hodisani to‘xtatadi); qolgan qator, karta va tugmalar uchun bandlar `avto-bandlar.ts` dan.
 */
import { useRef, type KeyboardEvent, type MouseEvent, type PointerEvent, type ReactNode, type TouchEvent } from 'react';
import { useKontekstMenyu } from './KontekstMenyu';
import { avtoBandlar } from './avto-bandlar';

export function AvtoMenyu({ children }: { children: ReactNode }) {
  const { bog, menyu } = useKontekstMenyu();
  const nishon = useRef<{ el: Element | null; ildiz: Element | null; teginish: boolean }>({ el: null, ildiz: null, teginish: false });
  const ol = (e: { target: EventTarget; currentTarget: Element }) => {
    nishon.current.el = e.target instanceof Element ? e.target : null;
    /* Portaldagi oyna (modal) DOM bo‘yicha o‘ramdan tashqarida — ildiz shu oynaning o‘zi. */
    const el = nishon.current.el;
    nishon.current.ildiz = !el || e.currentTarget.contains(el) ? e.currentTarget : (el.closest('[role="dialog"], [role="alertdialog"]') ?? document.body);
  };
  /* `data-kmenyu` ataylab olinmaydi: butun sahifada matn belgilash o‘chib qolmasin. */
  const h = bog(() => {
    const { el, ildiz, teginish } = nishon.current;
    if (!el || !ildiz) return [];
    return avtoBandlar(el, ildiz, teginish).bandlar;
  });
  return (
    <div className="contents" data-kavto=""
      onPointerDown={(e: PointerEvent) => { if (e.pointerType === 'mouse') nishon.current.teginish = false; }}
      onContextMenu={(e: MouseEvent<HTMLDivElement>) => { if (e.defaultPrevented) return; ol(e); h.onContextMenu(e); }}
      onKeyDown={(e: KeyboardEvent<HTMLDivElement>) => { if (e.defaultPrevented) return; ol(e); nishon.current.teginish = false; h.onKeyDown(e); }}
      onTouchStart={(e: TouchEvent<HTMLDivElement>) => { ol(e); nishon.current.teginish = true; h.onTouchStart(e); }}
      onTouchMove={h.onTouchMove} onTouchEnd={h.onTouchEnd} onTouchCancel={h.onTouchCancel}>
      {children}
      {menyu}
    </div>
  );
}
