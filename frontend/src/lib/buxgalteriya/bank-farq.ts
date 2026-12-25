/**
 * «Bank qoldig'i ↔ to'lovlar» farqini tashkil qilayotgan hujjatlar. Solishtirish qoidasi `bankMosligi` bilan bir xil:
 * har hujjat uchun daftar (5110 Dt − Kt) minus reestr (kirim − chiqim); qatorlar farqi yig'indisi umumiy farqqa teng.
 */
import type { BuxProvodka, BuxTolov } from '../../api/t2-bux-hisob';
import { yaxlit2, yigindi2 } from '../hisob-yadro';

export type FarqSabab = 'daftarda_yoq' | 'reestrda_yoq' | 'summa_boshqa';
export type FarqHujjat = { kalit: string; sabab: FarqSabab; sana: string; manba_tur: string; manba_id: number | null; hujjat: string | null; daftar: number; reestr: number; farq: number };

export function bankFarqHujjatlari(qatorlar: readonly BuxProvodka[], tolovlar: readonly BuxTolov[]): FarqHujjat[] {
  type Yig = { sana: string; manba_tur: string; manba_id: number | null; hujjat: string | null; daftar: number[]; reestr: number[] };
  const m = new Map<string, Yig>();
  const ol = (kalit: string, boshi: Omit<Yig, 'daftar' | 'reestr'>): Yig => {
    let y = m.get(kalit);
    if (!y) { y = { ...boshi, daftar: [], reestr: [] }; m.set(kalit, y); }
    return y;
  };
  for (const p of qatorlar) {
    const ishora = p.dt === '5110' ? 1 : p.kt === '5110' ? -1 : 0;
    if (ishora === 0 || (p.dt === '5110' && p.kt === '5110')) continue;
    /* Qo'lda yozuvda manba_id yo'q: yozuv va uning stornosi bitta hujjat. */
    const id = p.manba_id ?? p.storno_id ?? p.id;
    const kalit = p.manba_id == null ? `${p.manba_tur}:p${id}` : `${p.manba_tur}:${id}`;
    ol(kalit, { sana: p.sana.slice(0, 10), manba_tur: p.manba_tur, manba_id: p.manba_id ?? id, hujjat: p.hujjat ?? p.izoh }).daftar.push(ishora * p.summa);
  }
  for (const x of tolovlar) {
    const v = x.tur === 'qaytarim' ? Math.abs(x.summa) : x.summa;
    ol(`tolov:${x.id}`, { sana: x.sana.slice(0, 10), manba_tur: 'tolov', manba_id: x.id, hujjat: x.hujjat_raqam ?? x.kontragent ?? x.shartnoma_raqam }).reestr.push(x.yonalish === 'kirim' ? v : -v);
  }
  const out: FarqHujjat[] = [];
  for (const [kalit, y] of m) {
    const daftar = yigindi2(y.daftar), reestr = yigindi2(y.reestr);
    const farq = yaxlit2(daftar - reestr);
    if (farq === 0) continue;
    const sabab: FarqSabab = y.daftar.length === 0 ? 'daftarda_yoq' : y.reestr.length === 0 ? 'reestrda_yoq' : 'summa_boshqa';
    out.push({ kalit, sabab, sana: y.sana, manba_tur: y.manba_tur, manba_id: y.manba_id, hujjat: y.hujjat, daftar, reestr, farq });
  }
  return out.sort((a, b) => Math.abs(b.farq) - Math.abs(a.farq));
}
