/** Telefondagi namuna navbati: saqlash, aloqa tiklanganda yuborish, rad etilganlar. Taymer faqat yuborilmagan yozuv bo'lsa. */
import { useCallback, useEffect, useRef, useState } from 'react';
import type { NamunaKiritma } from '../../api/t2-lab-namuna';
import { labYubor, namunaSaqla, ombor as omborOch, ozimniki, type NamunaHolati } from '../../lib/laboratoriya/navbat';
import type { NavbatOmbor, NavbatYozuv } from '../../lib/usta/navbat';

const QAYTA_MS = 30_000;
export type NamunaSaqla = (n: NamunaKiritma) => Promise<NamunaHolati>;

export function useLabNavbat(kid: number, uid: number | null, ketdi: () => void) {
  const [navbat, setNavbat] = useState<NavbatYozuv[]>([]);
  const ombor = useRef<NavbatOmbor | null>(null);
  ombor.current ??= omborOch();
  const egasi = uid ?? 0;
  const ketdiRef = useRef(ketdi);
  useEffect(() => { ketdiRef.current = ketdi; });
  const oqi = useCallback(async () => { setNavbat((await ombor.current!.hammasi()).filter((y) => ozimniki(y, egasi) && y.kompaniyaId === kid)); }, [kid, egasi]);
  const yubor = useCallback(async () => { const h = await labYubor(ombor.current!, egasi); if (h.yuborildi > 0) ketdiRef.current(); await oqi(); }, [egasi, oqi]);
  useEffect(() => { void yubor(); window.addEventListener('online', yubor); return () => window.removeEventListener('online', yubor); }, [yubor]);
  const kutmoqda = navbat.filter((y) => !y.xato);
  useEffect(() => { if (!kutmoqda.length) return; const i = setInterval(() => void yubor(), QAYTA_MS); return () => clearInterval(i); }, [kutmoqda.length, yubor]);
  const saqla = useCallback<NamunaSaqla>(async (n) => { const r = await namunaSaqla(ombor.current!, kid, egasi, n); await oqi(); return r; }, [kid, egasi, oqi]);
  const ochir = useCallback(async (id: string) => { await ombor.current!.ochir(id); await oqi(); }, [oqi]);
  const qayta = useCallback(async (y: NavbatYozuv) => { await ombor.current!.yangila({ ...y, xato: null, urinish: 0, birinchiXato: undefined }); await yubor(); }, [yubor]);
  return { kutmoqda, rad: navbat.filter((y) => !!y.xato), saqla, ochir, qayta };
}
