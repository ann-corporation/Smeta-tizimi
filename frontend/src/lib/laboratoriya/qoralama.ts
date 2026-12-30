/**
 * Protokol qoralamasi telefonda: internet uzilsa yoki sahifa yopilsa yozilgani va olingan surat yo'qolmaydi. Usta keshi (IndexedDB) ishlatiladi.
 * Pul (hisob summasi, faktura) qoralamaga YOZILMAYDI. Kalitda odam ham bor — umumiy telefonda boshqasiga ochilmaydi.
 */
import { useCallback, useEffect, useRef, useState } from 'react';
import { keshOqi, keshYoz } from '../usta/navbat';
import { yangiOperationId } from '../../api/supabase';
import { tarmoqXatosi } from './navbat';

type Saqlangan<T> = { q: T; operationId: string; vaqt: number };
const KUTISH_MS = 500;

/**
 * `q` - formaning hozirgi holati, `asl` - ochilgandagi holati. Faqat odam qo'l tekkizgach (`tegildi`) saqlanadi: talab jadvalidan o'zi to'lgan maydon qoralama emas. `tayyor` - forma ma'lumoti kelgach tiklanadi.
 * operationId qoralama bilan yashaydi: javobi yo'qolgan yuborish takrorlansa server ikkinchi protokol ochmaydi.
 */
export function useQoralama<T extends object>(kalit: string | null, tayyor: boolean, q: T, tikla: (q: T) => void) {
  const [tiklandi, setTiklandi] = useState(false);
  const [oqildi, setOqildi] = useState(false);
  const op = useRef(yangiOperationId());
  const asl = useRef<string | null>(null);
  const qol = useRef(false);
  const tiklaRef = useRef(tikla);
  useEffect(() => { tiklaRef.current = tikla; });
  const imzo = JSON.stringify(q, (_k, v) => (v instanceof Blob ? [v.size, v.type, (v as File).name] : v));
  const imzoRef = useRef(imzo); imzoRef.current = imzo;
  useEffect(() => { setTiklandi(false); setOqildi(false); asl.current = null; qol.current = false; op.current = yangiOperationId(); }, [kalit]);
  useEffect(() => {
    if (!kalit || !tayyor || oqildi) return;
    let tirik = true;
    void keshOqi<Saqlangan<T>>(kalit).then((s) => {
      if (!tirik) return;
      asl.current = imzoRef.current;
      if (s?.q && typeof s.operationId === 'string') { op.current = s.operationId; tiklaRef.current(s.q); setTiklandi(true); qol.current = true; }
      setOqildi(true);
    });
    return () => { tirik = false; };
  }, [kalit, tayyor, oqildi]);
  const qRef = useRef(q); qRef.current = q;
  useEffect(() => {
    if (!kalit || !oqildi || !qol.current || imzo === asl.current) return;
    const i = setTimeout(() => { if (imzoRef.current !== asl.current) void keshYoz(kalit, { q: qRef.current, operationId: op.current, vaqt: Date.now() } satisfies Saqlangan<T>); }, KUTISH_MS);
    return () => clearTimeout(i);
  }, [kalit, oqildi, imzo]);
  /** Yuborildi yoki odam tashladi. */
  const tozala = useCallback(async () => { asl.current = imzoRef.current; qol.current = false; op.current = yangiOperationId(); setTiklandi(false); if (kalit) await keshYoz(kalit, null); }, [kalit]);
  /** Yuborishdan oldin darhol saqlash (500 ms kutilmaydi). */
  const hoziroq = useCallback(async () => { if (kalit) await keshYoz(kalit, { q: qRef.current, operationId: op.current, vaqt: Date.now() } satisfies Saqlangan<T>); }, [kalit]);
  /** Forma boshidan ochildi: endi shu holat «asl» (bo'sh forma qoralama deb saqlanmaydi). */
  const qaytaOch = useCallback(() => setOqildi(false), []);
  const tegildi = useCallback(() => { qol.current = true; }, []);
  return { tiklandi, tegildi, tozala, qaytaOch, hoziroq, operationId: () => op.current };
}

type Javob<T> = { ok: true; natija: T } | { ok: false; error: string; code?: string };
/** Internet yo'q bo'lsa oxirgi ko'rinish ochiladi (`eski`). Server aniq rad etsa (ruxsat, aloqa yopildi) kesh KO'RSATILMAYDI va o'chiriladi. */
export async function keshli<T>(kalit: string, sorov: () => Promise<Javob<T>>, tozala: (x: T) => T = (x) => x): Promise<(Javob<T> & { eski?: boolean })> {
  const r = await sorov();
  if (r.ok) { void keshYoz(kalit, tozala(r.natija)); return r; }
  if (!tarmoqXatosi(r)) { void keshYoz(kalit, null); return r; }
  const k = await keshOqi<T>(kalit);
  return k == null ? r : { ok: true, natija: k, eski: true };
}
