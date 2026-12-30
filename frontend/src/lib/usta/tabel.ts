/** Brigadir davomati (sof hisob): bitta kunning belgilari oy tabeliga qo'shiladi, boshqa kunlar tegilmaydi. K - keldi, N - kelmadi. */
import type { HrTabelQator } from '../../api/t2-hr';
import type { NavbatYozuv } from './navbat';

export type TabelBelgi = 'K' | 'N';
type Qator = Pick<HrTabelQator, 'kadr_id' | 'kunlar'>;
const kunRaqami = (sana: string) => String(Number(sana.slice(8, 10)));

/** Serverga ketadigan qatorlar: odamning oydagi mavjud belgilari + shu kun. */
export const kunBelgisi = (tabel: readonly Qator[], sana: string, belgilar: Readonly<Record<string, TabelBelgi>>) =>
  Object.entries(belgilar).map(([k, harf]) => ({ kadr_id: Number(k), kunlar: { ...(tabel.find((x) => x.kadr_id === Number(k))?.kunlar ?? {}), [kunRaqami(sana)]: harf }, holat: 'qoralama' as const }));

/** Ekrandagi bugungi belgilar: serverdagi holat, ustidan hali ketmagan (navbatdagi) belgilar - oxirgi bosilgani ustun. */
export function kunHolati(tabel: readonly Qator[], sana: string, navbat: readonly NavbatYozuv[]): Record<number, string> {
  const h: Record<number, string> = {};
  for (const x of tabel) { const b = x.kunlar[kunRaqami(sana)]; if (b) h[x.kadr_id] = b; }
  for (const y of navbat) if (y.tur === 'tabel' && !y.xato && y.payload.sana === sana) for (const [k, b] of Object.entries(y.payload.belgilar as Record<string, TabelBelgi>)) h[Number(k)] = b;
  return h;
}
