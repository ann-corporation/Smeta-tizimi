/** Obyektlarni loyiha -> shartnoma bo'yicha guruhlash (rahbar paneli javobidagi bog'lanish). Tartib o'zgarmaydi: eng muhimi birinchi qoladi. */
import { t } from '../../i18n/til';

export type Joylashuv = { loyihaId: number | null; loyiha: string | null; shartnomaId: number | null; shartnoma: string | null };
export type JoylashuvXaritasi = ReadonlyMap<number, Joylashuv>;
export type Guruh<T> = { kalit: string; nom: string; shartnomalar: { kalit: string; nom: string; qatorlar: T[] }[] };

type PanelObyekt = { obyekt_id: number; loyiha_id: number | null; loyiha_nom: string | null; shartnoma: { id: number; raqam: string | null } | null };
export const joylashuvlar = (xs: readonly PanelObyekt[]): JoylashuvXaritasi =>
  new Map(xs.map((o) => [o.obyekt_id, { loyihaId: o.loyiha_id, loyiha: o.loyiha_nom, shartnomaId: o.shartnoma?.id ?? null, shartnoma: o.shartnoma?.raqam ?? null }]));

/** null — bog'lanish o'qilmagan: guruhsiz oddiy ro'yxat ko'rsatiladi. */
export function guruhlarga<T extends { id: number }>(xs: readonly T[], joy: JoylashuvXaritasi | null | undefined): Guruh<T>[] | null {
  if (!joy || !xs.some((x) => joy.has(x.id))) return null;
  const out = new Map<string, { nom: string; sh: Map<string, { nom: string; qatorlar: T[] }> }>();
  for (const x of xs) {
    const j = joy.get(x.id);
    const lk = `l${j?.loyihaId ?? '-'}`, sk = `s${j?.shartnomaId ?? '-'}`;
    const l = out.get(lk) ?? { nom: j?.loyihaId == null ? t('Loyihaga biriktirilmagan') : j.loyiha ?? `#${j.loyihaId}`, sh: new Map<string, { nom: string; qatorlar: T[] }>() };
    const s = l.sh.get(sk) ?? { nom: j?.shartnomaId == null ? t('Shartnomaga biriktirilmagan') : `${t('Shartnoma')} № ${j.shartnoma ?? j.shartnomaId}`, qatorlar: [] };
    s.qatorlar.push(x); l.sh.set(sk, s); out.set(lk, l);
  }
  return [...out].map(([kalit, l]) => ({ kalit, nom: l.nom, shartnomalar: [...l.sh].map(([k, s]) => ({ kalit: k, nom: s.nom, qatorlar: s.qatorlar })) }));
}
