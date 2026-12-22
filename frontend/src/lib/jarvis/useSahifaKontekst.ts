/**
 * Sahifa konteksti React ulagichlari (lib/jarvis/sahifa-kontekst.ts shartnomasi).
 *  - useSahifaKontekst: sahifa o'zi ko'rsatayotgan narsani (tanlangan qatorlar, ochiq hujjat, qo'shimcha ko'rsatkich) yordamchiga beradi.
 *  - useJoriySahifaKonteksti: yordamchi (va xotira agenti) joriy kontekstni o'qiydi — o'zgarsa qayta render.
 *  - useQobiqKontekstYubor / useQobiqKontekstQabul: Qobiq oynasi (iframe) ichidagi sahifa kontekstini ota Qobiq yordamchisiga uzatadi.
 */
import { useEffect, useMemo, useRef, useSyncExternalStore } from 'react';
import {
  SAHIFA_KONTEKST_XABARI, sahifaKontekstObuna, sahifaKontekstOl, sahifaKontekstUla, sahifaKontekstVersiya, sahifaKontekstYangilandi,
  tashqiKontekstQoy, xabardanKontekst, type SahifaKontekst, type SahifaQoshimcha, type UmumiyKirish,
} from './sahifa-kontekst';

/** Sahifa komponenti chaqiradi: `qoshimcha` har renderda yangilanadi; null — hech narsa qo'shilmaydi. Sahifa yopilsa o'zi uziladi. */
export function useSahifaKontekst(qoshimcha: SahifaQoshimcha | null): void {
  const ref = useRef(qoshimcha); ref.current = qoshimcha;
  const imzo = JSON.stringify(qoshimcha ?? null);
  useEffect(() => sahifaKontekstUla(() => ref.current), []);
  useEffect(() => { sahifaKontekstYangilandi(); }, [imzo]);
}

/** Joriy sahifa konteksti (kompaniya + yo'l + obyekt bo'yicha). Kompaniya yo'q yoki sahifa reestrda yo'q bo'lsa null. */
export function useJoriySahifaKonteksti(kirish: UmumiyKirish): SahifaKontekst | null {
  const v = useSyncExternalStore(sahifaKontekstObuna, sahifaKontekstVersiya, () => 0);
  const { kompaniyaId, pathname, search, obyektId } = kirish;
  // eslint-disable-next-line react-hooks/exhaustive-deps
  return useMemo(() => sahifaKontekstOl({ kompaniyaId, pathname, search, obyektId }), [kompaniyaId, pathname, search, obyektId, v]);
}

/** Oyna ichida: kontekst o'zgarsa otaga (faqat o'z origin) yuboradi. `faol` — Qobiq oynasimi. */
export function useQobiqKontekstYubor(ktx: SahifaKontekst | null, yol: string, faol: boolean): void {
  const imzo = JSON.stringify(ktx);
  useEffect(() => {
    if (!faol) return;
    try { window.parent.postMessage({ tur: SAHIFA_KONTEKST_XABARI, yol, ktx }, window.location.origin); } catch { /* ota yo'q */ }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [imzo, yol, faol]);
}

/** Qobiq (ota) ichida: oynadan kelgan kontekstni tekshirib saqlaydi; kompaniya almashsa yoki uzilsa tozalanadi. */
export function useQobiqKontekstQabul(kompaniyaId: number | null): void {
  useEffect(() => {
    const f = (e: MessageEvent) => {
      const frame = Array.from(document.querySelectorAll('iframe')).some((el) => el.contentWindow === e.source);
      if (!frame) return;
      const ktx = xabardanKontekst(e.data, e.origin, window.location.origin, kompaniyaId);
      if (ktx || (e.data as { tur?: unknown } | null)?.tur === SAHIFA_KONTEKST_XABARI) tashqiKontekstQoy(ktx);
    };
    window.addEventListener('message', f);
    return () => { window.removeEventListener('message', f); tashqiKontekstQoy(null); };
  }, [kompaniyaId]);
}
