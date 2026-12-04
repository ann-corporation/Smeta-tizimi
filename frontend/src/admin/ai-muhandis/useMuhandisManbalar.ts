/**
 * AI muhandis manbalari — faqat o'qish, mavjud API'lar. Har biri alohida: biri yiqilsa, qolganlari ishlaydi.
 */
import { useCallback, useEffect, useState } from 'react';
import { aiIshchiOl, type IshchiQatori, type NatijaQatori } from '../../api/ai-ishchi';
import { systemControlGlobalOl } from '../../api/t2-control';
import type { DbHajm, FonIsh, Hodisa, Salomatlik } from './muhandis-qoida';

export type Manba<T> = { d: T | null; xato: string | null };
const BOSH = { d: null, xato: null };

async function jsonOl<T>(url: string): Promise<Manba<T>> {
  try {
    const r = await fetch(url, { credentials: 'same-origin' });
    const j = await r.json().catch(() => null) as ({ ok?: boolean; code?: string } & T) | null;
    return r.ok && j && j.ok !== false ? { d: j, xato: null } : { d: null, xato: String(j?.code ?? `HTTP ${r.status}`) };
  } catch (e) { return { d: null, xato: e instanceof Error ? e.message : String(e) }; }
}

export function useMuhandisManbalar() {
  const [salomatlik, setSalomatlik] = useState<Manba<Salomatlik>>(BOSH);
  const [db, setDb] = useState<Manba<DbHajm>>(BOSH);
  const [tizim, setTizim] = useState<Manba<{ hodisalar: Hodisa[]; ishlar: FonIsh[] }>>(BOSH);
  const [ishchilar, setIshchilar] = useState<Manba<IshchiQatori[]>>(BOSH);
  const [natijalar, setNatijalar] = useState<Manba<NatijaQatori[]>>(BOSH);
  const [vaqt, setVaqt] = useState<Date | null>(null);

  const yukla = useCallback(async () => {
    await Promise.all([
      jsonOl<Salomatlik>('/api/ai-salomatlik').then(setSalomatlik),
      jsonOl<DbHajm>('/api/db-hajm').then(setDb),
      systemControlGlobalOl()
        .then((r) => setTizim({ d: { hodisalar: (r.incidents ?? []) as Hodisa[], ishlar: (r.jobs ?? []) as FonIsh[] }, xato: null }))
        .catch((e: unknown) => setTizim({ d: null, xato: (e as { code?: string })?.code ?? String(e) })),
      aiIshchiOl('ishchilar', null).then((r) => setIshchilar(r.ok ? { d: r.data.royxat, xato: null } : { d: null, xato: r.error })),
      aiIshchiOl('inbox', null).then((r) => setNatijalar(r.ok ? { d: r.data.royxat.filter((n) => n.ishchi_kod === 'tizim_sogligi'), xato: null } : { d: null, xato: r.error })),
    ]);
    setVaqt(new Date());
  }, []);
  useEffect(() => { void yukla(); }, [yukla]);

  return { salomatlik, db, tizim, ishchilar, natijalar, vaqt, yukla };
}
