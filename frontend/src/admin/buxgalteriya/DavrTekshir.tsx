/** «Oyni yopishdan oldin»: nima yozilmagan yoki bog'lanmagan (faqat o'qish; yopishni o'zi to'xtatmaydi). docs/BUX_1C_DAN_KUCHLI.md */
import { useMemo } from 'react';
import { Link } from 'react-router-dom';
import { AlertTriangle, CircleCheck, HelpCircle, Info } from 'lucide-react';
import { t } from '../../i18n/til';
import { useDavrTekshir } from '../../api/t2-bux-kuchli';
import { davrHisobla, type BandKorinish, type DavrNatija } from '../../lib/bux-kuchli/davr-tekshir';
import { KorinishHolati } from '../../components/pul-va-zarar/Holat';

const IKON = { qoldi: AlertTriangle, nomalum: HelpCircle, malumot: Info, toza: CircleCheck };
const RANG = { qoldi: 'text-warn', nomalum: 'text-text-mute', malumot: 'text-text-mute', toza: 'text-ok' };

function Band({ b }: { b: BandKorinish }) {
  const Ikon = IKON[b.holat];
  const ichi = (
    <span className="flex min-w-0 flex-1 items-start gap-2">
      <Ikon size={15} className={`mt-0.5 shrink-0 ${RANG[b.holat]}`} aria-hidden="true" />
      <span className="min-w-0"><span className="font-medium">{b.nom}</span>
        {b.ost && <span className="block text-[11.5px] text-text-mute">{b.ost}</span>}
        {b.misol.length > 0 && <span className="block break-words text-[11.5px] text-text-mute">{b.misol.join(', ')}</span>}
        {b.holat !== 'toza' && <span className="block text-[12px] text-text-dim">{b.amal}{b.yol ? ' →' : ''}</span>}</span>
    </span>
  );
  const klass = 'flex min-h-[44px] items-start justify-between gap-3 py-2 text-[13px]';
  const soni = <b className="shrink-0 tabular-nums">{b.soni ?? '—'}</b>;
  return <li data-testid={`band-${b.kod}`}>{b.yol && b.holat !== 'toza' ? <Link to={b.yol} className={`${klass} hover:underline`}>{ichi}{soni}</Link> : <div className={klass}>{ichi}{soni}</div>}</li>;
}

export function DavrTekshirTanasi({ n, oy }: { n: DavrNatija; oy: string }) {
  const bandlar = [...n.qoldi, ...n.nomalum, ...n.malumot];
  return (
    <div data-testid="davr-tekshir">
      <p className={`text-[15px] font-semibold ${n.qoldi.length ? '' : 'text-ok'}`}>{oy.slice(5, 7)}.{oy.slice(0, 4)}: {n.bosh}</p>
      {bandlar.length > 0 && <ul className="mt-1 divide-y divide-border border-y border-border">{bandlar.map((b) => <Band key={b.kod} b={b} />)}</ul>}
      {n.toza.length > 0 && (
        <details className="mt-2 text-[12.5px]"><summary className="min-h-[32px] cursor-pointer text-text-dim">{t('Tekshirildi, toza: {n} ta', { n: n.toza.length })}</summary>
          <p className="text-text-mute">{n.toza.map((b) => b.nom).join(' · ')}</p></details>
      )}
    </div>
  );
}

export function DavrTekshir({ kid, oy, versiya }: { kid: number; oy: string; versiya: number }) {
  const q = useDavrTekshir(kid, oy, versiya);
  const n = useMemo(() => (q.data ? davrHisobla(q.data) : null), [q.data]);
  return (
    <section className="fz-panel" aria-label={t('Oyni yopishdan oldin')}>
      {n ? <DavrTekshirTanasi n={n} oy={oy} /> : <KorinishHolati kompaniyaYoq={false} yuklanmoqda={q.isPending} xato={q.error} qayta={() => void q.refetch()} />}
    </section>
  );
}
