import { aniqBolTiyin, aniqKop, aniqOl, aniqQosh, aniqTiyin, foiz2, qosh, tiyinSon, yaxlit2 } from './yaxlit';

/**
 * QQS (НДС) — YAGONA manba. Qonuniy sukut stavka (12 %) faqat shu konstantadan olinadi; kodda «12» yozilmaydi.
 * Yadro o'zi hech qachon sukutni qo'ymaydi: stavka noma'lum bo'lsa natijada QQS = null (aniq «noma'lum»).
 * Sukutni faqat hujjat yozuvchisi (eksport) ochiq-oydin `NDS_SUKUT_FOIZ` bilan beradi.
 */
export const NDS_SUKUT_FOIZ = 12;

/** QQS summasi = ROUND(asos × foiz/100, 2). Asos yoki foiz noma'lum — null. */
export function qqsSumma(asos: number | null | undefined, foiz: number | null | undefined): number | null {
  if (asos == null || foiz == null || !Number.isFinite(asos) || !Number.isFinite(foiz)) return null;
  return foiz2(asos, foiz);
}

/** QQS bilan = asos + ROUND(asos × foiz/100, 2) (Excel podvali bilan bir xil qadam). */
export function qqsBilan(asos: number | null | undefined, foiz: number | null | undefined): number | null {
  const q = qqsSumma(asos, foiz);
  return q == null || asos == null ? null : yaxlit2(qosh(asos, q));
}

/** Yaroqli stavka (0 ≤ foiz < 100) yoki null. */
export function ndsFoizTozala(x: unknown): number | null {
  const n = x == null || x === '' ? NaN : Number(x);
  return Number.isFinite(n) && n >= 0 && n < 100 ? n : null;
}

/** Sukut stavka ulush sifatida (0,12) — `NDS_SUKUT_FOIZ` dan. */
export const NDS_SUKUT_ULUSH = NDS_SUKUT_FOIZ / 100;

/** QQS koeffitsienti (1 + foiz/100). Foiz noma'lum — null. */
export function qqsKoef(foiz: number | null | undefined): number | null {
  return foiz == null || !Number.isFinite(foiz) ? null : 1 + foiz / 100;
}

/** QQS bilan summadan (tiyinda) [QQS siz, QQS, jami]: QQS siz = ROUND(jami / (1 + st)), QQS = jami − QQS siz (ayirma). */
export function qqsAjratTiyin(jamiTiyin: number, foiz: number): [number, number, number] {
  // jami / (1 + st) aniq bo'linma: jami*100 / (100+foiz) (1.12 float emas) - yarim tiyin (.5) holatida Excel ROUND va server round() bilan bir xil.
  const a = aniqOl(jamiTiyin), f = aniqOl(foiz);
  // ROUND(jami / (1 + foiz/100)) butun tiyinga: aniqBolTiyin(x, 100 y) = round(x / y)
  const c = a && f ? aniqBolTiyin(a, aniqKop(aniqQosh(BIR, { m: f.m, s: f.s + 2 }), { m: 100n, s: 0 })) : null;
  const siz = c == null ? NaN : Number(c);
  return [siz, jamiTiyin - siz, jamiTiyin];
}

/** QQS bilan narxdan (so'mda) QQS siz narx: qqsAjratTiyin orqali (tiyin aniqligida, 2 xonaga). */
export function qqsSizNarx(bilan: number, foiz: number): number {
  return qqsAjratTiyin(Math.round(bilan * 100), foiz)[0] / 100;
}

const BIR: { m: bigint; s: number } = { m: 1n, s: 0 };

/** QQS bilan summadan QQS siz: ROUND(bilan / (1 + foiz/100), 2), aniq (float 1,12 emas). Noma'lum — NaN. */
export function qqsAjrat2(bilan: number, foiz: number): number {
  const a = aniqOl(bilan), f = aniqOl(foiz);
  if (!a || !f) return NaN;
  const c = aniqBolTiyin(a, aniqQosh(BIR, { m: f.m, s: f.s + 2 }));
  return c == null ? NaN : tiyinSon(c);
}

/** QQS ustiga: ROUND(summa x (1 + foiz/100), 2), aniq. */
export function qqsOshir2(summa: number, foiz: number): number {
  const a = aniqOl(summa), f = aniqOl(foiz);
  if (!a || !f) return NaN;
  return tiyinSon(aniqTiyin(aniqKop(a, aniqQosh(BIR, { m: f.m, s: f.s + 2 }))));
}

/** Excel QQS formulasi (kesh — `qqsSumma`): ROUND(asos × foiz / 100, 2). */
export function qqsFormulasi(asosRef: string, foiz: number | string): string {
  return `ROUND(${asosRef}*${foiz}/100,2)`;
}

/** Excel formulasi (kesh — `qqsAjrat2`): QQS bilan summadan QQS siz = ROUND(bilan / (1 + foiz/100), 2). */
export function qqsAjratFormulasi(bilanRef: string, foiz: number | string): string {
  return `ROUND(${bilanRef}/(1+${foiz}/100),2)`;
}
