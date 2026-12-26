/**
 * «Sevimlilar»: odam yulduzcha bilan belgilagan sahifalar (har odam va ish joyi alohida).
 * Brauzer xotirasida: `/api/foydalanuvchi-sozlama` kalitlari yopiq ro'yxat (server va baza tekshiradi), yangi kalit migratsiya talab qiladi.
 */
import { useCallback, useMemo, useSyncExternalStore } from 'react';

export type Sevimli = { kalit: string; nom: string; yol: string };
export const SEVIMLI_MAX = 12;
const HODISA = 'qurai-sevimli';
const xotiraKaliti = (uid: number | null, kid: number | null) => `qurai-sevimli:${uid ?? 'anon'}:${kid ?? 'g'}`;

const xom = (k: string): string => { try { return localStorage.getItem(k) ?? '[]'; } catch { return '[]'; } };
function oqi(s: string): Sevimli[] {
  try {
    const v: unknown = JSON.parse(s);
    return Array.isArray(v) ? v.filter((x): x is Sevimli => !!x && typeof (x as Sevimli).kalit === 'string' && typeof (x as Sevimli).nom === 'string' && typeof (x as Sevimli).yol === 'string' && (x as Sevimli).yol.startsWith('/q/')) : [];
  } catch { return []; }
}
const obuna = (f: () => void) => {
  window.addEventListener(HODISA, f); window.addEventListener('storage', f);
  return () => { window.removeEventListener(HODISA, f); window.removeEventListener('storage', f); };
};

export function useSevimlilar(uid: number | null, kid: number | null) {
  const k = xotiraKaliti(uid, kid);
  const s = useSyncExternalStore(obuna, () => xom(k), () => '[]');
  const royxat = useMemo(() => oqi(s), [s]);
  const almashtir = useCallback((x: Sevimli) => {
    const hozir = oqi(xom(k));
    const yangi = hozir.some((y) => y.kalit === x.kalit) ? hozir.filter((y) => y.kalit !== x.kalit) : [x, ...hozir].slice(0, SEVIMLI_MAX);
    try { localStorage.setItem(k, JSON.stringify(yangi)); } catch { /* xotira yopiq */ }
    window.dispatchEvent(new Event(HODISA));
  }, [k]);
  return { royxat, almashtir };
}
