/** Hajm va cho'kish bo'limlarining ma'lumoti: server, aloqasiz oxirgi ko'rinish va shu qurilmadagi qoralama. */
import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { keshOqi, keshYoz } from '../../lib/usta/navbat';
import { vaqtinchalikXato } from '../../api/t2-usta';
import type { GeoOlish, GeoYuk } from './geodezist-turlar';
import type { AsbobMalumot } from './sifat-korinish';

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

/** Asbob bir marta yoziladi: hajm yoki cho'kish yozuvida ishlatilgani shu qurilmada eslab qolinadi va keyingi shaklda tayyor turadi.
 *  Bir xil asbobning qiyoslash muddati ikki joyda har xil bo'lsa - keyingisi (yangi guvohnoma) olinadi. Muddatning o'zini shakl va server tekshiradi. */
export function useAsboblar(kid: number | null, uid: number | null, server: readonly AsbobMalumot[] | undefined) {
  const kalit = kid != null && uid != null ? `geo-asbob:${kid}:${uid}` : null; const [meniki, setMeniki] = useState<readonly AsbobMalumot[]>([]); const r = useRef(meniki);
  useEffect(() => { let b = false; r.current = []; setMeniki([]); if (kalit) void keshOqi<AsbobMalumot[]>(kalit).then((x) => { if (!b && Array.isArray(x) && !r.current.length) { r.current = x; setMeniki(x); } }); return () => { b = true; }; }, [kalit]);
  const eslab = useCallback((y: GeoYuk) => {
    const f = y.shakl === 'hajm' ? y.forma : y.forma.amal === 'olchov' ? y.forma.malumot : null; if (!f || !kalit) return;
    const a: AsbobMalumot = { nom: f.asbob_nom, raqam: f.asbob_raqam ?? '', tekshiruv: f.asbob_tekshiruv_sana, amal: f.asbob_amal_gacha };
    r.current = [a, ...r.current.filter((x) => !shuAsbob(x, a))].slice(0, 5); setMeniki(r.current); void keshYoz(kalit, r.current);
  }, [kalit]);
  const asboblar = useMemo(() => { const s = server ?? []; const yangi = (a: AsbobMalumot, l: readonly AsbobMalumot[]) => l.filter((x) => shuAsbob(x, a)).reduce((m, x) => (x.amal > m.amal ? x : m), a);
    return [...meniki.map((a) => yangi(a, s)), ...s.filter((a) => !meniki.some((x) => shuAsbob(x, a)))]; }, [meniki, server]);
  return { asboblar, eslab };
}
const shuAsbob = (a: AsbobMalumot, b: AsbobMalumot) => a.nom === b.nom && a.raqam === b.raqam;
