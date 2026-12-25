/**
 * АОСР qamrovi zanjir chizig'i uchun — sahifa o'zi bermaganda (F-2 tarixi, Nakopitelniy, obyekt holati). Qoida F-2 oynasi,
 * AOSR sahifasi va «Topshirish to'plami» bilan BIR XIL (`ishQamrovi`: material/uskuna ish emas) — aks holda bir sahifada
 * «Noma'lum», boshqasida «N ta AOSR siz» chiqardi. Bir obyekt uchun 60 s keshlanadi; o'qilmasa — null (noma'lum, 0 emas).
 */
import { useEffect, useState } from 'react';
import { sbAosrCoverageOl, sbQatorMetaOl } from '../../api/t2-aosr';
import { ishQamrovi } from '../aosr-resurs';

export type ZanjirAosr = { yashirin: number; aktsiz: number };
const TTL_MS = 60_000;
const kesh = new Map<number, { t: number; v: Promise<ZanjirAosr | null> }>();

async function oqi(obyektId: number): Promise<ZanjirAosr | null> {
  try {
    const [c, meta] = await Promise.all([sbAosrCoverageOl(obyektId), sbQatorMetaOl(obyektId).catch(() => [])]);
    if (!c.ok || !Array.isArray(c.qatorlar) || !c.qatorlar.length) return null;
    const yashirin = ishQamrovi(c.qatorlar, meta).filter((x) => x.yashirin);
    return { yashirin: yashirin.length, aktsiz: yashirin.filter((x) => !x.akt_bor).length };
  } catch { return null; }
}

export function useZanjirAosr(obyektId: number | null): ZanjirAosr | null {
  const [r, setR] = useState<{ id: number; v: ZanjirAosr | null } | null>(null);
  useEffect(() => {
    if (obyektId == null) return;
    let faol = true;
    let k = kesh.get(obyektId);
    if (!k || Date.now() - k.t >= TTL_MS) {
      const yozuv = { t: Date.now(), v: oqi(obyektId) };
      k = yozuv;
      kesh.set(obyektId, yozuv);
      // O'qilmagan natija keshda qolmaydi — keyingi ochilishda qayta so'raladi.
      void yozuv.v.then((v) => { if (v == null && kesh.get(obyektId) === yozuv) kesh.delete(obyektId); });
    }
    void k.v.then((v) => { if (faol) setR({ id: obyektId, v }); });
    return () => { faol = false; };
  }, [obyektId]);
  return r && r.id === obyektId ? r.v : null;
}
