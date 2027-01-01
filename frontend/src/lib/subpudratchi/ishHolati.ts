/**
 * «Mening ishlarim»: topshirilgan qatorning holati (sof, React yo'q). Faqat mavjud server maydonlaridan o'qiladi;
 * pul hisoblanmaydi (to'lov holati — lib/subpudratchi/hisob.ts). Noma'lum bo'lsa «to'langan» deyilmaydi.
 */
import type { SubAktQisqa, SubIsh, SubTolovQator } from '../../api/t2-sub';
import { ishQoldigi, tolovHolati } from './hisob';

export type IshHolati = 'topshirilgan' | 'bajarilmoqda' | 'akt_yuborilgan' | 'qabul' | 'tolangan';

export const ISH_HOLATI_NOMI: Record<IshHolati, string> = {
  topshirilgan: 'Topshirilgan', bajarilmoqda: 'Bajarilmoqda', akt_yuborilgan: 'Akt yuborilgan', qabul: 'Qabul qilindi', tolangan: 'To‘langan',
};

export const juftKaliti = (aloqaId: number, obyektId: number) => `${aloqaId}:${obyektId}`;

/** (aloqa, obyekt) juftlari, ularda kamida bitta qabul qilingan akt bor va HAMMA qabul aktlari to'langan. */
export function tolanganJuftlar(aktlar: readonly SubAktQisqa[], tolov: readonly SubTolovQator[]): Set<string> {
  const holat = new Map(tolov.map((q) => [q.akt_id, tolovHolati(q).holat]));
  const natija = new Map<string, boolean>();
  for (const a of aktlar) {
    if (a.holat !== 'qabul') continue;
    const k = juftKaliti(a.aloqa_id, a.obyekt_id);
    natija.set(k, (natija.get(k) ?? true) && holat.get(a.id) === 'tolangan');
  }
  return new Set([...natija].filter(([, v]) => v).map(([k]) => k));
}

export function ishHolati(i: Pick<SubIsh, 'hajm' | 'qabul_hajm' | 'kutilayotgan_hajm' | 'qoralama_hajm' | 'fakt_hajm'>, tolandi: boolean): IshHolati {
  if (i.kutilayotgan_hajm > 0) return 'akt_yuborilgan';
  if (i.qabul_hajm > 0 && ishQoldigi(i) <= 0) return tolandi ? 'tolangan' : 'qabul';
  if (i.qabul_hajm > 0 || i.qoralama_hajm > 0 || Number(i.fakt_hajm) > 0) return 'bajarilmoqda';
  return 'topshirilgan';
}
