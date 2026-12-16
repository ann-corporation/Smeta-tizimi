/**
 * /admin yo'llarini /q ga ko'rsatuvchi yo'naltirgich qatlami: /q ning haqiqiy routeri ICHIDA ishlaydi (react-router ikkinchi <Router> ga
 * yo'l qo'ymaydi, shuning uchun MemoryRouter emas). Mavjud `/admin/...` sahifalari o'zlariga o'rnatilgan `/admin/...` yo'llar bilan
 * (useNavigate, <Link>, useParams, useLocation, useSearchParams) o'zgarishsiz ishlashi uchun Navigation/Location/Route kontekstlari almashtiriladi:
 *  - joylashuv: haqiqiy `/q/a/<yo'l>?...` -> sahifa ko'radigan `/admin/<yo'l>?...` (yoki qat'iy `manzil`, masalan Bosh ichidagi panel);
 *  - navigator: sahifa `/admin/x` ga o'tsa HAQIQIY tarixga `/q/a/x` yoziladi — URL, F5, ulashish va brauzer «orqaga» ishlaydi.
 */
import { useContext, useMemo, type ReactNode } from 'react';
import { UNSAFE_LocationContext, UNSAFE_NavigationContext, UNSAFE_RouteContext, createPath, parsePath, type To } from 'react-router-dom';

const ADMIN = '/admin/';
/** `/q/a/x` -> `/admin/x`. */
export const adminYoliga = (p: string): string => (p.startsWith('/q/a/') ? ADMIN + p.slice('/q/a/'.length) : p === '/q/a' ? '/admin' : p);
/** `/admin/x` -> `/q/a/x` (boshqa yo'llar o'zgarmaydi). */
export const qobiqYoliga2 = (p: string): string => (p.startsWith(ADMIN) ? '/q/a/' + p.slice(ADMIN.length) : p);

function qobiqTo(to: To): To {
  if (typeof to === 'string') { const p = parsePath(to); return createPath({ ...p, pathname: p.pathname ? qobiqYoliga2(p.pathname) : p.pathname }); }
  return to.pathname ? { ...to, pathname: qobiqYoliga2(to.pathname) } : to;
}

/** `manzil` berilsa — joylashuv shu `/admin/...` manziliga qat'iy (haqiqiy URL dan mustaqil); sahifadan chiqish baribir /q/a/... ga yoziladi. */
export function SanalYonaltirgich({ manzil, children }: { manzil?: string; children: ReactNode }) {
  const tashqi = useContext(UNSAFE_NavigationContext);
  const tLoc = useContext(UNSAFE_LocationContext);
  const asl = tLoc.location;
  const navCtx = useMemo(() => {
    const n = tashqi.navigator;
    type Ruxsat = Parameters<typeof n.push>[2];
    function createHref(to: To) { return n.createHref(qobiqTo(to)); }
    function go(d: number) { n.go(d); }
    function push(to: To, state?: unknown, opts?: Ruxsat) { n.push(qobiqTo(to), state, opts); }
    function replace(to: To, state?: unknown, opts?: Ruxsat) { n.replace(qobiqTo(to), state, opts); }
    const navigator = n.encodeLocation
      ? { createHref, go, push, replace, encodeLocation: (to: To) => n.encodeLocation!(qobiqTo(to)) }
      : { createHref, go, push, replace };
    return { ...tashqi, static: false, navigator };
  }, [tashqi]);
  const locCtx = useMemo(() => {
    if (manzil) { const p = parsePath(manzil); return { location: { pathname: p.pathname ?? '/', search: p.search ?? '', hash: p.hash ?? '', state: null, key: 'qat-' + manzil }, navigationType: tLoc.navigationType }; }
    return { location: { ...asl, pathname: adminYoliga(asl.pathname) }, navigationType: tLoc.navigationType };
  }, [manzil, asl, tLoc.navigationType]);
  const routeCtx = useMemo(() => ({ outlet: null, matches: [], isDataRoute: false }), []);
  return (
    <UNSAFE_NavigationContext.Provider value={navCtx}>
      <UNSAFE_LocationContext.Provider value={locCtx}>
        <UNSAFE_RouteContext.Provider value={routeCtx}>{children}</UNSAFE_RouteContext.Provider>
      </UNSAFE_LocationContext.Provider>
    </UNSAFE_NavigationContext.Provider>
  );
}
