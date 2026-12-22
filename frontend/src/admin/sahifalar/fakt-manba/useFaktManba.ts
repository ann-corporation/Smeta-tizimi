import { useCallback, useEffect, useState } from 'react';
import { faktUlushOl } from '../../../api/t2-fakt-manba';
import type { FaktUlush } from '../../../lib/fakt-manba/mantiq';

export type ManbaHolati =
  | { t: 'yuk' }
  | { t: 'yoq'; sabab: string }
  | { t: 'xato'; xabar: string }
  | { t: 'bor'; ulush: FaktUlush };

/**
 * Fakt manbasi serverda bormi va o'lchanmagan ulush qancha. Server funksiyasi yo'q (FUNKSIYA_YOQ) - `yoq` + sabab:
 * chaqiruvchi bo'limni yashiradi, eski xulq saqlanadi. Boshqa xato - `xato` (sahifa yiqilmaydi).
 */
export function useFaktManba(kompaniyaId: number | null, obyektId: number | null): { holat: ManbaHolati; qaytaYukla: () => void } {
  const [holat, setHolat] = useState<ManbaHolati>({ t: 'yuk' });
  const [n, setN] = useState(0);
  const qaytaYukla = useCallback(() => setN((x) => x + 1), []);
  useEffect(() => {
    if (kompaniyaId == null || obyektId == null) { setHolat({ t: 'yuk' }); return; }
    let faol = true;
    faktUlushOl(kompaniyaId, obyektId)
      .then((r) => { if (faol) setHolat('yoq' in r ? { t: 'yoq', sabab: r.sabab } : { t: 'bor', ulush: r }); })
      .catch((e: unknown) => { if (faol) setHolat({ t: 'xato', xabar: e instanceof Error ? e.message : 'Fakt manbasi o\u2018qilmadi' }); });
    return () => { faol = false; };
  }, [kompaniyaId, obyektId, n]);
  return { holat, qaytaYukla };
}
