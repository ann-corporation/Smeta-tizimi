/**
 * «Kamchilik ayting» — mijoz kuzatuvi (passiv): oxirgi ~20 harakat/navigatsiya, konsol xatolari va muvaffaqiyatsiz API chaqiruvlari
 * (FAQAT usul+yo'l+status). Hech narsa serverga o'zi yuborilmaydi: foydalanuvchi rozilik bilan yuborganda `kamchilikIzi()` o'qiladi.
 * Matn, forma qiymati, so'rov/javob tanasi, sarlavha YIG'ILMAYDI. Elementlar faqat data-testid / aria-label / tag bilan belgilanadi.
 */
import { MAX_HARAKAT, MAX_XATO, apiXatoTozala, halqa, konsolXatoTozala, sirTozala, yolTozala, type ApiXato, type Harakat, type KonsolXato } from './tozala';
import { joriyKirishSkripti } from '../../_shared/versiya';

const harakatlar = halqa<Harakat & { at: number }>(MAX_HARAKAT);
const xatolar = halqa<KonsolXato & { at: number }>(MAX_XATO);
const apiXatolar = halqa<ApiXato & { at: number }>(MAX_XATO);
let ulangan = false;

const ago = (at: number) => Math.round((Date.now() - at) / 1000);

export function belgi(el: Element | null): string {
  const e = el?.closest?.('[data-testid],[aria-label],button,a,input,select,textarea') ?? el;
  if (!e) return '';
  const tid = e.getAttribute('data-testid'); if (tid) return 'testid:' + sirTozala(tid, 60);
  const al = e.getAttribute('aria-label'); if (al) return 'aria:' + sirTozala(al, 60);
  return e.tagName.toLowerCase();
}

export function kamchilikKuzatuvniUla(): void {
  if (ulangan || typeof window === 'undefined') return;
  ulangan = true;
  const nav = () => harakatlar.push({ t: 'nav', yol: yolTozala(location.pathname), ago: 0, at: Date.now() });
  nav();
  for (const k of ['pushState', 'replaceState'] as const) {
    const asl = history[k].bind(history);
    history[k] = ((...a: Parameters<History['pushState']>) => { const r = asl(...a); nav(); return r; }) as History['pushState'];
  }
  window.addEventListener('popstate', nav);
  document.addEventListener('click', (e) => harakatlar.push({ t: 'bosish', yol: yolTozala(location.pathname), belgi: belgi(e.target as Element), ago: 0, at: Date.now() }), true);
  document.addEventListener('submit', (e) => harakatlar.push({ t: 'forma', yol: yolTozala(location.pathname), belgi: belgi(e.target as Element), ago: 0, at: Date.now() }), true);

  const asl = console.error.bind(console);
  console.error = (...a: unknown[]) => {
    try { xatolar.push({ ...konsolXatoTozala(a.map((x) => (x instanceof Error ? x.message : typeof x === 'string' ? x : '')).join(' '), 0), at: Date.now() }); } catch { /* kuzatuv xatosi ilovani buzmasin */ }
    asl(...a);
  };
  window.addEventListener('error', (e) => { if (e.message) xatolar.push({ ...konsolXatoTozala(e.message, 0), at: Date.now() }); });

  const fetchAsl = window.fetch.bind(window);
  window.fetch = (async (input: RequestInfo | URL, init?: RequestInit) => {
    const url = typeof input === 'string' ? input : input instanceof URL ? input.href : input.url;
    const m = init?.method ?? (typeof input === 'object' && 'method' in input ? input.method : 'GET');
    try {
      const r = await fetchAsl(input, init);
      if (r.status >= 400 && yolTozala(url).startsWith('/api/')) apiXatolar.push({ ...apiXatoTozala(m, url, r.status, 0), at: Date.now() });
      return r;
    } catch (e) {
      if (!(e instanceof DOMException && e.name === 'AbortError')) apiXatolar.push({ ...apiXatoTozala(m, url, 0, 0), at: Date.now() });
      throw e;
    }
  }) as typeof fetch;
}

export function qurilmaOl(): Record<string, string | number> {
  const ua = typeof navigator === 'undefined' ? '' : navigator.userAgent;
  const brauzer = /Edg\//.test(ua) ? 'Edge' : /OPR\//.test(ua) ? 'Opera' : /Chrome\//.test(ua) ? 'Chrome' : /Firefox\//.test(ua) ? 'Firefox' : /Safari\//.test(ua) ? 'Safari' : 'boshqa';
  const os = /Windows/.test(ua) ? 'Windows' : /Android/.test(ua) ? 'Android' : /iPhone|iPad/.test(ua) ? 'iOS' : /Mac OS/.test(ua) ? 'macOS' : /Linux/.test(ua) ? 'Linux' : 'boshqa';
  return { brauzer, os, ekran: typeof window === 'undefined' ? '' : `${window.innerWidth}x${window.innerHeight}`, til: typeof navigator === 'undefined' ? '' : (navigator.language || '').slice(0, 10) };
}

export type KamchilikIzi = { sahifa: string; versiya: string; qurilma: Record<string, string | number>; harakatlar: Harakat[]; xatolar: KonsolXato[]; api_xatolar: ApiXato[] };

/** Yuborishdan oldin ko'rsatiladigan va yuboriladigan iz (tozalangan). */
export function kamchilikIzi(): KamchilikIzi {
  const v = joriyKirishSkripti() ?? 'nomalum';
  const f = <T extends { at: number }>(a: T[]) => a.map(({ at, ...h }) => ({ ...h, ago: ago(at) }));
  return {
    sahifa: yolTozala(typeof location === 'undefined' ? '/' : location.pathname), versiya: v.split('/').pop()!.slice(0, 80), qurilma: qurilmaOl(),
    harakatlar: f(harakatlar.ol()) as Harakat[], xatolar: f(xatolar.ol()) as KonsolXato[], api_xatolar: f(apiXatolar.ol()) as ApiXato[],
  };
}
