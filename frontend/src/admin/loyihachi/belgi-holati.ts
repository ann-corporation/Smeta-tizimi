/** Varaq belgisi bo'yicha ta'sir ishlarini o'qish. Belgi va mos bo'limlar serverda aniqlanadi; bu yerdagi belgi — faqat ko'rsatish va behuda so'rov yubormaslik uchun. */
import { useCallback, useEffect, useMemo, useState } from 'react';
import { tasirBelgiOl, type BelgiJavobi, type ToplamKorinishi } from '../../api/t2-loyihachi';
import { varaqAniqBelgi } from '../../lib/loyihachi/varaq-mos';

export type BelgiHolati =
  | { tur: 'yuklanmoqda' } | { tur: 'server_yoq' } | { tur: 'xato'; matn: string }
  /** Varaq raqami bitta aniq belgi emas (oraliq, matn). */
  | { tur: 'belgisiz' }
  | { tur: 'yopiq'; belgi: string }
  | { tur: 'bor'; belgi: string; d: BelgiJavobi };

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
      const a = await tasirBelgiOl(kompaniyaId, revizyaId);
      if (bekor) return;
      if (!a.ok) { setH(a.code === 'FUNKSIYA_YOQ' ? { tur: 'server_yoq' } : { tur: 'xato', matn: a.error }); return; }
      setH(a.natija.yopiq || a.natija.jami == null ? { tur: 'yopiq', belgi } : { tur: 'bor', belgi, d: a.natija });
    })();
    return () => { bekor = true; };
  }, [kompaniyaId, revizyaId, belgi, yoqilgan, tick]);
  return { h, ol: useCallback(() => setTick((x) => x + 1), []) };
}

/** Topilgan ishlar soni; noma'lum bo'lsa null (0 emas). */
export const belgiSoni = (h: BelgiHolati): number | null => (h.tur === 'bor' ? h.d.jami : null);
export const bajarilganSoni = (q: ReadonlyArray<{ fakt_hajm: number | null }>) => q.filter((x) => x.fakt_hajm != null && Number(x.fakt_hajm) !== 0).length;
