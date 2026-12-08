/**
 * «Sinov ma'lumotini ko'rsat» tugmasi (faqat superadmin) + tanlagichlar uchun ko'rinadigan ish joylari (sinovFiltr.ts).
 * Tanlov shu qurilmada eslab qolinadi. Oddiy foydalanuvchida hech qachon yoqilmaydi.
 */
import { useCallback, useEffect, useMemo, useState } from 'react';
import { useKompaniya } from './KompaniyaKontekst';
import { korinadiganlar } from './sinovFiltr';

const KALIT = 'fz-sinov-korsat';
const HODISA = 'fz-sinov-korsat:ozgardi';
const oqi = (): boolean => { try { return localStorage.getItem(KALIT) === '1'; } catch { return false; } };

export function useSinovKorsat(): [boolean, (v: boolean) => void] {
  const k = useKompaniya();
  const [yoqiq, setYoqiq] = useState<boolean>(oqi);
  useEffect(() => {
    const f = () => setYoqiq(oqi());
    window.addEventListener(HODISA, f);
    return () => window.removeEventListener(HODISA, f);
  }, []);
  const qoy = useCallback((v: boolean) => {
    try { localStorage.setItem(KALIT, v ? '1' : '0'); } catch { /* xotira yopiq */ }
    try { window.dispatchEvent(new CustomEvent(HODISA)); } catch { /* SSR/test */ }
  }, []);
  return [k.superadmin && yoqiq, qoy];
}

/** Joriy foydalanuvchi uchun tanlagichda ko'rinadigan ish joylari (+ nechtasi yashirilgani). */
export function useKorinadiganJoylar() {
  const k = useKompaniya();
  const [hammasi, qoy] = useSinovKorsat();
  const n = useMemo(() => korinadiganlar(k.kompaniyalar, { joriyId: k.joriyId, hammasi }), [k.kompaniyalar, k.joriyId, hammasi]);
  return { joylar: n.korinadi, yashirin: n.yashirin, superadmin: k.superadmin, hammasi, qoy };
}
