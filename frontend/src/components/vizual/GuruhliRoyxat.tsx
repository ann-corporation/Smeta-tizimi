import type { ReactNode } from 'react';
import type { IerarxiyaManba, ObyektLike } from '../../lib/obyekt-ierarxiya';
import { muhimiBirinchi } from '../../lib/vizual/guruh';
import { IyerarxiyaRoyxat } from '../../umumiy/ui/IyerarxiyaRoyxat';

/** Umumiy loyiha, shartnoma, obyekt daraxti; eng og'ir obyekt birinchi va uning loyihasi ochiq. Bog'lanish o'qilmagan bo'lsa sarlavhasiz ro'yxat. */
export function GuruhliRoyxat<T extends ObyektLike>({ xs, manba, xotira, qator }: { xs: readonly T[]; manba?: IerarxiyaManba | null; xotira: string; qator: (x: T) => ReactNode }) {
  return <IyerarxiyaRoyxat daraxt={muhimiBirinchi(xs, manba ?? null)} joy={xotira} tanlangan={xs[0]?.id ?? null} qator={qator} />;
}
