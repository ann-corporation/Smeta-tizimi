/** «Qaysi obyekt zararda va nega» — xulosa, so'ng loyiha -> shartnoma -> obyekt: natija ustuni, bosilganda foyda qayerga ketgani (sharshara) va oylar (docs/PUL_VA_ZARAR.md). */
import { useMemo } from 'react';
import { Link } from 'react-router-dom';
import { ArrowRight, Minus, TrendingDown, TrendingUp } from 'lucide-react';
import { t } from '../../i18n/til';
import { FmtN } from '../../lib/format';
import { useKompaniya } from '../../umumiy/kontekst/KompaniyaKontekst';
import { usePulZarar } from '../../api/t2-pul-va-zarar';
import { zararHisobla, type ObyektNatija, type Trend, type ZararNatija } from '../../lib/pul-va-zarar/zarar';
import type { IerarxiyaManba } from '../../lib/obyekt-ierarxiya';
import { obyektOylari, obyektSharsharasi } from '../../lib/vizual/modellar';
import { ishorali, qisqaSom } from '../../lib/vizual/matn';
import { Natija, Ochilma, OyUstunlari, Sharshara, shkala, Ustun, type Shkala } from '../vizual/Chizma';
import { GuruhliRoyxat } from '../vizual/GuruhliRoyxat';
import { useJoylashuv } from '../vizual/hooklar';
import { KorinishHolati } from './Holat';

const Pul = ({ v }: { v: number | null }) => (v == null ? <>—</> : <>{v > 0 ? '+' : v < 0 ? '−' : ''}<FmtN val={Math.abs(v)} /></>);
const RANGLI = (v: number | null) => (v == null || v === 0 ? undefined : { color: v < 0 ? 'var(--danger)' : 'var(--ok)' });

function TrendQatori({ x }: { x: Trend }) {
  const matn = { yomon: t('Oxirgi 3 oyda yomonlashdi'), yaxshi: t('Oxirgi 3 oyda yaxshilandi'), birxil: t('Oxirgi 3 oyda o‘zgarmadi'), yangi: t('Oldingi 3 oyda ish bo‘lmagan, solishtirib bo‘lmaydi'), toxtagan: t('Oxirgi 3 oyda F-2 ham, xarajat ham yo‘q'), nomalum: t('Yo‘nalishi noma’lum: oylik ma’lumot to‘liq emas') }[x.holat];
  const Ikon = x.holat === 'yomon' ? TrendingDown : x.holat === 'yaxshi' ? TrendingUp : Minus;
  return (
    <p className={`flex flex-wrap items-center gap-x-1.5 text-[12.5px] ${x.holat === 'yomon' ? 'text-danger' : x.holat === 'yaxshi' ? 'text-ok' : 'text-text-mute'}`} data-testid="zarar-trend">
      <Ikon size={14} aria-hidden="true" />{matn}{x.oxirgi != null && x.oldingi != null && x.holat !== 'yangi' && x.holat !== 'toxtagan' && <span className="text-text-mute">({ishorali(x.oldingi)} → {ishorali(x.oxirgi)})</span>}
    </p>
  );
}

/** Aniq raqamlar: faqat so'ralganda ochiladi. */
function Hisob({ o }: { o: ObyektNatija }) {
  return (
    <Ochilma className="rounded-lg border border-border px-3" bosh={<span className="text-[13px] font-medium">{t('Hisobini ko‘rish')}</span>}>
      {o.holat === 'zarar' && o.sabablar.length > 0 && (
        <ol className="m-0 list-none divide-y divide-border border-y border-border p-0" data-testid="zarar-sabablar">
          {o.sabablar.map((s, i) => (
            <li key={s.id}><Link to={s.yol} className="flex min-h-[44px] items-center justify-between gap-3 py-1.5 text-[13px] hover:underline">
              <span className="min-w-0">{i + 1}. {s.nom}{s.izoh && <span className="block text-[11.5px] text-text-mute">{s.izoh}</span>}</span><span className="shrink-0"><FmtN val={s.summa} /></span></Link></li>
          ))}
        </ol>
      )}
      <dl className="m-0 grid grid-cols-[1fr_auto] gap-x-3 gap-y-1 pb-3 text-[12.5px]" data-testid="zarar-hisob">
        <dt>{t('Smeta (butun obyekt, ustamali)')}</dt><dd className="m-0 text-right"><FmtN val={o.smeta} /></dd>
        <dt>{t('Tasdiqlangan F-2 (ustamali)')}</dt><dd className="m-0 text-right"><FmtN val={o.f2} /></dd>
        <dt>{t('Haqiqiy xarajat')}</dt><dd className="m-0 text-right"><FmtN val={o.xarajat} /></dd>
        <dt className="font-semibold">{t('Natija')}</dt><dd className="m-0 text-right font-semibold" style={RANGLI(o.foyda)}><Pul v={o.foyda} /></dd>
        {o.hujjatsiz != null && o.hujjatsiz > 0 && <><dt>{t('Bajarilgan ishning hammasi F-2 qilinsa')}</dt><dd className="m-0 text-right" style={RANGLI(o.hammasiHujjatlansa)}><Pul v={o.hammasiHujjatlansa} /></dd></>}
        {o.ustama != null && <><dt>{t('Shu ishning ustamasi (xarajatni qoplaydi)')}</dt><dd className="m-0 text-right"><Pul v={o.ustama} /></dd></>}
        {o.tejamlar.map((s) => <div key={s.id} className="contents"><dt>{t('Tejaldi')}: {s.qisqa}</dt><dd className="m-0 text-right text-ok"><FmtN val={Math.abs(s.summa)} /></dd></div>)}
      </dl>
    </Ochilma>
  );
}

function ObyektKarta({ o, ochiq, sh }: { o: ObyektNatija; ochiq: boolean; sh: Shkala }) {
  const batafsil = o.holat !== 'nomalum', sharshara = obyektSharsharasi(o);
  return (
    <div className="pb-2">
      <Ochilma testId={`zarar-${o.id}`} ochiq={ochiq} bosh={<>
        <div className="flex items-start justify-between gap-3"><h3 className="min-w-0 break-words text-[15px] font-semibold">{o.nom}</h3><Natija v={o.foyda} className="shrink-0 text-right text-[17px]" /></div>
        <div className="mt-1.5"><Ustun gacha={o.foyda} rang={o.holat === 'zarar' ? 'yomon' : 'yaxshi'} sh={sh} /></div>
        {!batafsil && <p className="mt-1 text-[12.5px] text-text-dim">{o.xulosa}</p>}
      </>}>
        {batafsil && <p className="text-[13.5px]">{o.xulosa}</p>}
        {sharshara && <Sharshara m={sharshara} testId="zarar-sharshara" />}
        {o.amal && o.holat !== 'foyda' && <div><Link className="fz-btn fz-btn--sm" to={o.amal.yol}>{o.amal.nom}<ArrowRight aria-hidden="true" /></Link></div>}
        {batafsil && <div className="flex flex-col gap-2"><p className="text-[12.5px] font-medium">{t('Oylar bo‘yicha: F-2 minus xarajat')}</p><OyUstunlari m={obyektOylari(o)} /><TrendQatori x={o.trend} /></div>}
        {batafsil && <Hisob o={o} />}
      </Ochilma>
    </div>
  );
}

export function ZararTanasi({ n, boshlanmagan = 0, sana, joy }: { n: ZararNatija; boshlanmagan?: number; sana?: string; joy?: IerarxiyaManba | null }) {
  const sh = shkala(n.obyektlar.map((o) => o.foyda)), birinchi = n.obyektlar[0];
  return (
    <div className="h-full overflow-y-auto p-3 md:p-6" data-testid="obyekt-zarar">
      <div className="mx-auto max-w-[900px]">
        <section className="fz-panel mb-4" data-testid="zarar-xulosa">
          <h2 className="text-[20px] font-bold leading-snug md:text-[24px]">{n.bosh}</h2>
          {n.ikkinchi && <p className="text-[14px]">{n.ikkinchi}</p>}
        </section>
        <GuruhliRoyxat xs={n.obyektlar} manba={joy} xotira="zarar" qator={(o) => <ObyektKarta o={o} sh={sh} ochiq={o === birinchi && o.holat === 'zarar'} />} />
        <p className="mt-4 text-[11.5px] text-text-mute">{t('Natija = tasdiqlangan F-2 (ustamali) minus haqiqiy xarajat. Hamma summa QQS siz.')}
          {boshlanmagan > 0 ? ` ${t('{n} ta obyekt hali boshlanmagan.', { n: boshlanmagan })}` : ''}{sana ? ` ${t('Hisoblangan')}: ${sana}` : ''}</p>
      </div>
    </div>
  );
}

export default function ObyektZarar() {
  const kid = useKompaniya().joriy?.id ?? null;
  const q = usePulZarar(kid); const joy = useJoylashuv(kid);
  const n = useMemo(() => (q.data ? zararHisobla(q.data, qisqaSom) : null), [q.data]);
  if (!n) return <KorinishHolati kompaniyaYoq={kid == null} yuklanmoqda={q.isPending} xato={q.error} qayta={() => void q.refetch()} />;
  return <ZararTanasi n={n} joy={joy} boshlanmagan={q.data?.boshlanmagan_soni} sana={q.data?.generated_at?.slice(0, 10)} />;
}
