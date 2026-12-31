/** Hajm va cho'kish bo'limlarining ma'lumoti: server, aloqasiz oxirgi ko'rinish va shu qurilmadagi qoralama. */
import { useCallback, useEffect, useRef, useState } from 'react';
import { keshOqi, keshYoz } from '../../lib/usta/navbat';
import { vaqtinchalikXato } from '../../api/t2-usta';
import type { GeoOlish } from './geodezist-turlar';

/** O'qish: aloqa yo'q bo'lsa oxirgi saqlangan ko'rinish (vaqti bilan); ruxsat rad etilsa eski ma'lumot ko'rsatilmaydi. */
export function useGeoMalumot<T>(kalit: string, ol: GeoOlish<T>, parse: (x: unknown) => T | null, yangilik: number) {
  const [data, setData] = useState<T | null>(null); const [xato, setXato] = useState<string | null>(null); const [eski, setEski] = useState<number | null>(null); const [v, setV] = useState(0);
  const olR = useRef(ol); olR.current = ol; const pR = useRef(parse); pR.current = parse;
  useEffect(() => { setData(null); setEski(null); setXato(null); }, [kalit]);
  useEffect(() => {
    let b = false;
    void olR.current().then(async (r) => {
      if (b) return;
      if (r.ok) { setData(r.data); setXato(null); setEski(null); void keshYoz(kalit, { vaqt: Date.now(), xom: r.xom }); return; }
      const k = r.code === 'NETWORK' || vaqtinchalikXato(r.code ?? undefined) ? await keshOqi<{ vaqt: number; xom: unknown }>(kalit) : null; const d = k ? pR.current(k.xom) : null;
      if (b) return;
      setData(d); setEski(d ? k!.vaqt : null); setXato(r.xato);
    });
    return () => { b = true; };
  }, [kalit, v, yangilik]);
  return { data, xato, eski, yangila: useCallback(() => setV((x) => x + 1), []) };
}
/** Yozilayotgan shakl shu qurilmada saqlanadi: ilova yopilsa ham o'lchovlar yo'qolmaydi. */
export function useQoralama<H>(kalit: string) {
  const [q, setQ] = useState<H | null | undefined>(undefined); const taymer = useRef<ReturnType<typeof setTimeout> | null>(null);
  useEffect(() => { let b = false; setQ(undefined); void keshOqi<H>(kalit).then((x) => { if (!b) setQ(x); }); return () => { b = true; if (taymer.current) clearTimeout(taymer.current); }; }, [kalit]);
  const yoz = useCallback((h: H | null) => { if (taymer.current) clearTimeout(taymer.current); if (h === null) { setQ(null); void keshYoz(kalit, null); } else taymer.current = setTimeout(() => { void keshYoz(kalit, h); }, 400); }, [kalit]);
  return { qoralama: q, yoz, saqla: setQ };
}
