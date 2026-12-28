/** Bosh «Sizdan kutilmoqda»: men yozgan savol/remarkka kelgan javob ham mendan kutiladi (server ro'yxatida yo'q). */
import { murojaatlarOl } from '../../api/t2-tomon';
import { bugunToshkent } from '../aosr-sana';
import type { Karta } from '../kutilmoqda/kutilmoqda';
import { javobimTekshiruvda, rfiKechikdi } from './rfi';

export async function tekshiruvQoshib<T extends { jami: number; qatorlar: Karta[] }>(k: number, asos: T): Promise<T> {
  try {
    const r = await murojaatlarOl(k, { yonalish: 'mendan', holat: 'bajarildi' });
    if (!r.ok || !Array.isArray(r.natija) || !Array.isArray(asos.qatorlar)) return asos;
    const bor = new Set(asos.qatorlar.map((q) => `${q.manba_jadval}:${q.manba_id}`));
    const bugun = bugunToshkent();
    const yangi: Karta[] = r.natija.filter((s) => javobimTekshiruvda(s) && !bor.has(`t2_tomon_murojaat:${s.id}`)).map((s) => ({
      tur: 'tasdiq', manba_jadval: 't2_tomon_murojaat', manba_id: s.id, obyekt_id: null, sarlavha: s.sarlavha, kimdan: s.qarshi_nom,
      muddat: s.muddat, holat: 'yuborildi', amallar: ['ochish'], summa: null, yaratilgan: s.yangilandi, kechikkan: rfiKechikdi(s, bugun), oqilmagan: false, bildirishnoma_idlar: [],
    }));
    return yangi.length ? { ...asos, jami: asos.jami + yangi.length, qatorlar: [...asos.qatorlar, ...yangi] } : asos;
  } catch { return asos; }
}
