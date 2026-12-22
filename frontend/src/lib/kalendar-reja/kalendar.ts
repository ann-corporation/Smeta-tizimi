/**
 * Ish kalendari (kalendar reja uchun). Sanalar FAQAT kalendar sanasi (YYYY-MM-DD) — vaqt va soat mintaqasi yo'q:
 * har sana UTC kun raqamiga aylantiriladi (`kunRaqami`), shuning uchun yozgi vaqt / soat siljishi xatosi bo'lmaydi.
 * «Bugun» chaqiruvchidan keladi (Asia/Tashkent: `bugunToshkent()`).
 *
 * Ish kuni indeksi: 0 — reja boshlanish sanasidan keyingi (yoki o'sha) birinchi ish kuni. Davomiylik ish kunida.
 */
import { isoKun, kunRaqami } from '../grafik/reja';

export { isoKun, kunRaqami };

export type HaftaTuri = 5 | 6;
export type IshKalendari = { hafta: HaftaTuri; bayramlar: readonly string[] };

/** 6 kunlik hafta (yakshanba dam) — mavjud avto grafik bilan bir xil sukut. */
export const KALENDAR_SUKUT: IshKalendari = { hafta: 6, bayramlar: [] };

/** 0 = yakshanba, 6 = shanba (1970-01-01 — payshanba). */
export const haftaKuni = (n: number): number => (((n + 4) % 7) + 7) % 7;

const SANA_RE = /^\d{4}-\d{2}-\d{2}$/;
export function sanami(v: unknown): v is string {
  if (typeof v !== 'string' || !SANA_RE.test(v)) return false;
  const n = kunRaqami(v);
  return Number.isFinite(n) && isoKun(n) === v;
}

/**
 * O'zbekistondagi qonun bilan belgilangan DOIMIY sanali dam olish kunlari (Mehnat kodeksi): 1-yanvar, 8-mart, 21-mart (Navro'z),
 * 9-may, 1-sentyabr, 1-oktyabr, 8-dekabr. Ro'za va Qurbon hayiti har yili alohida e'lon qilinadi — ular bu ro'yxatda YO'Q
 * (o'ylab topilmaydi), foydalanuvchi qo'shadi.
 */
export function doimiyBayramlar(yil: number): string[] {
  return ['01-01', '03-08', '03-21', '05-09', '09-01', '10-01', '12-08'].map((k) => `${yil}-${k}`);
}

const MAKS_KUN = 40_000; // ~110 yil: cheksiz sikldan himoya

export class Kalendar {
  readonly boshN: number;
  private readonly bayram: Set<number>;
  private readonly hafta: HaftaTuri;
  private readonly kunlar: number[] = [];

  constructor(boshSana: string, k: IshKalendari = KALENDAR_SUKUT) {
    this.hafta = k.hafta === 5 ? 5 : 6;
    this.bayram = new Set(k.bayramlar.filter(sanami).map(kunRaqami));
    let n = kunRaqami(boshSana);
    let qadam = 0;
    while (!this.ishKunimi(n)) { n += 1; if (++qadam > 3660) throw new Error('KALENDAR_ISH_KUNI_YOQ'); }
    this.boshN = n;
    this.kunlar.push(n);
  }

  ishKunimi(n: number): boolean {
    const h = haftaKuni(n);
    if (h === 0) return false;
    if (this.hafta === 5 && h === 6) return false;
    return !this.bayram.has(n);
  }

  /** i-ish kunining kalendar kun raqami (i ≥ 0). */
  kunN(i: number): number {
    if (!Number.isInteger(i) || i < 0) throw new Error('KALENDAR_INDEKS');
    let oxir = this.kunlar[this.kunlar.length - 1];
    while (this.kunlar.length <= i) {
      oxir += 1;
      if (oxir - this.boshN > MAKS_KUN) throw new Error('KALENDAR_CHEGARA');
      if (this.ishKunimi(oxir)) this.kunlar.push(oxir);
    }
    return this.kunlar[i];
  }

  kun(i: number): string { return isoKun(this.kunN(i)); }

  /** [boshN, n) oralig'idagi ish kunlari soni (n ≤ boshN bo'lsa 0). */
  indeksGacha(n: number): number {
    if (n <= this.boshN) return 0;
    // ikkilik qidiruv keshlangan qismda, keyin kengaytirish
    while (this.kunlar[this.kunlar.length - 1] < n - 1) {
      const oldin = this.kunlar.length;
      this.kunN(oldin);
    }
    let a = 0; let b = this.kunlar.length;
    while (a < b) { const m = (a + b) >> 1; if (this.kunlar[m] < n) a = m + 1; else b = m; }
    return a;
  }

  /** Sana oxirigacha (shu kun ham kiradi) o'tgan ish kunlari soni. */
  otganIshKunlari(sana: string): number { return this.indeksGacha(kunRaqami(sana) + 1); }

  /** Ikki sana orasidagi ishorali ish kuni farqi: b − a (a sanasidan keyin b gacha nechta ish kuni tugaydi). */
  farq(a: string, b: string): number {
    const na = kunRaqami(a); const nb = kunRaqami(b);
    if (na === nb) return 0;
    const [x, y, ish] = na < nb ? [na, nb, 1] : [nb, na, -1];
    let s = 0;
    for (let n = x + 1; n <= y; n += 1) if (this.ishKunimi(n)) s += 1;
    return s * ish;
  }
}
