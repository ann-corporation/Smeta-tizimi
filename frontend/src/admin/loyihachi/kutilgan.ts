/** Buyurtmachi tasdig'ini kutayotgan revizyalar (pudratchi): o'qish hooki. Server yangilanmagan bo'lsa ro'yxat bo'sh va xatosiz. */
import { useCallback, useEffect, useState } from 'react';
import { kutilganRevizyalarOl, type KutilganRevizya } from '../../api/t2-loyihachi';

export type KutilganHolat = { royxat: KutilganRevizya[]; /** Serverdagi jami (ro'yxat 200 ta bilan cheklangan). */ jami: number; xato: string; qayta: () => void };

export function useKutilganRevizyalar(kompaniyaId: number | null, obyektId: number | null, yoqilgan = true): KutilganHolat {
  const [royxat, setRoyxat] = useState<KutilganRevizya[]>([]);
  const [jami, setJami] = useState(0);
  const [xato, setXato] = useState('');
  const [tick, setTick] = useState(0);
  useEffect(() => {
    let bekor = false;
    setRoyxat([]); setJami(0); setXato('');
    if (kompaniyaId == null || !yoqilgan) return;
    void kutilganRevizyalarOl(kompaniyaId, obyektId).then((r) => {
      if (bekor) return;
      if (r.ok) { setRoyxat(r.natija.kutilmoqda); setJami(r.natija.jami ?? r.natija.kutilmoqda.length); }
      else if (r.code !== 'FUNKSIYA_YOQ') setXato(r.error);
    });
    return () => { bekor = true; };
  }, [kompaniyaId, obyektId, yoqilgan, tick]);
  return { royxat, jami, xato, qayta: useCallback(() => setTick((x) => x + 1), []) };
}

export const kutilganNomi = (k: Pick<KutilganRevizya, 'marka' | 'varaq' | 'revizya'>) => `${k.marka}-${k.varaq} rev. ${k.revizya}`;
