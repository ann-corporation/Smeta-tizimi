/**
 * jurnallar/reestr.ts — obyektning ish jurnallari «Ijro reestri va topshirish» uchun: har jurnalga bitta yozuv (sof mantiq).
 * Umumiy jurnal: tasdiqlanmagan kun bo'lsa — imzolanmagan. Maxsus jurnal: yozuvlari bog'langan smeta qatorlari bilan (razdel filtri uchun).
 */
import { JURNAL_TURLARI, TARIFLAR } from './turlar';
import type { JurnalYozuv } from './taklif';

export type JurnalQisqa = { tur: string; nom: string; soni: number; sana: string; tasdiqsiz: number; qatorIds: number[] };

export function jurnalQisqalari(kunlar: ReadonlyArray<{ sana: string; tasdiq: boolean }>, yozuvlar: readonly JurnalYozuv[]): JurnalQisqa[] {
  const oxirgi = (s: string[]) => [...s].sort()[s.length - 1];
  const out: JurnalQisqa[] = [];
  const kun = new Map(kunlar.map((k) => [k.sana, k.tasdiq]));
  if (kun.size) out.push({ tur: 'umumiy', nom: 'Общий журнал работ', soni: kun.size, sana: oxirgi([...kun.keys()]), tasdiqsiz: [...kun.values()].filter((x) => !x).length, qatorIds: [] });
  for (const tur of JURNAL_TURLARI) {
    const y = [...new Map(yozuvlar.filter((x) => x.tur === tur).map((x) => [x.id, x])).values()];
    if (y.length) out.push({ tur, nom: TARIFLAR[tur].ru, soni: y.length, sana: oxirgi(y.map((x) => x.sana)), tasdiqsiz: 0, qatorIds: [...new Set(y.map((x) => x.qator_id).filter((x): x is number => x != null))] });
  }
  return out;
}
