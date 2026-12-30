/** Idora rollarining birinchi ekranidagi «Bugun nima kutilmoqda» qatori (kadrlar, buxgalter). Toza turlar va yordamchilar: tarmoq yo'q. */
export type IshOhangi = 'ogir' | 'ogoh';
export type IshQatori = {
  id: string; ohang: IshOhangi; matn: string; izoh?: string | null;
  /** Nechta; null — noma'lum («—», 0 emas), berilmasa — bu qatorda soni yo'q. */
  soni?: number | null;
  /** Kassa/bank yoki hujjat summasi; berilmasa ko'rsatilmaydi, null — noma'lum. */
  summa?: number | null; summaIzoh?: string;
  /** Qayerda bajariladi. */
  yol?: string;
};
/** undefined — hali o'qilmoqda, null — o'qib bo'lmadi. */
export type Manba<T> = T | null | undefined;
export type Oqish = () => Promise<unknown>;
export type IshRoyxati = { qatorlar: IshQatori[]; oqilmadi: string[]; yuklanmoqda: boolean };

/** Manbalar holati: o'qilmagani «ish yo'q» deb ko'rsatilmaydi, nomi bilan aytiladi. */
export function manbaHolati(manbalar: ReadonlyArray<readonly [Manba<unknown>, string]>): Pick<IshRoyxati, 'oqilmadi' | 'yuklanmoqda'> {
  return { yuklanmoqda: manbalar.some(([x]) => x === undefined), oqilmadi: manbalar.filter(([x]) => x === null).map(([, nom]) => nom) };
}
export const tartibla = (q: IshQatori[]): IshQatori[] => [...q].sort((a, b) => Number(b.ohang === 'ogir') - Number(a.ohang === 'ogir'));
/** YYYY-MM-DD sanaga kun qo'shadi (UTC, soat mintaqasidan qat'i nazar). */
export const kunQosh = (iso: string, n: number): string => new Date(Date.parse(`${iso}T00:00:00Z`) + n * 86_400_000).toISOString().slice(0, 10);
