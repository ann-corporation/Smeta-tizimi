/** «Uch foyda: nega farq qiladi» — xulosa, omborda turgan material, so'ng har obyekt: uch ustun, bosilganda biridan ikkinchisiga o'tish (sharshara) (docs/BUX_1C_DAN_KUCHLI.md). */
import { useMemo } from 'react';
import { Package } from 'lucide-react';
import { t } from '../../i18n/til';
import { FmtN } from '../../lib/format';
import { useKompaniya } from '../../umumiy/kontekst/KompaniyaKontekst';
import { useUchFoyda } from '../../api/t2-bux-kuchli';
import { kopriqYopildi, uchFoydaHisobla, type OmborXom, type Son, type UchFoydaNatija, type UchFoydaXom, type UchObyekt } from '../../lib/bux-kuchli/uch-foyda';
import type { IerarxiyaManba } from '../../lib/obyekt-ierarxiya';
import { uchFoydaModeli } from '../../lib/vizual/modellar';
import { qisqaSom } from '../../lib/vizual/matn';
import { Natija, Ochilma, Sharshara, shkala, Ustun, type Shkala } from '../vizual/Chizma';
import { GuruhliRoyxat } from '../vizual/GuruhliRoyxat';
import { useJoylashuv } from '../vizual/hooklar';
import { KorinishHolati } from './Holat';

const Pul = ({ v }: { v: Son }) => (v == null ? <>—</> : <>{v > 0 ? '+' : v < 0 ? '−' : ''}<FmtN val={Math.abs(v)} /></>);
const RANGLI = (v: Son) => (v == null || v === 0 ? undefined : { color: v < 0 ? 'var(--danger)' : 'var(--ok)' });
const sanaMatni = (s: string) => s.slice(0, 10).split('-').reverse().join('.');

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

/** Har raqam va har farq nimani anglatishi — matn, faqat so'ralganda. */
function Izohi({ o }: { o: UchObyekt }) {
  const qator = (kalit: string, nom: string, izoh: string, v: Son) => (
    <div key={kalit} className="grid grid-cols-[minmax(0,1fr)_auto] gap-x-3 border-t border-border py-1.5"><dt>{nom}<span className="block text-[11.5px] text-text-mute">{izoh}</span></dt><dd className="m-0 text-right" style={RANGLI(v)}><Pul v={v} /></dd></div>
  );
  return (
    <Ochilma className="rounded-lg border border-border px-3" bosh={<span className="text-[13px] font-medium">{t('Nega farq qiladi')}</span>}>
      <dl className="m-0 text-[12.5px]">
        {[o.rahbar, o.sahifa, o.daftar].map((r) => qator(r.nom, r.nom, r.izoh, r.foyda))}
        {[...(o.qatorlar12 ?? []), ...(o.qatorlar23 ?? [])].map((q) => qator(q.id, q.nom, q.izoh, q.summa))}
      </dl>
    </Ochilma>
  );
}

function ObyektKarta({ o, ochiq, sh }: { o: UchObyekt; ochiq: boolean; sh: Shkala }) {
  const xato = !kopriqYopildi(o.farq12, o.qatorlar12) || !kopriqYopildi(o.farq23, o.qatorlar23);
  const uch = [o.rahbar, o.sahifa, o.daftar];
  return (
    <div className="pb-2">
      <Ochilma testId={`uch-${o.id}`} ochiq={ochiq} bosh={<>
        <h3 className="break-words text-[15px] font-semibold">{o.nom}</h3>
        <div className="mt-1.5 flex flex-col gap-1 group-open/och:hidden">
          {uch.map((r, i) => (
            <div key={r.nom} className="grid grid-cols-[1rem_minmax(0,1fr)_7rem] items-center gap-2 text-[12.5px]"><span className="text-text-mute">{i + 1}</span><Ustun gacha={r.foyda} rang={(r.foyda ?? 0) < 0 ? 'yomon' : 'yaxshi'} sh={sh} balandlik={10} /><Natija v={r.foyda} className="text-right" /></div>
          ))}
        </div>
        <p className="mt-1 text-[12.5px] text-text-dim">{o.xulosa}</p>
      </>}>
        <Sharshara m={uchFoydaModeli(o)} testId="uch-sharshara" />
        {uch.filter((r) => r.sabab).map((r) => <p key={r.nom} className="text-[12.5px] text-text-mute">{r.nom}. {t('Noma’lum: {sabab}.', { sabab: r.sabab as string })}</p>)}
        {xato && <p role="alert" className="text-[12.5px] text-danger">{t('Farq to‘liq tushuntirilmadi. Bu hisob xatosi, xabar bering.')}</p>}
        <OmborQatori o={o.ombor} />
        <Izohi o={o} />
      </Ochilma>
    </div>
  );
}

export function UchFoydaTanasi({ n, xom, joy }: { n: UchFoydaNatija; xom: UchFoydaXom; joy?: IerarxiyaManba | null }) {
  const m = xom.ombor, sh = shkala(n.obyektlar.flatMap((o) => [o.rahbar.foyda, o.sahifa.foyda, o.daftar.foyda])), birinchi = n.obyektlar[0];
  return (
    <div className="h-full overflow-y-auto p-3 md:p-6" data-testid="uch-foyda">
      <div className="mx-auto max-w-[900px]">
        <section className="fz-panel mb-4" data-testid="uch-xulosa">
          <h2 className="text-[20px] font-bold leading-snug md:text-[24px]">{n.bosh}</h2>
          {n.ikkinchi && <p className="text-[14px]">{n.ikkinchi}</p>}
          {n.omborMatni && <p className="text-[14px]">{n.omborMatni}{m.markaziy && m.markaziy.summa > 0 && <> {t('Shundan markaziy omborda')}: {qisqaSom(m.markaziy.summa)}.</>}{m.narxsiz_soni > 0 && <span className="text-warn"> {t('{n} ta materialning narxi yo‘q: summaga kirmagan.', { n: m.narxsiz_soni })}</span>}</p>}
          <p className="text-[12.5px] text-text-mute">1. {t('Rahbar paneli')} · 2. {t('«Foyda / zarar» sahifasi')} · 3. {t('Buxgalteriya: obyekt foydasi')}. {t('Har bir raqam boshqa narsani o‘lchaydi. Qaysi biri asosiy bo‘lishi hali tanlanmagan.')}</p>
        </section>
        <GuruhliRoyxat xs={n.obyektlar} manba={joy} xotira="uch-foyda" qator={(o) => <ObyektKarta o={o} sh={sh} ochiq={o === birinchi} />} />
        <p className="mt-4 text-[11.5px] text-text-mute">{t('Hamma summa QQS siz. Chiziqcha (—) noma’lum degani, nol emas.')}
          {n.solishtirilmaganSoni > 0 ? ` ${t('{n} ta obyektni solishtirib bo‘lmadi.', { n: n.solishtirilmaganSoni })}` : ''}{xom.generated_at ? ` ${t('Hisoblangan')}: ${xom.generated_at.slice(0, 10)}` : ''}</p>
      </div>
    </div>
  );
}

export default function UchFoyda() {
  const kid = useKompaniya().joriy?.id ?? null;
  const q = useUchFoyda(kid); const joy = useJoylashuv(kid);
  const n = useMemo(() => (q.data ? uchFoydaHisobla(q.data, qisqaSom) : null), [q.data]);
  if (!n || !q.data) return <KorinishHolati kompaniyaYoq={kid == null} yuklanmoqda={q.isPending} xato={q.error} qayta={() => void q.refetch()} />;
  return <UchFoydaTanasi n={n} xom={q.data} joy={joy} />;
}
