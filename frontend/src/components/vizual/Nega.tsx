/** «Nega?» tugmasi: bir bosishda sabab va keyingi ish. Matn va raqam kartaning o'z hisobidan (lib/vizual/nega.ts) — model chaqirilmaydi, token yo'q. */
import { useId, useState } from 'react';
import { Link } from 'react-router-dom';
import { ArrowRight, CircleHelp } from 'lucide-react';
import { t } from '../../i18n/til';
import { qisqa } from '../../lib/vizual/matn';
import type { NegaModel } from '../../lib/vizual/nega';
import { shkala, Ustun } from './Chizma';

export function Nega({ m }: { m: NegaModel }) {
  const [ochiq, setOchiq] = useState(false); const id = useId();
  const sh = shkala(m.qatorlar.map((x) => x.qiymat));
  return (
    <div className="mt-auto pt-1" data-testid="nega">
      <button type="button" className="inline-flex min-h-[40px] items-center gap-1.5 rounded-md pr-2 text-[13px] font-semibold text-accent hover:underline" aria-expanded={ochiq} aria-controls={id} onClick={() => setOchiq((x) => !x)}><CircleHelp size={16} aria-hidden="true" />{ochiq ? t('Yopish') : t('Sababi nima?')}</button>
      {ochiq && (
        <div id={id} className="mt-1 flex flex-col gap-2 rounded-md border border-border bg-surface-2 p-3 text-[13.5px]" data-testid="nega-matn">
          {m.gaplar.map((g) => <p key={g} className="m-0">{g}</p>)}
          {m.qatorlar.map((x) => <div key={x.id} className="text-[12.5px]"><div className="flex justify-between gap-3"><span className="min-w-0">{x.nom}</span><b className="shrink-0 tabular-nums">{x.qiymat == null ? t('noma’lum') : qisqa(x.qiymat)}</b></div><Ustun gacha={x.qiymat} rang={x.rang} sh={sh} balandlik={8} /></div>)}
          {m.royxat.length > 0 && <ul className="m-0 list-none divide-y divide-border p-0">{m.royxat.map((x) => <li key={x.id} className="flex justify-between gap-3 py-1 text-[12.5px]"><span className="min-w-0 break-words">{x.nom}</span><b className="shrink-0">{x.qiymat}</b></li>)}</ul>}
          {m.amal && <div><Link className="fz-btn fz-btn--primary fz-btn--sm" to={m.amal.yol}>{m.amal.nom}<ArrowRight aria-hidden="true" /></Link></div>}
        </div>
      )}
    </div>
  );
}
