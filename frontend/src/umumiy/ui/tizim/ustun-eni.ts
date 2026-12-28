/**
 * Ustun enini sudrab o'zgartirish — barcha `table.fz-table` uchun bitta delegatsiya (sahifa kodiga tegmaydi).
 * Sarlavhaning o'ng chetidan (8px) sudraladi; o'sha chetni ikki marta bosish asl enga qaytaradi.
 */
const CHET = 8;

function chetdagiSarlavha(e: MouseEvent): HTMLTableCellElement | null {
  const th = (e.target as Element | null)?.closest?.('table.fz-table thead th') as HTMLTableCellElement | null;
  if (!th) return null;
  const r = th.getBoundingClientRect();
  return e.clientX >= r.right - CHET && e.clientX <= r.right ? th : null;
}

function enQoy(th: HTMLElement, px: number | null): void {
  const v = px == null ? '' : `${px}px`;
  th.style.width = v; th.style.minWidth = v; th.style.maxWidth = v;
}

export function ustunEniUla(ildiz: Document = document): () => void {
  let sudraladi = false;
  let kursor: HTMLElement | null = null;
  const yurit = (e: MouseEvent) => {
    if (sudraladi) return;
    const th = chetdagiSarlavha(e);
    if (kursor && kursor !== th) { kursor.style.cursor = ''; kursor = null; }
    if (th) { th.style.cursor = 'col-resize'; kursor = th; }
  };
  const bos = (e: MouseEvent) => {
    const th = e.button === 0 ? chetdagiSarlavha(e) : null;
    if (!th) return;
    e.preventDefault(); e.stopPropagation();
    sudraladi = true;
    const x0 = e.clientX, w0 = th.getBoundingClientRect().width;
    let surildi = false;
    const sur = (m: MouseEvent) => { surildi = true; enQoy(th, Math.max(48, Math.round(w0 + m.clientX - x0))); };
    const qoyib = () => {
      sudraladi = false;
      ildiz.removeEventListener('mousemove', sur);
      ildiz.removeEventListener('mouseup', qoyib);
      /* Sudrashdan keyingi «click» saralashni ishga tushirmasin. */
      if (surildi) {
        const yut = (c: Event) => { c.stopPropagation(); c.preventDefault(); };
        ildiz.addEventListener('click', yut, { capture: true, once: true });
        window.setTimeout(() => ildiz.removeEventListener('click', yut, true), 0);
      }
    };
    ildiz.addEventListener('mousemove', sur);
    ildiz.addEventListener('mouseup', qoyib);
  };
  const ikki = (e: MouseEvent) => { const th = chetdagiSarlavha(e); if (th) enQoy(th, null); };
  ildiz.addEventListener('mousemove', yurit);
  ildiz.addEventListener('mousedown', bos, true);
  ildiz.addEventListener('dblclick', ikki);
  return () => {
    ildiz.removeEventListener('mousemove', yurit);
    ildiz.removeEventListener('mousedown', bos, true);
    ildiz.removeEventListener('dblclick', ikki);
  };
}
