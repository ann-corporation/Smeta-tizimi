/**
 * Obyekt variantlari keyinroq «Loyiha › Shartnoma» guruhlariga qayta chiziladi (ObyektOptionlari o'z holati bilan) — shunda
 * brauzer birinchi variantni tanlab qo'yadi, sahifa esa boshqa obyekt bilan ishlaydi. Variantlar almashsa tanlov qaytariladi.
 */
const kuzatuv = new WeakMap<HTMLSelectElement, MutationObserver>();
export const tanlovSaqla = (qiymat: number | null) => (el: HTMLSelectElement | null): void => {
  if (!el) return;
  kuzatuv.get(el)?.disconnect();
  if (qiymat == null) return;
  const qaytar = () => { if (el.value !== String(qiymat) && el.querySelector(`option[value="${qiymat}"]`)) el.value = String(qiymat); };
  const o = new MutationObserver(qaytar);
  o.observe(el, { childList: true, subtree: true });
  kuzatuv.set(el, o);
  qaytar();
};
