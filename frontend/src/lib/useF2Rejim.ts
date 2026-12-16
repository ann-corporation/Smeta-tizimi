/**
 * Faol kompaniyaning F-2 tasdiq rejimi (`f2_tasdiq_rejimi`) — yorliqlar (`f2Yorliq`) uchun.
 * Manba F-2 tarixi bilan bir xil (kompaniya sozlamasi). QueryClient talab qilmaydi (modul keshi, 60 s);
 * o'qilmaguncha/xatoda — 'shaxsiy' (f2TasdiqRejimi sukuti: «tasdiqlangan» deb ortiqcha va'da bermaydi).
 */
import { useEffect, useState } from 'react';
import { kompaniyaSozlamaOl } from '../api/kompaniya-sozlama-yuklovchi';
import { useKompaniya } from '../umumiy/kontekst/KompaniyaKontekst';
import { f2TasdiqRejimi, type F2TasdiqRejimi } from './f2-lifecycle-workflow';

const TTL_MS = 60_000;
const kesh = new Map<number, { t: number; v: Promise<F2TasdiqRejimi> }>();

function rejimOl(kompaniyaId: number): Promise<F2TasdiqRejimi> {
  const b = kesh.get(kompaniyaId);
  if (b && Date.now() - b.t < TTL_MS) return b.v;
  const v = kompaniyaSozlamaOl(kompaniyaId).then((s) => f2TasdiqRejimi(s.f2_tasdiq_rejimi)).catch(() => f2TasdiqRejimi(null));
  kesh.set(kompaniyaId, { t: Date.now(), v });
  return v;
}

export function useF2Rejim(kompaniyaId?: number | null): F2TasdiqRejimi {
  const { joriyId } = useKompaniya();
  const id = kompaniyaId ?? joriyId;
  const [r, setR] = useState<F2TasdiqRejimi>('shaxsiy');
  useEffect(() => {
    if (id == null) { setR('shaxsiy'); return; }
    let faol = true;
    void rejimOl(id).then((v) => { if (faol) setR(v); });
    return () => { faol = false; };
  }, [id]);
  return r;
}
