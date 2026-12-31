import { useMemo } from 'react';
import { motion, useReducedMotion } from 'framer-motion';
import type { T2Obyekt } from '../../api/supabase';
import { FmtN } from '../../lib/format';
import { t } from '../../i18n/til';
import { f2Yorliq } from '../../lib/f2-holat-yorliq';
import { useF2Rejim } from '../../lib/useF2Rejim';
import type { FinancialTotals } from './financials';
import { katSegmentlar, type KatSegment } from './kat-segmentlar';

/** Obyekt kartasidagi yengil chiziqlar: kategoriya taqsimoti va smeta → F2 → fakt progressi (`recharts` siz). Qoidalar ObyektGrafik.tsx dagidek. */

function katNomi(k: KatSegment['kalit']): string {
  switch (k) {
    case 'chel': return t('Mehnat (ЧЕЛ)');
    case 'mash': return t('Mashina (МАШ)');
    case 'mat': return t('Material (МАТ)');
    case 'ob': return t('Uskuna (ОБ)');
    default: return t('Boshqa material (БЕЗ СКЛАД, КАБ, М/К)');
  }
}

/** Kategoriya taqsimoti: animatsiyali ulushli chiziq + legenda (ustamasiz, to‘g‘ri xarajat). */
export function KatTaqsimot({ obyekt }: { obyekt: Pick<T2Obyekt, 'jami' | 'chel' | 'mash' | 'mat' | 'ob'> }) {
  const kam = useReducedMotion();
  const { segmentlar, jami } = useMemo(() => katSegmentlar(obyekt), [obyekt]);
  if (segmentlar.length === 0 || jami === 0) return <span className="text-[11.5px] text-text-mute">{t('Kategoriya taqsimoti: —')}</span>;
  const izoh = segmentlar.map((s) => `${katNomi(s.kalit)} ${Math.round((s.summa / jami) * 100)}%`).join(', ');
  return (
    <div className="flex flex-col gap-1.5" aria-label={t('Kategoriya taqsimoti')}>
      <div className="flex h-2 w-full overflow-hidden rounded-full bg-surface-3" role="img" aria-label={izoh}>
        {segmentlar.map((s, i) => (
          <motion.i key={s.kalit} className="block h-full" style={{ background: s.rang }}
            initial={kam ? false : { width: 0 }} animate={{ width: `${(s.summa / jami) * 100}%` }}
            transition={kam ? { duration: 0 } : { duration: 0.6, delay: i * 0.06, ease: 'easeOut' }} />
        ))}
      </div>
      <ul className="flex flex-wrap gap-x-3 gap-y-0.5 text-[11px] text-text-mute">
        {segmentlar.map((s) => (
          <li key={s.kalit} className="inline-flex items-center gap-1">
            <i aria-hidden="true" className="inline-block h-2 w-2 rounded-sm" style={{ background: s.rang }} />
            <span>{katNomi(s.kalit)}</span><b className="tabular-nums text-text-dim"><FmtN val={s.summa} kasr={0} /></b>
          </li>
        ))}
      </ul>
    </div>
  );
}

function Qadam({ nom, ulush, rang, matn, boshlash }: { nom: string; ulush: number | null; rang: string; matn: string; boshlash: number }) {
  const kam = useReducedMotion();
  return (
    <div className="grid grid-cols-[84px_1fr_auto] items-center gap-2 text-[11.5px]">
      <span className="truncate text-text-dim">{nom}</span>
      <span className="h-2 overflow-hidden rounded-full bg-surface-3">
        {ulush != null && <motion.i className="block h-full rounded-full" style={{ background: rang }}
          initial={kam ? false : { width: 0 }} animate={{ width: `${Math.min(1, Math.max(0, ulush)) * 100}%` }}
          transition={kam ? { duration: 0 } : { duration: 0.7, delay: boshlash, ease: 'easeOut' }} />}
      </span>
      <b className="min-w-[38px] text-right tabular-nums text-text">{matn}</b>
    </div>
  );
}

/** Obyekt progressi: smeta (100%) → F2 tasdiqlangan → fakt. Noma’lum qiymat — bo‘sh chiziq va «—». */
export function ProgressQadam({ fin }: { fin: FinancialTotals }) {
  const { smeta, f2, fakt } = fin;
  const f2Rejim = useF2Rejim();
  const asos = smeta.present > 0 && smeta.known > 0 ? smeta.known : null;
  const ul = (a: { present: number; known: number }) => (asos == null || a.present === 0 ? null : a.known / asos);
  const f2u = ul(f2), faktu = ul(fakt);
  const pct = (u: number | null) => (u == null ? '—' : `${Math.round(u * 100)}%`);
  return (
    <div className="flex flex-col gap-1.5" aria-label={t('Smeta → F2 → fakt progressi')}>
      <Qadam nom={t('Smeta')} ulush={asos == null ? null : 1} rang="var(--text-dim)" matn={asos == null ? '—' : '100%'} boshlash={0} />
      <Qadam nom={f2Yorliq('f2Holat', f2Rejim)} ulush={f2u} rang="var(--accent)" matn={pct(f2u)} boshlash={0.1} />
      <Qadam nom={t('Fakt')} ulush={faktu} rang="var(--info)" matn={pct(faktu)} boshlash={0.2} />
    </div>
  );
}
