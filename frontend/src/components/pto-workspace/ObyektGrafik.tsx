import { useMemo } from 'react';
import { useReducedMotion } from 'framer-motion';
import { Bar, BarChart, CartesianGrid, ResponsiveContainer, Tooltip, XAxis, YAxis } from 'recharts';
import { t } from '../../i18n/til';
import { f2Yorliq } from '../../lib/f2-holat-yorliq';
import { useF2Rejim } from '../../lib/useF2Rejim';
import type { FinancialTotals } from './financials';

/**
 * Loyiha bo‘yicha stack ustunlar (Firuza). Og‘ir `recharts` faqat shu faylda — sahifalar uni `lazy` bilan oladi;
 * obyekt kartasidagi yengil chiziqlar (kategoriya, progress) — `ObyektProgress.tsx`.
 * Yangi pul formulasi YO‘Q — faqat mavjud summalarni chizadi. NULL ≠ 0: noma’lum qiymat «—», segment chizilmaydi.
 * Rang faqat Firuza CSS o‘zgaruvchilaridan; harakat `useReducedMotion` ga bo‘ysunadi.
 */

export type StackQator = { kalit: string; nom: string; fin: FinancialTotals };

/** Loyiha/shartnoma darajasidagi stack ustunlar: F2 | fakt (F2 siz) | qoldiq. Faqat smetasi ma’lum qatorlar. */
export function LoyihaStack({ qatorlar }: { qatorlar: readonly StackQator[] }) {
  const kam = useReducedMotion();
  const f2Rejim = useF2Rejim();
  const data = useMemo(() => qatorlar
    .filter((q) => q.fin.smeta.present > 0 && q.fin.smeta.known > 0)
    .map((q) => {
      const smeta = q.fin.smeta.known;
      const f2 = q.fin.f2.present > 0 ? Math.max(0, q.fin.f2.known) : 0;
      const fakt = q.fin.fakt.present > 0 ? Math.max(0, q.fin.fakt.known) : 0;
      const bajarilgan = Math.max(f2, fakt);
      return { nom: q.nom.length > 26 ? `${q.nom.slice(0, 25)}…` : q.nom, f2, faktOrtiq: Math.max(0, fakt - f2), qoldiq: Math.max(0, smeta - bajarilgan) };
    })
    .sort((a, b) => (b.f2 + b.faktOrtiq + b.qoldiq) - (a.f2 + a.faktOrtiq + a.qoldiq))
    .slice(0, 12), [qatorlar]);
  /* Chizmaga kirmagan qatorlar jimgina yo'qolmasin: «3 shartnoma» bo'lsa, uchalasi ham ko'rinadi (noma'lum ≠ 0). */
  const chetda = qatorlar.filter((q) => !(q.fin.smeta.present > 0 && q.fin.smeta.known > 0));
  const chetdaRoyxat = chetda.length > 0 && (
    <ul data-testid="stack-chetda" className="m-0 list-none p-0 text-[11.5px] text-text-mute">
      {chetda.map((q) => <li key={q.kalit}>{q.nom}: {q.fin.smeta.present === 0 ? t('smeta noma’lum') : t('smeta 0 — chizmada yo‘q')}</li>)}
    </ul>
  );
  if (data.length < 1 && !chetdaRoyxat) return null;
  const nomF2 = f2Yorliq('f2Holat', f2Rejim), nomFakt = t('fakt (F2 siz)'), nomQoldiq = t('qoldiq');
  const tick = { fill: 'var(--text-mute)', fontSize: 11 };
  return (
    <section className="fz-panel" aria-label={t('Smeta bajarilishi — stack ustunlar')}>
      <div className="fz-panel__h"><span>{t('Smeta bajarilishi (ustamasiz)')}</span><span>{t('so‘m')}</span></div>
      {data.length > 0 && <div style={{ width: '100%', height: Math.max(120, data.length * 34 + 36) }}>
        <ResponsiveContainer width="100%" height="100%">
          <BarChart data={data} layout="vertical" margin={{ top: 4, right: 12, bottom: 0, left: 4 }} barCategoryGap={8}>
            <CartesianGrid stroke="var(--border)" strokeDasharray="3 3" horizontal={false} />
            <XAxis type="number" tick={tick} stroke="var(--border)" tickFormatter={(v: number) => (v >= 1e9 ? `${(v / 1e9).toFixed(1)} ${t('mlrd')}` : v >= 1e6 ? `${Math.round(v / 1e6)} ${t('mln')}` : String(v))} />
            <YAxis type="category" dataKey="nom" width={140} tick={tick} stroke="var(--border)" />
            <Tooltip cursor={{ fill: 'var(--surface-2)' }}
              contentStyle={{ background: 'var(--surface)', border: '1px solid var(--border)', borderRadius: 8, color: 'var(--text)', fontSize: 12 }}
              formatter={(v) => Number(v ?? 0).toLocaleString('ru-RU', { maximumFractionDigits: 0 })} />
            <Bar dataKey="f2" name={nomF2} stackId="a" fill="var(--accent)" isAnimationActive={!kam} animationDuration={700} />
            <Bar dataKey="faktOrtiq" name={nomFakt} stackId="a" fill="var(--info)" isAnimationActive={!kam} animationDuration={700} />
            <Bar dataKey="qoldiq" name={nomQoldiq} stackId="a" fill="var(--surface-3)" stroke="var(--border-strong)" isAnimationActive={!kam} animationDuration={700} />
          </BarChart>
        </ResponsiveContainer>
      </div>}
      {chetdaRoyxat}
      <div className="flex flex-wrap gap-x-4 gap-y-0.5 text-[11.5px] text-text-mute">
        <span className="inline-flex items-center gap-1.5"><i aria-hidden="true" className="inline-block h-2 w-2 rounded-sm" style={{ background: 'var(--accent)' }} />{nomF2}</span>
        <span className="inline-flex items-center gap-1.5"><i aria-hidden="true" className="inline-block h-2 w-2 rounded-sm" style={{ background: 'var(--info)' }} />{nomFakt}</span>
        <span className="inline-flex items-center gap-1.5"><i aria-hidden="true" className="inline-block h-2 w-2 rounded-sm" style={{ background: 'var(--surface-3)', boxShadow: 'inset 0 0 0 1px var(--border-strong)' }} />{nomQoldiq}</span>
      </div>
    </section>
  );
}

/** `tolov: null` — to'lovlar shu odamga yopiq: `qarz` ustunida butun F3 keladi, «to‘lanmagan» deb nomlanmaydi. */
export type HisobQator = { kalit: string; nom: string; tolov: number | null; qarz: number; qolgan: number };

/**
 * Shartnoma zanjiri (loyiha darajasi): to‘langan | hisoblangan, to‘lanmagan (F3) | hali hisoblanmagan.
 * Bu HAQIQIY pul (shartnoma/F3/to‘lov, QQS bilan) — ustama qo‘shilmaydi. Shartnoma summasi noma’lum loyiha chizilmaydi.
 */
export function HisobStack({ qatorlar }: { qatorlar: readonly HisobQator[] }) {
  const kam = useReducedMotion();
  const data = useMemo(() => qatorlar.map((q) => ({ ...q, nom: q.nom.length > 26 ? `${q.nom.slice(0, 25)}…` : q.nom })).slice(0, 12), [qatorlar]);
  if (!data.length) return null;
  const yopiq = qatorlar.some((q) => q.tolov == null);
  const nomTolov = t('to‘langan'), nomQarz = yopiq ? t('hisoblangan (F3)') : t('hisoblangan, to‘lanmagan'), nomQolgan = t('hali hisoblanmagan');
  const tick = { fill: 'var(--text-mute)', fontSize: 11 };
  return (
    <section className="fz-panel" aria-label={t('Shartnoma bo‘yicha hisob — stack ustunlar')}>
      <div className="fz-panel__h"><span>{t('Shartnoma zanjiri: to‘lov va hisob')}</span><span>{t('QQS bilan, so‘m')}</span></div>
      <div style={{ width: '100%', height: Math.max(120, data.length * 34 + 36) }}>
        <ResponsiveContainer width="100%" height="100%">
          <BarChart data={data} layout="vertical" margin={{ top: 4, right: 12, bottom: 0, left: 4 }} barCategoryGap={8}>
            <CartesianGrid stroke="var(--border)" strokeDasharray="3 3" horizontal={false} />
            <XAxis type="number" tick={tick} stroke="var(--border)" tickFormatter={(v: number) => (v >= 1e9 ? `${(v / 1e9).toFixed(1)} ${t('mlrd')}` : v >= 1e6 ? `${Math.round(v / 1e6)} ${t('mln')}` : String(v))} />
            <YAxis type="category" dataKey="nom" width={140} tick={tick} stroke="var(--border)" />
            <Tooltip cursor={{ fill: 'var(--surface-2)' }}
              contentStyle={{ background: 'var(--surface)', border: '1px solid var(--border)', borderRadius: 8, color: 'var(--text)', fontSize: 12 }}
              formatter={(v) => Number(v ?? 0).toLocaleString('ru-RU', { maximumFractionDigits: 0 })} />
            {!yopiq && <Bar dataKey="tolov" name={nomTolov} stackId="h" fill="var(--ok)" isAnimationActive={!kam} animationDuration={700} />}
            <Bar dataKey="qarz" name={nomQarz} stackId="h" fill="var(--accent)" isAnimationActive={!kam} animationDuration={700} />
            <Bar dataKey="qolgan" name={nomQolgan} stackId="h" fill="var(--surface-3)" stroke="var(--border-strong)" isAnimationActive={!kam} animationDuration={700} />
          </BarChart>
        </ResponsiveContainer>
      </div>
    </section>
  );
}
