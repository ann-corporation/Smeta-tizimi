/** Sahifa ichidan boshqa sahifaga o'tish — havolalar (<Link>, useNavigate) bilan BIR xil navigator: yangi qobiqda (/q/a/...)
 *  `SanalYonaltirgich` uni /q/a/... ga yozadi, /admin da o'zgarishsiz. Routersiz joyda (test, toast) — `ichkiOt`. */
import { useCallback, useContext } from 'react';
import { UNSAFE_NavigationContext } from 'react-router-dom';
import { ichkiOt } from './ichki-otish';

export function useIchidaOt(): (yol: string) => void {
  const nav = useContext(UNSAFE_NavigationContext) as { navigator?: { push: (to: string) => void } } | null;
  const navigator = nav?.navigator;
  return useCallback((yol: string) => { if (navigator) navigator.push(yol); else ichkiOt(yol); }, [navigator]);
}
