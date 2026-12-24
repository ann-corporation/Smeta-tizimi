/** Imzolangan akt rekvizitini kim yozadi: buxgalter/direktor — hammasini; PTO (`f2.prepare`) — raqam, imzo sanasi, skan. Baza ham shunday (20270220210000). */
import { useKompaniya } from '../../umumiy/kontekst/KompaniyaKontekst';
import { useRuxsat } from '../../umumiy/kontekst/useRuxsat';

export function useRekvizitYozadi(): boolean {
  const { joriy } = useKompaniya();
  const pul = useRuxsat('financial.write'); const f2 = useRuxsat('f2.prepare');
  return pul || (f2 && joriy?.rol === 'pto');
}
