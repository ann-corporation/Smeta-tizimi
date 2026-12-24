/**
 * Menyuli qatorlar klaviaturadan ochiladi: har guruhda bitta Tab to‘xtashi (roving tabindex), ↑/↓/Home/End qatorlar
 * orasida yuradi, Enter ochadi, Menu / Shift+F10 menyuni chiqaradi. Komponentlar o‘zgarmaydi — DOM’da belgilanadi;
 * o‘z `tabindex`i bor elementga tegilmaydi.
 */
const QATOR = '[data-kmenyu], [data-kavto] tbody tr, [data-kavto] li, [data-kavto] [data-kqator]';
const CHETDA = 'nav, [role="menu"], [role="tablist"], thead';
const BELGI = 'data-kqt';

function guruhi(el: Element): Element { return el.closest('table, ul, ol') ?? el.parentElement ?? el; }

export function qatorlarniBelgila(ildiz: ParentNode = document): void {
  const guruhlar = new Map<Element, HTMLElement[]>();
  for (const el of ildiz.querySelectorAll<HTMLElement>(QATOR)) {
    if ((el.hasAttribute('tabindex') && !el.hasAttribute(BELGI)) || el.closest(CHETDA)) continue;
    const g = guruhi(el);
    const royxat = guruhlar.get(g);
    if (royxat) royxat.push(el); else guruhlar.set(g, [el]);
  }
  for (const qatorlar of guruhlar.values()) {
    const faol = qatorlar.find((q) => q.getAttribute('tabindex') === '0') ?? qatorlar[0];
    for (const q of qatorlar) {
      q.setAttribute(BELGI, '');
      const kerak = q === faol ? '0' : '-1';
      if (q.getAttribute('tabindex') !== kerak) q.setAttribute('tabindex', kerak);
    }
  }
}

const qoshnilar = (el: Element): HTMLElement[] => {
  const g = guruhi(el);
  return Array.from(g.querySelectorAll<HTMLElement>(`[${BELGI}]`)).filter((q) => guruhi(q) === g);
};
function faolQil(el: HTMLElement): void {
  for (const q of qoshnilar(el)) q.setAttribute('tabindex', q === el ? '0' : '-1');
}

/** Enter: bosiladigan qator — o‘zi; aks holda ichidagi birinchi havola yoki «Ochish/Ko‘rish» tugmasi. */
function och(el: HTMLElement): boolean {
  if (el.classList.contains('cursor-pointer') || getComputedStyle(el).cursor === 'pointer') { el.click(); return true; }
  const ichki = el.querySelector<HTMLElement>('a[href]')
    ?? Array.from(el.querySelectorAll<HTMLButtonElement>('button:not([disabled])')).find((b) => /^(ochish|ko‘rish|открыть|open|view)/i.test((b.textContent || b.getAttribute('aria-label') || '').trim()));
  ichki?.click();
  return !!ichki;
}

function tugma(e: KeyboardEvent): void {
  const el = e.target;
  if (e.defaultPrevented || e.ctrlKey || e.metaKey || e.altKey || !(el instanceof HTMLElement) || !el.hasAttribute(BELGI)) return;
  if (e.key === 'Enter') { if (och(el)) e.preventDefault(); return; }
  const q = qoshnilar(el);
  const i = q.indexOf(el);
  const j = e.key === 'ArrowDown' ? i + 1 : e.key === 'ArrowUp' ? i - 1 : e.key === 'Home' ? 0 : e.key === 'End' ? q.length - 1 : null;
  if (j === null) return;
  e.preventDefault();
  const keyingi = q[Math.max(0, Math.min(q.length - 1, j))];
  faolQil(keyingi);
  keyingi.focus();
}
function fokus(e: FocusEvent): void {
  if (e.target instanceof HTMLElement && e.target.hasAttribute(BELGI)) faolQil(e.target);
}

let soni = 0;
let toxtat: (() => void) | null = null;

/** Bir nechta menyu egasi bo‘lsa ham bitta kuzatuvchi; oxirgisi ketganda o‘chadi. Qaytgan funksiya — chiqish. */
export function qatorKlaviaturasi(): () => void {
  if (typeof document === 'undefined' || typeof MutationObserver === 'undefined') return () => {};
  soni += 1;
  if (soni === 1) {
    let kutish = 0;
    const yangila = () => { if (!kutish) kutish = window.setTimeout(() => { kutish = 0; qatorlarniBelgila(); }, 60); };
    const kuzat = new MutationObserver(yangila);
    kuzat.observe(document.body, { childList: true, subtree: true });
    document.addEventListener('keydown', tugma);
    document.addEventListener('focusin', fokus);
    toxtat = () => { kuzat.disconnect(); window.clearTimeout(kutish); document.removeEventListener('keydown', tugma); document.removeEventListener('focusin', fokus); };
    yangila();
  } else window.setTimeout(() => qatorlarniBelgila(), 0);
  return () => { soni -= 1; if (soni === 0) { toxtat?.(); toxtat = null; } };
}
