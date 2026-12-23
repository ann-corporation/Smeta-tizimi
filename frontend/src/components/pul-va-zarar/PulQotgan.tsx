/** «Pul qayerda qotgan» — avval xulosa, keyin besh joy: summa, yoshi, eng kattalari va bitta ish (docs/PUL_VA_ZARAR.md). */
import { useMemo } from 'react';
import { Link } from 'react-router-dom';
import { ArrowRight } from 'lucide-react';
import { t } from '../../i18n/til';
import { FmtN } from '../../lib/format';
import { bugunToshkent } from '../../lib/aosr-sana';
import { useKompaniya } from '../../umumiy/kontekst/KompaniyaKontekst';
import { usePulQotgan } from '../../api/t2-pul-va-zarar';
import { qotganHisobla, type Joy, type QotganNatija } from '../../lib/pul-va-zarar/qotgan';
import { KorinishHolati } from './Holat';

const kunMatni = (k: number | null) => (k == null ? null : k === 0 ? t('bugundan') : t('{n} kundan beri', { n: k }));

function JoyKarta({ j, raqam }: { j: Joy; raqam: number }) {
  const bosh = j.soni === 0 && j.izohlar.length === 0;
  const faqatQqs = j.summa == null && j.qqsBilan != null && j.qqsBilan > 0;
  return (
    <section className="fz-panel" data-testid={`qotgan-${j.id}`}>
      <div className="flex flex-col gap-2">
        <div>
          <h3 className="text-[14px] font-semibold">{raqam}. {j.nom}</h3>
          <p className="text-[12px] text-text-mute">{j.savol}</p>
        </div>
        <div>
          {bosh ? <p className="text-[14px] text-ok">{t('Yo‘q')}</p> : (<>
            <p className="text-[20px] font-bold leading-tight" data-testid={`qotgan-${j.id}-summa`}><FmtN val={faqatQqs ? j.qqsBilan : j.summa} /></p>
            <p className="text-[11px] text-text-mute">
              {faqatQqs ? t('QQS bilan') : j.ustamasiz != null ? t('ustamali, QQS siz') : t('QQS siz')}
              {j.ustamasiz != null && j.summa != null && <> · {t('ustamasiz')} <FmtN val={j.ustamasiz} /></>}
              {!faqatQqs && j.qqsBilan != null && <> · {t('QQS bilan')} <FmtN val={j.qqsBilan} /></>}
            </p>
            {j.soni > 0 && kunMatni(j.kun) && <p className="text-[12px] text-warn">{t('eng eskisi {kun}', { kun: kunMatni(j.kun) as string })}</p>}
          </>)}
        </div>
      </div>
      {j.top.length > 0 && (
        <ul className="divide-y divide-border border-t border-border">
          {j.top.map((q) => (
            <li key={q.kalit}>
              <Link to={q.yol} className="flex min-h-[44px] items-center justify-between gap-3 py-1.5 text-[13px] hover:underline">
                <span className="min-w-0"><span className="block break-words">{q.nom}</span>
                  {(q.izoh || q.kun != null) && <span className="block text-[11.5px] text-text-mute">{[q.izoh, kunMatni(q.kun)].filter(Boolean).join(' · ')}</span>}</span>
                <span className="shrink-0 text-right"><FmtN val={q.summa ?? (faqatQqs || q.summa == null ? q.qqsBilan : null)} />
                  {q.summa == null && q.qqsBilan != null && <span className="block text-[10.5px] text-text-mute">{t('QQS bilan')}</span>}</span>
              </Link>
            </li>
          ))}
        </ul>
      )}
      {j.izohlar.map((i) => <p key={i} className="text-[12px] text-warn">{i}</p>)}
      {j.soni > 0 && <div><Link className="fz-btn fz-btn--sm" to={j.yol}>{j.amal}<ArrowRight aria-hidden="true" /></Link></div>}
    </section>
  );
}

export function QotganTanasi({ n, sana }: { n: QotganNatija; sana?: string }) {
  return (
    <div className="h-full overflow-y-auto p-3 md:p-6" data-testid="pul-qotgan">
      <div className="mx-auto max-w-[1100px]">
        <section className="fz-panel mb-4" data-testid="qotgan-xulosa">
          <h2 className="text-[20px] font-bold leading-snug md:text-[24px]">{n.bosh}</h2>
          {n.ikkinchi && <p className="text-[14px]">{n.ikkinchi}</p>}
          {n.ogoh && <p className="text-[12.5px] text-warn" data-testid="qotgan-ogoh">{n.ogoh}</p>}
          {n.birinchi && <div className="flex flex-wrap items-center gap-2 text-[13px]"><span>{t('Birinchi ish: {nom}', { nom: n.birinchi.matn })}</span>
            <Link className="fz-btn fz-btn--primary fz-btn--sm" to={n.birinchi.yol}>{n.birinchi.amal}<ArrowRight aria-hidden="true" /></Link></div>}
        </section>
        <h2 className="mb-2 flex flex-wrap items-baseline justify-between gap-2 text-[13px] font-semibold">{t('Buyurtmachidan olinmagan')}<span><FmtN val={n.buyurtmachida} /> <span className="text-[11px] font-normal text-text-mute">{t('QQS siz')}</span></span></h2>
        <div className="mb-5 grid gap-3 lg:grid-cols-3">{n.joylar.slice(0, 3).map((j, i) => <JoyKarta key={j.id} j={j} raqam={i + 1} />)}</div>
        <h2 className="mb-2 text-[13px] font-semibold">{t('O‘zimiz bog‘lab qo‘ygan pul')}</h2>
        <div className="grid gap-3 lg:grid-cols-2">{n.joylar.slice(3).map((j, i) => <JoyKarta key={j.id} j={j} raqam={i + 4} />)}</div>
        <p className="mt-4 text-[11.5px] text-text-mute">{t('Olinmagan pul sotuv narxida, ombor va avans xarajat narxida turadi, shuning uchun ikkalasi qo‘shilmaydi.')}{sana ? ` ${t('Hisoblangan')}: ${sana}` : ''}</p>
      </div>
    </div>
  );
}

export default function PulQotgan() {
  const kid = useKompaniya().joriy?.id ?? null;
  const q = usePulQotgan(kid);
  const n = useMemo(() => (q.data ? qotganHisobla(q.data, bugunToshkent()) : null), [q.data]);
  if (!n) return <KorinishHolati kompaniyaYoq={kid == null} yuklanmoqda={q.isPending} xato={q.error} qayta={() => void q.refetch()} />;
  return <QotganTanasi n={n} sana={q.data?.generated_at?.slice(0, 10)} />;
}
