/** «Qaysi obyekt zararda va nega» — xulosa, so'ng har obyekt: natija, uch sabab, yo'nalish (docs/PUL_VA_ZARAR.md). */
import { useMemo, useState } from 'react';
import { Link } from 'react-router-dom';
import { ArrowRight, ChevronDown, Minus, TrendingDown, TrendingUp } from 'lucide-react';
import { t } from '../../i18n/til';
import { FmtN } from '../../lib/format';
import { useKompaniya } from '../../umumiy/kontekst/KompaniyaKontekst';
import { usePulZarar } from '../../api/t2-pul-va-zarar';
import { zararHisobla, type ObyektNatija, type Trend, type ZararNatija } from '../../lib/pul-va-zarar/zarar';
import { KorinishHolati } from './Holat';
import { GuruhliBandlar } from '../../umumiy/ui/GuruhliTbody';

const RANG = { zarar: 'var(--danger)', foyda: 'var(--ok)', nomalum: 'var(--border)' } as const;
const Pul = ({ v }: { v: number | null }) => (v == null ? <>—</> : <>{v > 0 ? '+' : v < 0 ? '−' : ''}<FmtN val={Math.abs(v)} /></>);
const RANGLI = (v: number | null) => (v == null || v === 0 ? undefined : { color: v < 0 ? 'var(--danger)' : 'var(--ok)' });

function TrendQatori({ x }: { x: Trend }) {
  const matn = { yomon: t('Oxirgi 3 oyda yomonlashdi'), yaxshi: t('Oxirgi 3 oyda yaxshilandi'), birxil: t('Oxirgi 3 oyda o‘zgarmadi'), yangi: t('Oldingi 3 oyda ish bo‘lmagan, solishtirib bo‘lmaydi'), toxtagan: t('Oxirgi 3 oyda F-2 ham, xarajat ham yo‘q'), nomalum: t('Yo‘nalishi noma’lum: oylik ma’lumot to‘liq emas') }[x.holat];
  const Ikon = x.holat === 'yomon' ? TrendingDown : x.holat === 'yaxshi' ? TrendingUp : Minus;
  return (
    <p className={`flex flex-wrap items-center gap-x-1.5 text-[12.5px] ${x.holat === 'yomon' ? 'text-danger' : x.holat === 'yaxshi' ? 'text-ok' : 'text-text-mute'}`} data-testid="zarar-trend">
      <Ikon size={14} aria-hidden="true" />{matn}{x.oxirgi != null && x.oldingi != null && x.holat !== 'yangi' && x.holat !== 'toxtagan' && <span className="text-text-mute">(<Pul v={x.oldingi} /> → <Pul v={x.oxirgi} />)</span>}
    </p>
  );
}

function ObyektKarta({ o, ochiqBosh }: { o: ObyektNatija; ochiqBosh: boolean }) {
  const [ochiq, setOchiq] = useState(ochiqBosh);
  const batafsil = o.holat !== 'nomalum';
  return (
    <li className="fz-panel" style={{ borderLeft: `4px solid ${RANG[o.holat]}` }} data-testid={`zarar-${o.id}`}>
      <div className="flex flex-wrap items-start justify-between gap-x-4 gap-y-1">
        <div className="min-w-0 flex-1 basis-[220px]"><h3 className="break-words text-[15px] font-semibold">{o.nom}</h3><p className="text-[13px]">{o.xulosa}</p></div>
        <p className="text-right text-[20px] font-bold leading-tight" style={RANGLI(o.foyda)}><Pul v={o.foyda} /></p>
      </div>
      {o.holat === 'zarar' && o.sabablar.length > 0 && (
        <ol className="divide-y divide-border border-y border-border" data-testid="zarar-sabablar">
          {o.sabablar.map((s, i) => (
            <li key={s.id}><Link to={s.yol} className="flex min-h-[44px] items-center justify-between gap-3 py-1.5 text-[13px] hover:underline">
              <span className="min-w-0">{i + 1}. {s.nom}{s.izoh && <span className="block text-[11.5px] text-text-mute">{s.izoh}</span>}</span><span className="shrink-0"><FmtN val={s.summa} /></span></Link></li>
          ))}
        </ol>
      )}
      {batafsil && <TrendQatori x={o.trend} />}
      <div className="flex flex-wrap items-center gap-2">
        {o.amal && o.holat !== 'foyda' && <Link className="fz-btn fz-btn--sm" to={o.amal.yol}>{o.amal.nom}<ArrowRight aria-hidden="true" /></Link>}
        {batafsil && <button type="button" className="fz-btn fz-btn--ghost fz-btn--sm" aria-expanded={ochiq} onClick={() => setOchiq(!ochiq)}>{t('Hisobini ko‘rish')}<ChevronDown aria-hidden="true" style={{ transform: ochiq ? 'rotate(180deg)' : undefined }} /></button>}
      </div>
      {batafsil && ochiq && (
        <div className="grid gap-x-10 gap-y-4 text-[12.5px] md:grid-cols-2" data-testid="zarar-hisob">
          <dl className="grid grid-cols-[1fr_auto] gap-x-3 gap-y-1">
            <dt>{t('Smeta (butun obyekt, ustamali)')}</dt><dd className="text-right"><FmtN val={o.smeta} /></dd>
            <dt>{t('Tasdiqlangan F-2 (ustamali)')}</dt><dd className="text-right"><FmtN val={o.f2} /></dd>
            <dt>{t('Haqiqiy xarajat')}</dt><dd className="text-right"><FmtN val={o.xarajat} /></dd>
            <dt className="font-semibold">{t('Natija')}</dt><dd className="text-right font-semibold" style={RANGLI(o.foyda)}><Pul v={o.foyda} /></dd>
            {o.hujjatsiz != null && o.hujjatsiz > 0 && <><dt>{t('Bajarilgan ishning hammasi F-2 qilinsa')}</dt><dd className="text-right" style={RANGLI(o.hammasiHujjatlansa)}><Pul v={o.hammasiHujjatlansa} /></dd></>}
            {o.ustama != null && <><dt>{t('Shu ishning ustamasi (xarajatni qoplaydi)')}</dt><dd className="text-right"><Pul v={o.ustama} /></dd></>}
            {o.tejamlar.map((s) => <div key={s.id} className="contents"><dt>{t('Tejaldi')}: {s.qisqa}</dt><dd className="text-right text-ok"><FmtN val={Math.abs(s.summa)} /></dd></div>)}
          </dl>
          <table className="w-full self-start">
            <caption className="mb-1 text-left text-text-mute">{t('Oylar bo‘yicha: F-2 minus xarajat')}</caption>
            <tbody>{o.trend.oylar.map((m) => <tr key={m.oy} className="border-t border-border"><td className="py-1">{m.oy.slice(5, 7)}.{m.oy.slice(0, 4)}</td><td className="text-right" style={RANGLI(m.foyda)}><Pul v={m.foyda} /></td></tr>)}</tbody>
          </table>
        </div>
      )}
    </li>
  );
}

export function ZararTanasi({ n, boshlanmagan = 0, sana }: { n: ZararNatija; boshlanmagan?: number; sana?: string }) {
  return (
    <div className="h-full overflow-y-auto p-3 md:p-6" data-testid="obyekt-zarar">
      <div className="mx-auto max-w-[1100px]">
        <section className="fz-panel mb-4" data-testid="zarar-xulosa">
          <h2 className="text-[20px] font-bold leading-snug md:text-[24px]">{n.bosh}</h2>
          {n.ikkinchi && <p className="text-[14px]">{n.ikkinchi}</p>}
        </section>
        <ul className="grid gap-3"><GuruhliBandlar as="li" bandlar={n.obyektlar} obyektId={(o) => o.id} band={(o) => <ObyektKarta key={o.id} o={o} ochiqBosh={o === n.obyektlar[0] && o.holat === 'zarar'} />} /></ul>
        <p className="mt-4 text-[11.5px] text-text-mute">{t('Natija = tasdiqlangan F-2 (ustamali) minus haqiqiy xarajat. Hamma summa QQS siz.')}
          {boshlanmagan > 0 ? ` ${t('{n} ta obyekt hali boshlanmagan.', { n: boshlanmagan })}` : ''}{sana ? ` ${t('Hisoblangan')}: ${sana}` : ''}</p>
      </div>
    </div>
  );
}

export default function ObyektZarar() {
  const kid = useKompaniya().joriy?.id ?? null;
  const q = usePulZarar(kid);
  const n = useMemo(() => (q.data ? zararHisobla(q.data) : null), [q.data]);
  if (!n) return <KorinishHolati kompaniyaYoq={kid == null} yuklanmoqda={q.isPending} xato={q.error} qayta={() => void q.refetch()} />;
  return <ZararTanasi n={n} boshlanmagan={q.data?.boshlanmagan_soni} sana={q.data?.generated_at?.slice(0, 10)} />;
}
