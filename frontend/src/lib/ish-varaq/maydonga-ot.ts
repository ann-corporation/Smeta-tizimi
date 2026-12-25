/** Yetishmayotgan maydonga fokus — sahifa sakramaydi: faqat maydon ekrandan tashqarida bo'lsa, eng kam suriladi. */
export function maydongaOt(el: HTMLElement | null | undefined): void {
  if (!el) return;
  const r = el.getBoundingClientRect();
  if (r.top < 0 || r.bottom > window.innerHeight) el.scrollIntoView?.({ block: 'nearest' });
  el.focus({ preventScroll: true });
}
