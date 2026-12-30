/** Varaq belgisi bo'yicha ta'sir ishlarini o'qish: avval faol smeta bo'limlari, so'ng aniq mos kelganlari ichidagi ishlar. */
import { useCallback, useEffect, useMemo, useState } from 'react';
import { tasirBelgiOl, type BelgiJavobi, type ToplamKorinishi } from '../../api/t2-loyihachi';
import { mosBolimlar, varaqAniqBelgi } from '../../lib/loyihachi/varaq-mos';

export type BelgiHolati =
  | { tur: 'yuklanmoqda' } | { tur: 'server_yoq' } | { tur: 'xato'; matn: string }
  /** Varaq raqami bitta aniq belgi emas (oraliq, matn). */
  | { tur: 'belgisiz' }
  | { tur: 'yopiq'; belgi: string }
  | { tur: 'bor'; belgi: string; d: BelgiJavobi; bolimlar: BelgiJavobi['bolimlar'] };

export function useBelgiIshlari(kompaniyaId: number, toplam: Pick<ToplamKorinishi, 'marka' | 'varaq'>, revizyaId: number, yoqilgan: boolean): { h: BelgiHolati; ol: () => void } {
  const belgi = useMemo(() => varaqAniqBelgi(toplam.marka, toplam.varaq), [toplam.marka, toplam.varaq]);
  const [h, setH] = useState<BelgiHolati>({ tur: 'yuklanmoqda' });
  const [tick, setTick] = useState(0);
  useEffect(() => {
    if (!yoqilgan) return;
    if (!belgi) { setH({ tur: 'belgisiz' }); return; }
    let bekor = false;
    setH({ tur: 'yuklanmoqda' });
    void (async () => {
      const a = await tasirBelgiOl(kompaniyaId, revizyaId, belgi);
      if (bekor) return;
      if (!a.ok) { setH(a.code === 'FUNKSIYA_YOQ' ? { tur: 'server_yoq' } : { tur: 'xato', matn: a.error }); return; }
      if (a.natija.yopiq) { setH({ tur: 'yopiq', belgi }); return; }
      const b = await tasirBelgiOl(kompaniyaId, revizyaId, belgi, mosBolimlar(a.natija.bolimlar, belgi).slice(0, 100).map((x) => x.id));
      if (bekor) return;
      if (!b.ok) { setH({ tur: 'xato', matn: b.error }); return; }
      setH(b.natija.yopiq || b.natija.jami == null ? { tur: 'yopiq', belgi } : { tur: 'bor', belgi, d: b.natija, bolimlar: a.natija.bolimlar });
    })();
    return () => { bekor = true; };
  }, [kompaniyaId, revizyaId, belgi, yoqilgan, tick]);
  return { h, ol: useCallback(() => setTick((x) => x + 1), []) };
}

/** Topilgan ishlar soni; noma'lum bo'lsa null (0 emas). */
export const belgiSoni = (h: BelgiHolati): number | null => (h.tur === 'bor' ? h.d.jami : null);
export const bajarilganSoni = (q: ReadonlyArray<{ fakt_hajm: number | null }>) => q.filter((x) => x.fakt_hajm != null && Number(x.fakt_hajm) !== 0).length;
