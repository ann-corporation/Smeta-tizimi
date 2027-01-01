/** «Pul qayerda qotgan» — avval xulosa va bitta tasma, keyin besh joy: bosilganda aniq summa, eng kattalari va bitta ish (docs/PUL_VA_ZARAR.md). */
import { useMemo, type ReactNode } from 'react';
import { Link } from 'react-router-dom';
import { ArrowRight } from 'lucide-react';
import { t } from '../../i18n/til';
import { FmtN } from '../../lib/format';
import { bugunToshkent } from '../../lib/aosr-sana';
import { useKompaniya } from '../../umumiy/kontekst/KompaniyaKontekst';
import { usePulQotgan } from '../../api/t2-pul-va-zarar';
import { qotganHisobla, type Joy, type QotganNatija } from '../../lib/pul-va-zarar/qotgan';
import { JOY_RANG, qotganModeli } from '../../lib/vizual/modellar';
import { qisqa, qisqaSom } from '../../lib/vizual/matn';
import { Belgi, Izohlar, Ochilma, shkala, UlushTasma, Ustun, type Shkala } from '../vizual/Chizma';
import { KorinishHolati } from './Holat';
import Kopik from './Kopik';

const kunMatni = (k: number | null) => (k == null ? null : k === 0 ? t('bugundan') : t('{n} kundan beri', { n: k }));

/** Bir joy: ko'rinib turgani — nom, qisqa summa, yoshi va ustun; bosilganda — aniq summa va eng kattalari. */
function JoyQatori({ j, sh, nega }: { j: Joy; sh: Shkala | null; nega?: string }) {
  const bosh = j.soni === 0 && j.izohlar.length === 0;
  const faqatQqs = j.summa == null && j.qqsBilan != null && j.qqsBilan > 0;
  const v = faqatQqs ? j.qqsBilan : j.summa;
  const nom = <h3 className="flex min-w-0 items-center gap-1.5 text-[14px] font-semibold"><Belgi rang={JOY_RANG[j.id]} nomalum={!bosh && v == null} /><span className="min-w-0 break-words">{j.nom}</span></h3>;
  if (bosh) return <section className="fz-panel" data-testid={`qotgan-${j.id}`}><div className="flex items-center justify-between gap-3">{nom}<span className={`shrink-0 text-[13px] ${nega ? 'text-warn' : 'text-ok'}`}>{nega ? t('Tekshirib bo‘lmadi') : t('Yo‘q')}</span></div>{nega && <p className="text-[12px] text-warn">{nega}</p>}</section>;
  return (
    <Ochilma testId={`qotgan-${j.id}`} bosh={<>
      <div className="flex items-start justify-between gap-3">{nom}
        <span className="shrink-0 text-right"><b className="text-[16px] tabular-nums">{v == null ? t('noma’lum') : qisqa(v)}</b>{faqatQqs && <span className="block text-[11px] text-text-mute">{t('QQS bilan')}</span>}</span></div>
      {(sh || v == null) && <div className="mt-1.5"><Ustun gacha={v} rang={JOY_RANG[j.id]} sh={sh ?? { min: 0, max: 1 }} /></div>}
      {j.soni > 0 && kunMatni(j.kun) && <p className="mt-1 text-[12px] text-warn">{t('eng eskisi {kun}', { kun: kunMatni(j.kun) as string })}</p>}
    </>}>
      <div>
        <p className="text-[12px] text-text-mute">{j.savol}</p>
        <p className="text-[15px] font-semibold" data-testid={`qotgan-${j.id}-summa`}><FmtN val={v} /></p>
        <p className="text-[11px] text-text-mute">
          {faqatQqs ? t('QQS bilan') : j.ustamasiz != null ? t('ustamali, QQS siz') : t('QQS siz')}
          {j.ustamasiz != null && j.summa != null && <> · {t('ustamasiz')} <FmtN val={j.ustamasiz} /></>}
          {!faqatQqs && j.qqsBilan != null && <> · {t('QQS bilan')} <FmtN val={j.qqsBilan} /></>}
        </p>
      </div>
      {j.malumot && <p className="text-[12px] text-text-dim" data-testid={`qotgan-${j.id}-malumot`}>{j.malumot}</p>}
      {j.top.length > 0 && (
        <ul className="divide-y divide-border border-t border-border">
          {j.top.map((q) => (
            <li key={q.kalit}>
              <Link to={q.yol} className="flex min-h-[44px] items-center justify-between gap-3 py-1.5 text-[13px] hover:underline">
                <span className="min-w-0"><span className="block break-words">{q.nom}</span>
                  {(q.izoh || q.kun != null) && <span className="block text-[11.5px] text-text-mute">{[q.izoh, kunMatni(q.kun)].filter(Boolean).join(' · ')}</span>}</span>
                <span className="shrink-0 text-right"><FmtN val={q.summa ?? q.qqsBilan} />
                  {q.summa == null && q.qqsBilan != null && <span className="block text-[10.5px] text-text-mute">{t('QQS bilan')}</span>}</span>
              </Link>
            </li>
          ))}
        </ul>
      )}
      {j.izohlar.map((i) => <p key={i} className="text-[12px] text-warn">{i}</p>)}
      {j.soni > 0 && <div><Link className="fz-btn fz-btn--sm" to={j.yol}>{j.amal}<ArrowRight aria-hidden="true" /></Link></div>}
    </Ochilma>
  );
}

export function QotganTanasi({ n, sana, kopik }: { n: QotganNatija; sana?: string; kopik?: ReactNode }) {
  const m = qotganModeli(n), sh = shkala(m.qismlar.map((x) => x.qiymat));
  return (
    <div className="h-full overflow-y-auto p-3 md:p-6" data-testid="pul-qotgan">
      <div className="mx-auto max-w-[900px]">
        <section className="fz-panel mb-4" data-testid="qotgan-xulosa">
          <h2 className="text-[20px] font-bold leading-snug md:text-[24px]">{n.bosh}</h2>
          <UlushTasma m={m} balandlik={44} />
          <Izohlar qismlar={m.qismlar} nomalumBor={m.nomalumBor} />
          {n.ikkinchi && <p className="text-[14px]">{n.ikkinchi}</p>}
          {n.ogoh && <p className="text-[12.5px] text-warn" data-testid="qotgan-ogoh">{n.ogoh}</p>}
          {n.birinchi && <div className="flex flex-wrap items-center gap-2 text-[13px]"><span>{t('Birinchi ish: {nom}', { nom: n.birinchi.matn })}</span>
            <Link className="fz-btn fz-btn--primary fz-btn--sm" to={n.birinchi.yol}>{n.birinchi.amal}<ArrowRight aria-hidden="true" /></Link></div>}
        </section>
        {kopik}
        <h2 className="mb-2 text-[13px] font-semibold">{t('Buyurtmachidan olinmagan')}</h2>
        <div className="mb-5 grid gap-2">{n.joylar.slice(0, 3).map((j) => <JoyQatori key={j.id} j={j} sh={sh}
            nega={j.id === 'tolanmagan' && (n.joylar[1]?.soni ?? 0) > 0 ? t('F-3 berilmagan aktlar bor: bu pul bo‘yicha qarz hali yozilmagan.') : undefined} />)}</div>
        <h2 className="mb-2 text-[13px] font-semibold">{t('O‘zimiz bog‘lab qo‘ygan pul')}</h2>
        <div className="grid gap-2">{n.joylar.slice(3).map((j) => <JoyQatori key={j.id} j={j} sh={null} />)}</div>
        <p className="mt-4 text-[11.5px] text-text-mute">{t('Buyurtmachidan olinmagan')}: <FmtN val={n.buyurtmachida} /> ({t('QQS siz')}). {t('Olinmagan pul sotuv narxida, ombor va avans xarajat narxida turadi, shuning uchun ikkalasi qo‘shilmaydi.')}{sana ? ` ${t('Hisoblangan')}: ${sana}` : ''}</p>
      </div>
    </div>
  );
}

export default function PulQotgan() {
  const kid = useKompaniya().joriy?.id ?? null;
  const q = usePulQotgan(kid);
  const n = useMemo(() => (q.data ? qotganHisobla(q.data, bugunToshkent(), qisqaSom) : null), [q.data]);
  if (!n) return <KorinishHolati kompaniyaYoq={kid == null} yuklanmoqda={q.isPending} xato={q.error} qayta={() => void q.refetch()} />;
  return <QotganTanasi n={n} sana={q.data?.generated_at?.slice(0, 10)} kopik={<Kopik n={n} kid={kid} />} />;
}
