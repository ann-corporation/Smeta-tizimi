/** Daraxt ko'rinishi mantig'i: ochiq/yopiq tugunlar xotirasi va jadval qatorlarini guruhlash (chizish — IyerarxiyaRoyxat.tsx). */
import { useState } from 'react';
import type { DaraxtLoyiha, ObyektLike } from '../../lib/obyekt-ierarxiya';
import { sozlamaJoriyUid } from '../../lib/sozlama/foydalanuvchi-sozlama';
import { loyihaNomi, shartnomaNomi } from './useIyerarxiya';

type Holat = Record<string, boolean>;
const xotiraKaliti = (joy: string) => `qurai-daraxt:${sozlamaJoriyUid() ?? 'anon'}:${joy}`;
function holatOl(joy: string): Holat {
  try { const x: unknown = JSON.parse(localStorage.getItem(xotiraKaliti(joy)) ?? '{}'); return x && typeof x === 'object' && !Array.isArray(x) ? x as Holat : {}; } catch { return {}; }
}

/** Ochiq/yopiq tugunlar. `joy` — ekran va kompaniya (masalan `bosh:5`). */
export function useOchiqTugunlar(joy: string): [Holat, (kalit: string, ochiq: boolean) => void] {
  const [h, setH] = useState<{ joy: string; q: Holat }>(() => ({ joy, q: holatOl(joy) }));
  const joriy = h.joy === joy ? h.q : holatOl(joy);
  return [joriy, (kalit, ochiq) => {
    const q = { ...joriy, [kalit]: ochiq };
    setH({ joy, q });
    try { localStorage.setItem(xotiraKaliti(joy), JSON.stringify(q)); } catch { /* xotira yopiq */ }
  }];
}

/** Kam obyekt yoki bitta loyiha bo'lsa — hammasi ochiq; ko'p bo'lsa loyihalar yopiq, tanlangan obyektniki ochiq. */
export const loyihaBoshdaOchiq = <O extends ObyektLike>(l: DaraxtLoyiha<O>, daraxt: readonly DaraxtLoyiha<O>[], tanlangan: number | null): boolean =>
  daraxt.length === 1 || daraxt.reduce((n, x) => n + x.soni, 0) <= 8 || (tanlangan != null && l.shartnomalar.some((s) => s.obyektlar.some((o) => o.obyekt.id === tanlangan)));

export type JadvalGuruhi<Q> = { kalit: string; loyiha: string | null; shartnoma: string | null; qatorlar: Q[]; ochiq: boolean; almashtir: () => void };
/** Jadval qatorlarini shu daraxt bo'yicha guruhlaydi (qatorlarning o'z saralashi guruh ichida saqlanadi). Bog'lanishlar kelmagan bo'lsa — bitta sarlavhasiz guruh. */
export function useJadvalGuruhlari<O extends ObyektLike, Q>(daraxt: readonly DaraxtLoyiha<O>[], qatorlar: readonly Q[], obyektId: (q: Q) => number, joy: string): JadvalGuruhi<Q>[] {
  const [xotira, almashtir] = useOchiqTugunlar(joy);
  const boyicha = new Map<number, Q[]>();
  for (const q of qatorlar) { const id = obyektId(q); const a = boyicha.get(id); if (a) a.push(q); else boyicha.set(id, [q]); }
  const tartib = new Map(qatorlar.map((q, i) => [q, i]));
  return daraxt.flatMap((l) => l.shartnomalar.map((s) => {
    const ochiq = xotira[s.kalit] ?? true;
    return {
      kalit: s.kalit, loyiha: l.yashirin ? null : loyihaNomi(l.nom), shartnoma: s.yashirin ? null : shartnomaNomi(s.nom), ochiq, almashtir: () => almashtir(s.kalit, !ochiq),
      qatorlar: s.obyektlar.flatMap((o) => boyicha.get(o.obyekt.id) ?? []).sort((a, b) => tartib.get(a)! - tartib.get(b)!),
    };
  })).filter((g) => g.qatorlar.length > 0);
}
