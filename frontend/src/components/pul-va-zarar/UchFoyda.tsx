/** «Uch foyda: nega farq qiladi» — xulosa, omborda turgan material, so'ng har obyekt: uch raqam yonma-yon va farqning har qatori (docs/BUX_1C_DAN_KUCHLI.md). */
import { useMemo, useState } from 'react';
import { Link } from 'react-router-dom';
import { ChevronDown, Package } from 'lucide-react';
import { t } from '../../i18n/til';
import { FmtN } from '../../lib/format';
import { useKompaniya } from '../../umumiy/kontekst/KompaniyaKontekst';
import { useUchFoyda } from '../../api/t2-bux-kuchli';
import { kopriqYopildi, uchFoydaHisobla, type FarqQator, type OmborXom, type Raqam, type Son, type UchFoydaNatija, type UchFoydaXom, type UchObyekt } from '../../lib/bux-kuchli/uch-foyda';
import { KorinishHolati } from './Holat';

const Pul = ({ v }: { v: Son }) => (v == null ? <>—</> : <>{v > 0 ? '+' : v < 0 ? '−' : ''}<FmtN val={Math.abs(v)} /></>);
const RANGLI = (v: Son) => (v == null || v === 0 ? undefined : { color: v < 0 ? 'var(--danger)' : 'var(--ok)' });
const sanaMatni = (s: string) => s.slice(0, 10).split('-').reverse().join('.');

function RaqamKatak({ r, n }: { r: Raqam; n: number }) {
  return (
    <div className="min-w-0 rounded-lg border border-border p-3" data-testid={`raqam-${n}`}>
      <p className="text-[12px] font-medium text-text-dim">{n}. {r.nom}</p>
      <p className="break-words text-[19px] font-bold leading-tight" style={RANGLI(r.foyda)}><Pul v={r.foyda} /></p>
      <p className="mt-1 text-[11.5px] text-text-mute">{r.sabab ? t('Noma’lum: {sabab}.', { sabab: r.sabab }) : r.izoh}</p>
    </div>
  );
}

function Koprik({ bosh, oxir, farq, qatorlar, testid }: { bosh: Raqam; oxir: Raqam; farq: Son; qatorlar: FarqQator[] | null; testid: string }) {
  if (!qatorlar) return <p className="text-[12.5px] text-text-mute">{t('«{a}» va «{b}» solishtirilmadi: biri noma’lum.', { a: bosh.nom, b: oxir.nom })}</p>;
  if (!qatorlar.length) return <p className="text-[12.5px] text-text-mute">{t('«{a}» va «{b}» bir xil.', { a: bosh.nom, b: oxir.nom })}</p>;
  return (
    <div data-testid={testid}>
      <p className="flex justify-between gap-3 text-[13px] font-semibold"><span>{bosh.nom}</span><span className="shrink-0"><Pul v={bosh.foyda} /></span></p>
      <ul className="divide-y divide-border border-y border-border">
        {qatorlar.map((q) => {
          const ichi = <><span className="min-w-0">{q.nom}<span className="block text-[11.5px] text-text-mute">{q.izoh}</span></span><span className="shrink-0 font-medium"><Pul v={q.summa} /></span></>;
          return <li key={q.id} data-testid={`farq-${q.id}`}>{q.yol
            ? <Link to={q.yol} className="flex min-h-[44px] items-center justify-between gap-3 py-1.5 text-[13px] hover:underline">{ichi}</Link>
            : <span className="flex min-h-[44px] items-center justify-between gap-3 py-1.5 text-[13px]">{ichi}</span>}</li>;
        })}
      </ul>
      <p className="flex justify-between gap-3 text-[13px] font-semibold"><span>{oxir.nom}</span><span className="shrink-0"><Pul v={oxir.foyda} /></span></p>
      {!kopriqYopildi(farq, qatorlar) && <p role="alert" className="text-[12.5px] text-danger">{t('Farq to‘liq tushuntirilmadi. Bu hisob xatosi, xabar bering.')}</p>}
    </div>
  );
}

function OmborQatori({ o }: { o: OmborXom }) {
  const bor = o.summa > 0 || o.narxsiz_soni > 0 || o.kochgan_summa > 0 || o.kelgan_soni > 0 || o.manfiy_soni > 0;
  if (!bor) return <p className="text-[12.5px] text-text-mute">{t('Omborda ishlatilmagan material yo‘q.')}</p>;
  return (
    <div className="rounded-lg bg-[var(--surface-2)] p-3 text-[13px]" data-testid="ombor-qatori">
      <p className="flex flex-wrap items-baseline justify-between gap-x-3"><span className="inline-flex items-center gap-1.5 font-medium"><Package size={15} aria-hidden="true" />{t('Omborda turgan material (haqiqiy narxda)')}</span><b><FmtN val={o.summa} /></b></p>
      <p className="text-[11.5px] text-text-mute">
        {[o.top.length ? o.top.slice(0, 3).map((m) => m.nomi).join(', ') : null, o.dan ? t('eng eskisi {sana} dan beri', { sana: sanaMatni(o.dan) }) : null].filter(Boolean).join(' · ')}
      </p>
      {o.narxsiz_soni > 0 && <p className="text-[12px] text-warn">{t('{n} ta materialning narxi yo‘q: summaga kirmagan.', { n: o.narxsiz_soni })}</p>}
      {o.kochgan_summa > 0 && <p className="text-[12px]">{t('Boshqa obyektga ko‘chirilgan, xarajati shu yerda')}: <b><FmtN val={o.kochgan_summa} /></b></p>}
      {o.kelgan_soni > 0 && <p className="text-[12px]">{t('Boshqa obyektdan kelgan {n} ta material turibdi. Xarajati beruvchi obyektda.', { n: o.kelgan_soni })}</p>}
      {o.manfiy_soni > 0 && <p className="text-[12px] text-warn">{t('{n} ta material kirimidan ko‘p chiqqan: ombor yozuvini tekshiring.', { n: o.manfiy_soni })}</p>}
    </div>
  );
}

function ObyektKarta({ o, ochiqBosh }: { o: UchObyekt; ochiqBosh: boolean }) {
  const [ochiq, setOchiq] = useState(ochiqBosh);
  const bor = o.qatorlar12 != null || o.qatorlar23 != null;
  return (
    <li className="fz-panel" data-testid={`uch-${o.id}`}>
      <div><h3 className="break-words text-[15px] font-semibold">{o.nom}</h3><p className="text-[13px]">{o.xulosa}</p></div>
      <div className="grid gap-2 md:grid-cols-3"><RaqamKatak n={1} r={o.rahbar} /><RaqamKatak n={2} r={o.sahifa} /><RaqamKatak n={3} r={o.daftar} /></div>
      <OmborQatori o={o.ombor} />
      {bor && <button type="button" className="fz-btn fz-btn--ghost fz-btn--sm min-h-[44px] self-start" aria-expanded={ochiq} onClick={() => setOchiq(!ochiq)}>{t('Nega farq qiladi')}<ChevronDown aria-hidden="true" style={{ transform: ochiq ? 'rotate(180deg)' : undefined }} /></button>}
      {bor && ochiq && (
        <div className="grid gap-x-10 gap-y-5 md:grid-cols-2">
          <Koprik testid="koprik-12" bosh={o.rahbar} oxir={o.sahifa} farq={o.farq12} qatorlar={o.qatorlar12} />
          <Koprik testid="koprik-23" bosh={o.sahifa} oxir={o.daftar} farq={o.farq23} qatorlar={o.qatorlar23} />
        </div>
      )}
    </li>
  );
}

export function UchFoydaTanasi({ n, xom }: { n: UchFoydaNatija; xom: UchFoydaXom }) {
  const m = xom.ombor;
  return (
    <div className="h-full overflow-y-auto p-3 md:p-6" data-testid="uch-foyda">
      <div className="mx-auto max-w-[1100px]">
        <section className="fz-panel mb-4" data-testid="uch-xulosa">
          <h2 className="text-[20px] font-bold leading-snug md:text-[24px]">{n.bosh}</h2>
          {n.ikkinchi && <p className="text-[14px]">{n.ikkinchi}</p>}
          {n.omborMatni && <p className="text-[14px]">{n.omborMatni}{m.markaziy && m.markaziy.summa > 0 && <> {t('Shundan markaziy omborda')}: <FmtN val={m.markaziy.summa} />.</>}{m.narxsiz_soni > 0 && <span className="text-warn"> {t('{n} ta materialning narxi yo‘q: summaga kirmagan.', { n: m.narxsiz_soni })}</span>}</p>}
          <p className="text-[12.5px] text-text-mute">{t('Har bir raqam boshqa narsani o‘lchaydi. Qaysi biri asosiy bo‘lishi hali tanlanmagan.')}</p>
        </section>
        <ul className="grid gap-3">{n.obyektlar.map((o, i) => <ObyektKarta key={o.id} o={o} ochiqBosh={i === 0} />)}</ul>
        <p className="mt-4 text-[11.5px] text-text-mute">{t('Hamma summa QQS siz. Chiziqcha (—) noma’lum degani, nol emas.')}
          {n.solishtirilmaganSoni > 0 ? ` ${t('{n} ta obyektni solishtirib bo‘lmadi.', { n: n.solishtirilmaganSoni })}` : ''}{xom.generated_at ? ` ${t('Hisoblangan')}: ${xom.generated_at.slice(0, 10)}` : ''}</p>
      </div>
    </div>
  );
}

export default function UchFoyda() {
  const kid = useKompaniya().joriy?.id ?? null;
  const q = useUchFoyda(kid);
  const n = useMemo(() => (q.data ? uchFoydaHisobla(q.data) : null), [q.data]);
  if (!n || !q.data) return <KorinishHolati kompaniyaYoq={kid == null} yuklanmoqda={q.isPending} xato={q.error} qayta={() => void q.refetch()} />;
  return <UchFoydaTanasi n={n} xom={q.data} />;
}
