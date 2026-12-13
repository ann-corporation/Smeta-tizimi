/** Router kontekstisiz joydan (toast, router'siz test qilinadigan komponent) SPA ichida o'tish: sahifa qayta yuklanmaydi.
 *  BrowserRouter `popstate` ni tinglaydi. */
export function ichkiOt(yol: string): void {
  if (typeof window === 'undefined') return;
  window.history.pushState({}, '', yol);
  window.dispatchEvent(new PopStateEvent('popstate'));
}
