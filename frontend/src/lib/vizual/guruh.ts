/** Rahbar paneli javobidagi bog'lanishdan umumiy daraxt manbasi (docs/IYERARXIYA.md). Qo'shimcha o'qish yo'q. */
import { daraxtQur, type DaraxtLoyiha, type IerarxiyaManba, type ObyektLike } from '../obyekt-ierarxiya';

type PanelObyekt = { obyekt_id: number; loyiha_id: number | null; loyiha_nom: string | null; shartnoma: { id: number; raqam: string | null } | null };
const birlik = <T extends { id: number }>(xs: T[]): T[] => [...new Map(xs.map((x) => [x.id, x])).values()];
export const panelManbasi = (xs: readonly PanelObyekt[]): IerarxiyaManba => ({
  loyihalar: birlik(xs.flatMap((o) => (o.loyiha_id == null ? [] : [{ id: o.loyiha_id, nom: o.loyiha_nom }]))),
  shartnomalar: birlik(xs.flatMap((o) => (o.shartnoma ? [{ id: o.shartnoma.id, nom: null, raqam: o.shartnoma.raqam, loyiha_id: o.loyiha_id }] : []))),
  boglar: xs.flatMap((o) => (o.shartnoma ? [{ obyekt_id: o.obyekt_id, shartnoma_id: o.shartnoma.id }] : [])),
  obyektLoyiha: new Map(xs.map((o) => [o.obyekt_id, o.loyiha_id])),
});

/** Umumiy daraxt, lekin guruhlar nom bo'yicha emas, berilgan ro'yxat tartibida: eng og'ir obyekt turgan loyiha birinchi. */
export function muhimiBirinchi<O extends ObyektLike>(xs: readonly O[], m: IerarxiyaManba | null): DaraxtLoyiha<O>[] {
  const orin = new Map(xs.map((x, i) => [x.id, i]));
  const eng = (s: DaraxtLoyiha<O>['shartnomalar'][number]) => Math.min(...s.obyektlar.map((o) => orin.get(o.obyekt.id)!));
  const engL = (l: DaraxtLoyiha<O>) => Math.min(...l.shartnomalar.map(eng));
  return daraxtQur(xs, m).map((l) => ({ ...l, shartnomalar: [...l.shartnomalar].sort((a, b) => eng(a) - eng(b)) })).sort((a, b) => engL(a) - engL(b));
}
