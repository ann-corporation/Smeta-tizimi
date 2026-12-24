/**
 * ijro-toplam/taqdim.ts — buyurtmachi / texnadzor uchun reestr: FAQAT unga mavjud almashinuv (taqdim) orqali yuborilgan
 * hujjatlar. Yuborilmagan hujjat bu yerda ko'rinmaydi («yo'q» deb ham hisoblanmaydi). Pul olinmaydi.
 */
import type { TaqdimQisqa } from '../../api/t2-tomon';
import type { Holat } from './toplam';

export type TaqdimBolim = 'aosr' | 'lab_protokol' | 'hujjat' | 'f2' | 'sub_akt';
export const TAQDIM_BOLIMLAR: ReadonlyArray<{ kod: TaqdimBolim; nom: string }> = [
  { kod: 'aosr', nom: 'Dalolatnomalar (AOSR va boshqa aktlar)' },
  { kod: 'lab_protokol', nom: 'Laboratoriya protokollari' },
  { kod: 'hujjat', nom: 'Boshqa hujjatlar' },
  { kod: 'f2', nom: 'Bajarilgan ish aktlari (F-2)' },
  { kod: 'sub_akt', nom: 'Subpudrat aktlari' },
];
export const taqdimHolati = (h: string): Holat => (h === 'qabul' ? 'bor' : h === 'yuborilgan' || h === 'ko_rilmoqda' ? 'imzolanmagan' : 'yoq');

export type TaqdimObyekt = { obyekt: string; soni: number; qabul: number; bolimlar: Array<{ kod: TaqdimBolim; nom: string; qatorlar: TaqdimQisqa[] }> };

/** Qaytarib olingan (qaytarilgan) yozuv reestrga kirmaydi — yuboruvchi uni olib tashlagan. */
export function taqdimReestri(q: readonly TaqdimQisqa[]): TaqdimObyekt[] {
  const obyektlar = new Map<string, TaqdimQisqa[]>();
  for (const x of q) {
    if (!x.kelgan || x.holat === 'qaytarilgan') continue;
    const k = x.obyekt_nom ?? '';
    const l = obyektlar.get(k) ?? []; l.push(x); obyektlar.set(k, l);
  }
  return [...obyektlar].map(([obyekt, l]) => ({
    obyekt, soni: l.length, qabul: l.filter((x) => x.holat === 'qabul').length,
    bolimlar: TAQDIM_BOLIMLAR.map((b) => ({
      ...b,
      qatorlar: l.filter((x) => (TAQDIM_BOLIMLAR.some((y) => y.kod === x.resurs) ? x.resurs : 'hujjat') === b.kod)
        .sort((a, c) => a.taqdim_vaqti.localeCompare(c.taqdim_vaqti) || a.id - c.id),
    })).filter((b) => b.qatorlar.length),
  })).sort((a, b) => a.obyekt.localeCompare(b.obyekt, 'ru'));
}
