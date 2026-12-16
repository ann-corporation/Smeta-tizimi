/**
 * Sanal (xotiradagi) yo'naltirgich: /q ning haqiqiy routeri ICHIDA ishlaydi (react-router ikkinchi <Router> ga yo'l qo'ymaydi, shuning uchun
 * MemoryRouter emas). Mavjud `/admin/...` sahifalari o'zlariga o'rnatilgan `/admin/...` yo'llar bilan (useNavigate, <Link>, useParams, useLocation)
 * o'zgarishsiz ishlashi uchun faqat Navigation/Location/Route kontekstlari alohida tarix bilan almashtiriladi. Sahifa orasidagi o'tishlar
 * (Holat -> Fakt) oyna ichida qoladi va /q manzilini o'zgartirmaydi.
 */
import { useContext, useMemo, useReducer, useRef, type ReactNode } from 'react';
import { UNSAFE_LocationContext, UNSAFE_NavigationContext, UNSAFE_RouteContext, createPath, parsePath, type Location, type NavigationType, type To } from 'react-router-dom';

type Yozuv = Location;
type Holat = { royxat: Yozuv[]; indeks: number; tur: NavigationType };
type Amal = { t: 'push'; yozuv: Yozuv } | { t: 'replace'; yozuv: Yozuv } | { t: 'go'; n: number };

function reducer(h: Holat, a: Amal): Holat {
  if (a.t === 'push') { const royxat = [...h.royxat.slice(0, h.indeks + 1), a.yozuv]; return { royxat, indeks: royxat.length - 1, tur: 'PUSH' as NavigationType }; }
  if (a.t === 'replace') { const royxat = h.royxat.slice(); royxat[h.indeks] = a.yozuv; return { ...h, royxat, tur: 'REPLACE' as NavigationType }; }
  const indeks = Math.min(h.royxat.length - 1, Math.max(0, h.indeks + a.n));
  return indeks === h.indeks ? h : { ...h, indeks, tur: 'POP' as NavigationType };
}

const yolga = (to: To): string => (typeof to === 'string' ? to : createPath(to));

/** `boshlangich` — `/admin/...?...` manzili. */
export function SanalYonaltirgich({ boshlangich, children }: { boshlangich: string; children: ReactNode }) {
  const tashqi = useContext(UNSAFE_NavigationContext);
  const son = useRef(0);
  const yarat = (to: To, state?: unknown): Yozuv => {
    const p = typeof to === 'string' ? parsePath(to) : to;
    return { pathname: p.pathname ?? '/', search: p.search ?? '', hash: p.hash ?? '', state: state ?? null, key: `s${son.current++}` };
  };
  const [h, yubor] = useReducer(reducer, undefined, (): Holat => ({ royxat: [yarat(boshlangich)], indeks: 0, tur: 'POP' as NavigationType }));
  const navigator = useMemo(() => ({
    createHref: (to: To) => yolga(to),
    encodeLocation: (to: To) => { const p = typeof to === 'string' ? parsePath(to) : to; return { pathname: p.pathname ?? '', search: p.search ?? '', hash: p.hash ?? '' }; },
    go: (n: number) => yubor({ t: 'go', n }),
    push: (to: To, state?: unknown) => yubor({ t: 'push', yozuv: yarat(to, state) }),
    replace: (to: To, state?: unknown) => yubor({ t: 'replace', yozuv: yarat(to, state) }),
  // eslint-disable-next-line react-hooks/exhaustive-deps -- yarat faqat ref sanaydi
  }), []);
  const joy = h.royxat[h.indeks];
  const navCtx = useMemo(() => ({ ...tashqi, basename: '/', navigator, static: false }), [tashqi, navigator]);
  const locCtx = useMemo(() => ({ location: joy, navigationType: h.tur }), [joy, h.tur]);
  const routeCtx = useMemo(() => ({ outlet: null, matches: [], isDataRoute: false }), []);
  return (
    <UNSAFE_NavigationContext.Provider value={navCtx}>
      <UNSAFE_LocationContext.Provider value={locCtx}>
        <UNSAFE_RouteContext.Provider value={routeCtx}>{children}</UNSAFE_RouteContext.Provider>
      </UNSAFE_LocationContext.Provider>
    </UNSAFE_NavigationContext.Provider>
  );
}
