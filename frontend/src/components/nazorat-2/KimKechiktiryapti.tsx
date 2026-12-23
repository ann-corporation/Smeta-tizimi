/** «Kim kechiktiryapti» — avval xulosa, keyin odam/rol/tashkilot bo'yicha: necha ish, necha kun, qaysi ish (docs/NAZORAT_2.md §1). */
import { useMemo, useState } from 'react';
import { Link } from 'react-router-dom';
import { t } from '../../i18n/til';
import { FmtN } from '../../lib/format';
import { useKompaniya } from '../../umumiy/kontekst/KompaniyaKontekst';
import { useKechikish } from '../../api/t2-nazorat-2';
import { kechikishHisobla, type KechikishNatija, type KechIsh, type KimQator } from '../../lib/nazorat-2/kechikish';
import { KorinishHolati } from '../pul-va-zarar/Holat';
import { Sahna, Xulosa } from './Umumiy';

const OLDIN = 3;

function IshQatori({ i }: { i: KechIsh }) {
  const pul = i.summa ?? i.qqsBilan;
  return (
    <li>
      <Link to={i.yol} className="flex min-h-[44px] items-center justify-between gap-3 py-1.5 text-[13px] hover:underline">
        <span className="min-w-0"><span className="block break-words">{i.nom}</span>
          <span className="block text-[11.5px] text-text-mute">{[i.nom === i.bosqich ? null : i.bosqich, i.obyekt].filter(Boolean).join(' · ')}</span></span>
        <span className="shrink-0 text-right"><span className={i.kech == null ? 'text-text-mute' : 'text-danger'}>{i.kech == null ? t('sanasi yo‘q') : t('{n} kun', { n: i.kech })}</span>
          {pul != null && <span className="block text-[11px] text-text-mute"><FmtN val={pul} /> {i.summa == null ? t('QQS bilan') : t('QQS siz')}</span>}</span>
      </Link>
    </li>
  );
}

function KimKarta({ k }: { k: KimQator }) {
  const [hammasi, setHammasi] = useState(false);
  const xs = hammasi ? k.ishlar : k.ishlar.slice(0, OLDIN);
  return (
    <section className="fz-panel" data-testid={`kim-${k.kalit}`}>
      <div className="flex items-start justify-between gap-3">
        <div className="min-w-0"><h3 className="break-words text-[15px] font-semibold">{k.nom}</h3>
          <p className="text-[12px] text-text-mute">{[k.tur, t('ochiq ish: {n}', { n: k.ochiq })].filter(Boolean).join(' · ')}</p></div>
        <div className="shrink-0 text-right">{k.kechikkan > 0
          ? <><p className="text-[20px] font-bold leading-tight text-danger">{t('{n} kun', { n: k.engKun })}</p><p className="text-[11.5px] text-text-mute">{t('kechikkan ish: {n}', { n: k.kechikkan })}</p></>
          : <p className="text-[13px] text-text-mute">{t('sanasi yo‘q')}</p>}</div>
      </div>
      <ul className="divide-y divide-border border-t border-border">{xs.map((i) => <IshQatori key={i.kalit} i={i} />)}</ul>
      {k.ishlar.length > OLDIN && !hammasi && <div><button type="button" className="fz-btn fz-btn--sm" onClick={() => setHammasi(true)}>{t('Yana {n} ta', { n: k.ishlar.length - OLDIN })}</button></div>}
      {hammasi && k.kechikkan + k.sanasiz > k.ishlar.length && <p className="text-[12px] text-text-mute">{t('Eng uzoq kechikkan {n} tasi ko‘rsatildi', { n: k.ishlar.length })}</p>}
    </section>
  );
}

export function KechikishTanasi({ n, sana }: { n: KechikishNatija; sana?: string }) {
  return (
    <Sahna testId="kechikish">
      <Xulosa testId="kechikish-xulosa" bosh={n.bosh} ikkinchi={n.ikkinchi} izohlar={n.izohlar} birinchi={n.birinchi} />
      <div className="grid items-start gap-3 lg:grid-cols-2">{n.kimlar.map((k) => <KimKarta key={k.kalit} k={k} />)}</div>
      <details className="mt-4 text-[12.5px]"><summary className="min-h-[32px] cursor-pointer text-accent">{t('Qachon «kechikdi» deymiz?')}</summary>
        <p className="m-0 mt-1 text-text-dim">{t('Muddat yozilgan bo‘lsa — muddat o‘tgach. Yozilmagan bo‘lsa — ish shu bosqichda odatdagi kundan ko‘p turgach:')}</p>
        <ul className="m-0 mt-1 list-none p-0">{n.normalar.map((x) => <li key={x.nom} className="flex max-w-[480px] justify-between gap-3 border-b border-border py-1"><span>{x.nom}</span><span className="shrink-0">{t('{n} kun', { n: x.kun })}</span></li>)}</ul></details>
      {sana && <p className="mt-3 text-[11.5px] text-text-mute">{t('Hisoblangan')}: {sana}</p>}
    </Sahna>
  );
}

export default function KimKechiktiryapti() {
  const kid = useKompaniya().joriy?.id ?? null;
  const q = useKechikish(kid);
  const n = useMemo(() => (q.data ? kechikishHisobla(q.data) : null), [q.data]);
  if (!n) return <KorinishHolati kompaniyaYoq={kid == null} yuklanmoqda={q.isPending} xato={q.error} qayta={() => void q.refetch()} />;
  return <KechikishTanasi n={n} sana={q.data?.generated_at?.slice(0, 10)} />;
}
