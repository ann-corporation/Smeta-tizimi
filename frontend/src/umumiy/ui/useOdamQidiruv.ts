/**
 * Ctrl+K: odam qidiruvi (mavjud suhbat `qidir` API, butun tizim bo'yicha). Server so'rovi: kamida 3 harf, 300 ms kutish (debounce),
 * eskirgan javob tashlanadi (tezroq yangi so'rov chiqqan bo'lsa). Xato — faqat shu manba «xato» holatida; boshqa manbalarga tegmaydi.
 */
import { useEffect, useRef, useState } from 'react';
import { qidiruvKaliti } from '../../i18n/lotin-kirill';
import { suhbatApi, type Odam } from '../../suhbat/api';

export const ODAM_MIN_HARF = 3;
export const ODAM_KUTISH_MS = 300;

export type OdamHolat = { royxat: Odam[]; yuklanmoqda: boolean; xato: boolean };
const BOSH: OdamHolat = { royxat: [], yuklanmoqda: false, xato: false };

export type OdamQidirFn = (soz: string) => Promise<{ ok: true; royxat: Odam[] } | { ok: false }>;

/** So'rov server uchun yetarlimi: @ belgisiz kamida 3 harf. */
export function odamSorovYetarli(sorov: string): boolean {
  return qidiruvKaliti(sorov).replace(/@/g, '').length >= ODAM_MIN_HARF;
}

export function useOdamQidiruv(sorov: string, yoqilgan: boolean, qidir: OdamQidirFn = suhbatApi.qidir): OdamHolat {
  const [h, setH] = useState<OdamHolat>(BOSH);
  const navbat = useRef(0);
  useEffect(() => {
    const raqam = ++navbat.current;
    if (!yoqilgan || !odamSorovYetarli(sorov)) { setH(BOSH); return; }
    setH((x) => ({ ...x, yuklanmoqda: true, xato: false }));
    const taymer = setTimeout(() => {
      void qidir(sorov.trim()).then(
        (r) => { if (navbat.current === raqam) setH(r.ok ? { royxat: r.royxat, yuklanmoqda: false, xato: false } : { royxat: [], yuklanmoqda: false, xato: true }); },
        () => { if (navbat.current === raqam) setH({ royxat: [], yuklanmoqda: false, xato: true }); },
      );
    }, ODAM_KUTISH_MS);
    return () => { clearTimeout(taymer); navbat.current++; };
  }, [sorov, yoqilgan, qidir]);
  return h;
}
