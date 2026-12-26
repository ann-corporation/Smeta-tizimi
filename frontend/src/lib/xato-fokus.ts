/** Saqlash xatosi: birinchi noto'g'ri maydonni ko'rinadigan joyga suradi va fokus beradi (keyingi chizishdan so'ng). */
export function xatoMaydoniga(ildiz: () => ParentNode | null | undefined, selektor: string): void {
  setTimeout(() => {
    const x = ildiz()?.querySelector(selektor) as HTMLElement | null | undefined;
    if (!x) return;
    x.scrollIntoView?.({ block: 'center' });
    x.focus({ preventScroll: true });
  }, 0);
}
