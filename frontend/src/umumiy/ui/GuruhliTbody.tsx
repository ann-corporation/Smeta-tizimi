/**
 * Jadval qatorlari LOYIHA › SHARTNOMA guruhlarida (docs/IYERARXIYA.md). `<tbody>` ichida `rows.map(render)` o'rniga ishlatiladi.
 * Guruh yakuni ixtiyoriy (`yakun`): faqat qatorlarda allaqachon bor raqamlar, `yigindi2Qatiy` bilan (biri noma'lum — yakun ham noma'lum).
 */
import { Fragment, useMemo, type ReactNode } from 'react';
import { daraxtQur } from '../../lib/obyekt-ierarxiya';
import { useKompaniya } from '../kontekst/KompaniyaKontekst';
import { GuruhQatori } from './IyerarxiyaRoyxat';
import { useJadvalGuruhlari } from './iyerarxiya-holat';
import { loyihaNomi, shartnomaNomi, useIyerarxiya } from './useIyerarxiya';

export function GuruhliTbody<Q>(p: {
  qatorlar: readonly Q[];
  /** null — obyektga tegishli emas: «Loyihasiz» ichida qoladi. */
  obyektId: (q: Q) => number | null | undefined;
  /** Ochiq/yopiq holat xotirasi (ekran nomi). */
  joy: string;
  ustun: number;
  qator: (q: Q, i: number) => ReactNode;
  /** Guruhda 2+ qator va bir nechta guruh bo'lsa chiziladigan yakun qatori. */
  yakun?: (qatorlar: readonly Q[]) => ReactNode;
  kompaniyaId?: number | null;
}) {
  const k = useKompaniya();
  const kid = p.kompaniyaId ?? k?.joriy?.id ?? null;
  const m = useIyerarxiya(p.qatorlar.length ? kid : null, true);
  const { qatorlar, obyektId } = p;
  const daraxt = useMemo(() => daraxtQur([...new Set(qatorlar.map((q) => obyektId(q) ?? 0))].map((id) => ({ id, nom: null })), m), [qatorlar, obyektId, m]);
  const guruhlar = useJadvalGuruhlari(daraxt, qatorlar, (q) => obyektId(q) ?? 0, `${p.joy}:${kid ?? '-'}`);
  if (!m) return <>{qatorlar.map((q, i) => p.qator(q, i))}</>;
  return (
    <>
      {guruhlar.map((g) => (
        <Fragment key={g.kalit}>
          <GuruhQatori guruh={g} ustun={p.ustun} />
          {g.ochiq && g.qatorlar.map((q, i) => p.qator(q, i))}
          {p.yakun && guruhlar.length > 1 && g.qatorlar.length > 1 && p.yakun(g.qatorlar)}
        </Fragment>
      ))}
    </>
  );
}

/** Kartochka/tugma ro'yxati uchun xuddi shu guruhlash: sarlavha «Loyiha › Shartnoma», ichida bandlar o'z tartibida. */
export function GuruhliBandlar<Q>(p: {
  bandlar: readonly Q[];
  obyektId: (q: Q) => number | null | undefined;
  band: (q: Q, i: number) => ReactNode;
  /** `ul` ichida — 'li'. */
  as?: 'div' | 'li';
  kompaniyaId?: number | null;
}) {
  const k = useKompaniya();
  const m = useIyerarxiya(p.bandlar.length ? (p.kompaniyaId ?? k?.joriy?.id ?? null) : null, true);
  if (!m) return <>{p.bandlar.map((q, i) => p.band(q, i))}</>;
  const Sarlavha = p.as ?? 'div';
  const daraxt = daraxtQur([...new Set(p.bandlar.map((q) => p.obyektId(q) ?? 0))].map((id) => ({ id, nom: null })), m);
  return (
    <>
      {daraxt.flatMap((l) => l.shartnomalar.map((s) => {
        const idlar = new Set(s.obyektlar.map((o) => o.obyekt.id));
        const nom = [l.yashirin ? null : loyihaNomi(l.nom), s.yashirin ? null : shartnomaNomi(s.nom)].filter(Boolean).join(' › ');
        return (
          <Fragment key={s.kalit}>
            {nom && <Sarlavha data-testid={`guruh-${s.kalit}`} className="col-span-full break-words pt-1 text-[13px] font-semibold text-text-dim">{nom}</Sarlavha>}
            {p.bandlar.filter((q) => idlar.has(p.obyektId(q) ?? 0)).map((q, i) => p.band(q, i))}
          </Fragment>
        );
      }))}
    </>
  );
}
