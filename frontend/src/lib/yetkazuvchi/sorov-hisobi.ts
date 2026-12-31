/** Kelgan so'rovlar va takliflar natijasi (sof). API turlarini import qilmaydi: server (functions) ham shu sanoqdan foydalanadi. */
export type SorovQatori = { id: number; effektiv_holat: string; muddat: string | null; mening_taklifim: { holat: string } | null };
export type SorovHisobi<T extends SorovQatori = SorovQatori> = {
  /** Taklif berish kerak: e'lon qilingan, muddati o'tmagan, hali taklifim yo'q (eng yaqin muddat birinchi). */
  yangi: T[];
  /** Taklif yuborilgan, xaridor qarori kutilmoqda. */
  kutilmoqda: T[];
  yutdim: T[];
  yutqazdim: T[];
};

export function sorovHisobi<T extends SorovQatori>(qatorlar: readonly T[]): SorovHisobi<T> {
  const yangi: T[] = [], kutilmoqda: T[] = [], yutdim: T[] = [], yutqazdim: T[] = [];
  const korildi = new Set<number>();
  for (const q of qatorlar) {
    if (korildi.has(q.id)) continue;       // «menga» va «ochiq» ro'yxatlari kesishsa ikki marta sanalmasin
    korildi.add(q.id);
    const m = q.mening_taklifim;
    if (!m) { if (q.effektiv_holat === 'elon') yangi.push(q); continue; }
    if (m.holat === 'golib') yutdim.push(q);
    else if (m.holat === 'yutqazdi') yutqazdim.push(q);
    else if (m.holat === 'berildi' || m.holat === 'faol') kutilmoqda.push(q);
  }
  const muddat = (x: T) => (x.muddat ? Date.parse(x.muddat) : Number.POSITIVE_INFINITY);
  yangi.sort((a, b) => muddat(a) - muddat(b));
  return { yangi, kutilmoqda, yutdim, yutqazdim };
}
