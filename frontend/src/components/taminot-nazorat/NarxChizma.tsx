import { useKenglik } from '../../umumiy/ui/useKenglik';
import { yumaloqMax } from '../../lib/nakopitelniy-grafik';
import { raqamFormatla, t } from '../../i18n/til';

export type Chiziq = { nom: string; rang: string; qiymatlar: (number | null)[]; uzuq?: boolean };
const RANGLAR = ['var(--info, #86a6ff)', 'var(--warn)', 'var(--t-mat)', 'var(--t-bl)'];
export const chiziqRangi = (i: number) => RANGLAR[i % RANGLAR.length];

const H = 220, CH = 52, O = 10, T = 12, P = 26;
/** Narx chizig'i: davr nuqtalari, min–max tasmasi, bir necha chiziq va smeta (gorizontal). Bo'sh davr uzilmaydi — nuqtalar to'g'ridan-to'g'ri ulanadi. */
export function NarxChizma({ davrlar, yorliq, tasma, chiziqlar, smeta, sarlavha }: {
  davrlar: string[]; yorliq: (d: string) => string; tasma?: ({ min: number; max: number } | null)[]; chiziqlar: Chiziq[]; smeta?: number | null; sarlavha: string;
}) {
  const [ref, W] = useKenglik<HTMLDivElement>(360);
  const hamma = [...chiziqlar.flatMap((c) => c.qiymatlar), ...(tasma ?? []).map((x) => x?.max ?? null), smeta ?? null].filter((x): x is number => x != null);
  const max = yumaloqMax(Math.max(0, ...hamma));
  const bitta = davrlar.length === 1;
  const x = (i: number) => (bitta ? (CH + W - O) / 2 : CH + (i * (W - CH - O)) / (davrlar.length - 1));
  const y = (v: number) => T + (1 - v / max) * (H - T - P);
  const qadam = Math.max(1, Math.ceil(davrlar.length / Math.max(2, Math.floor((W - CH) / 64))));
  const tn = (tasma ?? []).flatMap((q, i) => (q ? [{ i, ...q }] : []));
  const qisqa = (v: number) => raqamFormatla(v, { notation: 'compact', maximumFractionDigits: 1 });
  return <figure className="m-0">
    <div ref={ref} className="w-full min-w-0">
      <svg viewBox={`0 0 ${W} ${H}`} width={W} height={H} className="block max-w-full" role="img" aria-label={sarlavha}>
        {[0, 0.5, 1].map((k) => <g key={k}><line x1={CH} x2={W - O} y1={y(max * k)} y2={y(max * k)} stroke="var(--border)" />
          <text x={CH - 6} y={y(max * k) + 4} textAnchor="end" fontSize="11" fill="var(--text-dim)">{qisqa(max * k)}</text></g>)}
        {tn.length > 1 && <polygon fill="var(--accent)" opacity="0.16" points={[...tn.map((q) => `${x(q.i)},${y(q.max)}`), ...[...tn].reverse().map((q) => `${x(q.i)},${y(q.min)}`)].join(' ')} />}
        {tn.map((q) => <line key={q.i} x1={x(q.i)} x2={x(q.i)} y1={y(q.min)} y2={y(q.max)} stroke="var(--accent)" strokeWidth="6" opacity="0.28" strokeLinecap="round" />)}
        {smeta != null && <line x1={CH} x2={W - O} y1={y(smeta)} y2={y(smeta)} stroke="var(--text-dim)" strokeWidth="1.5" strokeDasharray="6 4" data-testid="smeta-chizigi" />}
        {chiziqlar.map((c) => {
          const n = c.qiymatlar.flatMap((v, i) => (v == null ? [] : [{ v, i }]));
          return <g key={c.nom}><polyline fill="none" stroke={c.rang} strokeWidth="2" strokeDasharray={c.uzuq ? '4 3' : undefined} strokeLinejoin="round" points={n.map((q) => `${x(q.i)},${y(q.v)}`).join(' ')} />
            {n.map((q) => <circle key={q.i} cx={x(q.i)} cy={y(q.v)} r="3.5" fill={c.rang}><title>{`${c.nom} · ${yorliq(davrlar[q.i])}: ${raqamFormatla(q.v)}`}</title></circle>)}</g>;
        })}
        {davrlar.map((d, i) => (i % qadam === 0 ? <text key={d} x={x(i)} y={H - 8} textAnchor={davrlar.length > 1 && i === 0 ? 'start' : x(i) > W - O - 24 ? 'end' : 'middle'} fontSize="11" fill="var(--text-dim)">{yorliq(d)}</text> : null))}
      </svg>
    </div>
    <figcaption className="mt-1 flex flex-wrap gap-x-4 gap-y-1 text-[12px] text-text-dim">
      {chiziqlar.map((c) => <span key={c.nom} className="flex min-w-0 items-center gap-1.5"><i aria-hidden="true" className="inline-block h-[3px] w-4 shrink-0 rounded" style={{ background: c.rang }} /><span className="break-words">{c.nom}</span></span>)}
      {tn.length > 0 && <span className="flex items-center gap-1.5"><i aria-hidden="true" className="inline-block h-3 w-4 rounded" style={{ background: 'var(--accent)', opacity: 0.28 }} />{t('eng arzon — eng qimmat')}</span>}
      {smeta != null && <span className="flex items-center gap-1.5"><i aria-hidden="true" className="inline-block w-4 border-t-2 border-dashed" style={{ borderColor: 'var(--text-dim)' }} />{t('smeta narxi')}</span>}
    </figcaption>
  </figure>;
}
