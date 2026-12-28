/**
 * Kadr tekshiruvlari (toza TS, hech narsa yozmaydi): tabeldagi bo'shliqlar, muddati o'tgan hujjatlar, tabelsiz qabul qilingan naryad,
 * PINFL uzunligi va takrori. Faqat saqlangan ma'lumotdan; taxmin yo'q.
 */
import type { HrKun, HrTabelQator, HrTatil, HrXodim } from '../../api/t2-hr';
import type { NaryadQisqa } from '../naryad';
import type { MDavomat } from '../quruvchi/maydon';

export type TabelBoshliq = { kadr_id: number; ism: string; kunlar: number[] };

/** `bugun`gacha (o'sha kun kirmaydi) bo'lgan ish kunlarida belgisiz xodimlar. Ishga kirmagan, bo'shagan, ta'tildagi kunlar sanalmaydi. */
export function tabelBoshliqlari(xodimlar: readonly HrXodim[], kunlar: readonly HrKun[], tabel: readonly HrTabelQator[], tatillar: readonly HrTatil[], bugun: string): TabelBoshliq[] {
  const out: TabelBoshliq[] = [];
  for (const x of xodimlar) {
    if (!x.hr_bor) continue;
    const bor = tabel.find((q) => q.kadr_id === x.kadr_id)?.kunlar ?? {};
    const yoq: number[] = [];
    for (const k of kunlar) {
      if (k.sana >= bugun) continue;
      if ((x.grafik === 6 ? k.tur6 : k.tur5) !== 'ish') continue;
      if ((x.qabul_sana && k.sana < x.qabul_sana) || (x.bosh_sana && k.sana > x.bosh_sana)) continue;
      if (tatillar.some((v) => v.kadr_id === x.kadr_id && v.holat !== 'bekor' && v.dan <= k.sana && k.sana <= v.gacha)) continue;
      const kun = Number(k.sana.slice(8, 10));
      if (!bor[String(kun)]) yoq.push(kun);
    }
    if (yoq.length) out.push({ kadr_id: x.kadr_id, ism: x.ism, kunlar: yoq });
  }
  return out;
}

export type MuddatliHujjat = { kadrId: number; tur: string; amalGacha: string | null; bekor: boolean };

/** Muddati o'tgan yoki `ogoh` kun ichida tugaydigan amaldagi hujjatlar. Muddati yozilmagani ro'yxatga kirmaydi. */
export function muddatiOtganlar<T extends MuddatliHujjat>(royxat: readonly T[], bugun: string, ogoh = 30): Array<T & { otgan: boolean }> {
  const chek = new Date(Date.parse(`${bugun}T00:00:00Z`) + ogoh * 86_400_000).toISOString().slice(0, 10);
  return royxat
    .filter((g) => !g.bekor && !!g.amalGacha && g.amalGacha <= chek)
    .map((g) => ({ ...g, otgan: (g.amalGacha as string) < bugun }))
    .sort((a, b) => (a.amalGacha as string).localeCompare(b.amalGacha as string));
}

const QABULDAN_KEYIN = new Set(['qabul', 'fakt_yozildi', 'hisoblandi', 'hisobla']);
/** Tekshirish kerak bo'lgan naryadlar: tanlangan oyga tegishli, qabul qilingan, davri yozilgan. */
export function tabelTekshirNaryadlari(naryadlar: readonly NaryadQisqa[], oy: string): NaryadQisqa[] {
  return naryadlar.filter((n) => QABULDAN_KEYIN.has(n.holat) && !!n.davr_dan && !!n.davr_gacha && n.davr_gacha.slice(0, 7) === oy);
}
/** Davr ichida obyektda soati yozilgan davomat umuman yo'q — tabelsiz naryad. */
export const davomatsizmi = (davomat: readonly MDavomat[]): boolean => !davomat.some((d) => d.soat > 0);

export type PinflXato = 'uzunlik' | 'takror';
/** PINFL — 14 raqam; boshqa xodimda takrorlanmasin. Bo'sh — xato emas. */
export function pinflTekshir(pinfl: string, kadrId: number | null, xodimlar: readonly HrXodim[]): { xato: PinflXato; kim: string | null } | null {
  const p = pinfl.trim();
  if (!p) return null;
  if (!/^\d{14}$/.test(p)) return { xato: 'uzunlik', kim: null };
  const boshqa = xodimlar.find((x) => x.kadr_id !== kadrId && x.pii?.pinfl === p);
  return boshqa ? { xato: 'takror', kim: boshqa.ism } : null;
}
