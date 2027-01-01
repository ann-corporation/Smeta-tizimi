/**
 * DavlatNazoratKarta.tsx - pudratchi uchun obyektdagi «Davlat nazorati» kartasi: inspeksiya predpisaniyalari, muddati va yopish uchun kerak narsa.
 * Ma'lumot: mavjud murojaat/eslatma o'qishlari (t2-davlat-nazorat). Pul yo'q. Ochish/javob/foto - mavjud /admin/murojaatlar sahifasida.
 */
import { useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import { ShieldCheck } from 'lucide-react';
import { bugunToshkent } from '../../lib/aosr-sana';
import { t } from '../../i18n/til';
import { davlatKartaOl, type DavlatKartaMalumot } from '../../api/t2-davlat-nazorat';
import { nazoratTayinlarOl, type NazoratTayinlar } from '../../api/t2-tomon';
import { davlatKarta, type PredQator, type YopishQadam } from '../../lib/nazorat/davlat-nazorat';

const QADAM_NOMI: Record<YopishQadam['kalit'], string> = {
  bartaraf_foto: 'Kamchilikni bartaraf eting, nima qilinganini yozing va foto qo‘ying',
  qayta_tekshiruv: 'Inspektor qayta tekshiradi',
  yopildi: 'Inspektor qabul qilib yopadi',
};

type Tekshiruvchi = NazoratTayinlar['kim_tekshiradi'][number];

/** `tekshiruvchilar` — shu obyektni buyurtmachi nomidan tekshiradiganlar: ular bilan bevosita aloqam yo'q, lekin predpisaniyasi menga keladi. */
export function DavlatNazoratKartaKorinish({ malumot, bugun, tekshiruvchilar = [] }: { malumot: DavlatKartaMalumot; bugun: string; tekshiruvchilar?: readonly Tekshiruvchi[] }) {
  if (!malumot.ulangan && tekshiruvchilar.length > 0) {
    return (
      <section className="fz-card flex flex-col gap-2 p-3" aria-label={t('Davlat nazorati')} data-testid="davlat-karta">
        <h3 className="flex items-center gap-2 text-sm font-semibold"><ShieldCheck size={16} aria-hidden />{t('Davlat nazorati')}</h3>
        <p className="text-sm text-text-dim">{t('Davlat inspeksiyasi siz bilan bevosita ulanmagan. Bu obyektni buyurtmachi tayinlagan nazoratchi tekshiradi:')}</p>
        <ul className="text-[13px]" data-testid="davlat-tayinlangan">
          {tekshiruvchilar.map((x) => <li key={`${x.vakil_nom}-${x.nomidan_nom}`}><b>{x.vakil_nom}</b> · {t('{nom} nomidan', { nom: x.nomidan_nom })}</li>)}
        </ul>
        <Link className="fz-btn fz-btn--sm w-fit" to="/admin/murojaatlar?yonalish=menga&turi=predpisaniya">{t('Menga berilgan predpisaniyalar')}</Link>
      </section>
    );
  }
  if (!malumot.ulangan) {
    return (
      <section className="fz-card flex flex-col gap-2 p-3" aria-label={t('Davlat nazorati')} data-testid="davlat-karta">
        <h3 className="flex items-center gap-2 text-sm font-semibold"><ShieldCheck size={16} aria-hidden />{t('Davlat nazorati')}</h3>
        <p className="text-sm text-text-dim" data-testid="davlat-ulanmagan">{t('Davlat inspeksiyasi bu obyekt uchun ulanmagan. Inspeksiya kelganda uni «Tomonlar aloqasi» sahifasidan taklif qiling: predpisaniyalar shu yerda ko‘rinadi.')}</p>
        <Link className="fz-btn fz-btn--sm w-fit" to="/admin/aloqalar">{t('Tomonlar aloqasi')}</Link>
      </section>
    );
  }
  const k = davlatKarta(malumot.predpisaniyalar, bugun);
  return (
    <section className="fz-card flex flex-col gap-2 p-3" aria-label={t('Davlat nazorati')} data-testid="davlat-karta">
      <header className="flex flex-wrap items-center gap-2">
        <h3 className="flex items-center gap-2 text-sm font-semibold"><ShieldCheck size={16} aria-hidden />{t('Davlat nazorati')}</h3>
        <span className="fz-chip" data-testid="davlat-ochiq">{t('Ochiq')}: {k.jami.ochiq}</span>
        {k.jami.kechikkan > 0 && <span className="fz-chip fz-chip--warn" data-testid="davlat-kechikkan">{t('Muddati o‘tgan')}: {k.jami.kechikkan}</span>}
        {k.jami.tekshiruvda > 0 && <span className="fz-chip">{t('Inspektor tekshiruvida')}: {k.jami.tekshiruvda}</span>}
      </header>
      {k.ochiq.length === 0 && <p className="text-sm text-text-dim">{t('Ochiq predpisaniya yo‘q')}</p>}
      <ul className="flex flex-col gap-2">
        {k.ochiq.map((q) => <PredSatr key={q.id} q={q} />)}
      </ul>
      {k.yozilganKunlar.length > 0 && (
        <p className="text-xs text-text-dim" data-testid="davlat-kunlar">{t('Predpisaniya yozilgan kunlar')}: {k.yozilganKunlar.slice(0, 5).join(', ')}</p>
      )}
      {k.yopilgan.length > 0 && <p className="text-xs text-text-dim">{t('Yopilgan')}: {k.yopilgan.length}</p>}
    </section>
  );
}

function PredSatr({ q }: { q: PredQator }) {
  return (
    <li className="rounded border border-border p-2 text-[13px]" data-testid={`davlat-pred-${q.id}`}>
      <div className="flex flex-wrap items-center gap-2">
        <b className="min-w-[12rem] flex-1">{q.sarlavha}</b>
        <span className={`fz-chip ${q.muddatHolati === 'otgan' ? 'fz-chip--warn' : ''}`}>
          {q.muddat ? `${t('Muddat')}: ${q.muddat}` : t('Muddatsiz')}
          {q.kechikkanKun > 0 ? ` · ${q.kechikkanKun} ${t('kun kechikkan')}` : ''}
        </span>
      </div>
      <ol className="mt-1 flex flex-col gap-0.5 text-xs">
        {q.qadamlar.map((x) => (
          <li key={x.kalit} className={x.bajarildi ? 'text-ok' : x.kalit === q.keyingi ? 'font-semibold' : 'text-text-dim'}>
            {x.bajarildi ? '✓ ' : x.kalit === q.keyingi ? '→ ' : '· '}{t(QADAM_NOMI[x.kalit])}
          </li>))}
      </ol>
      <Link className="fz-btn fz-btn--sm fz-btn--primary mt-2" to={`/admin/murojaatlar?id=${q.id}`}>{q.holat === 'ochiq' ? t('Bajarildi deb javob berish') : t('Ko‘rish')}</Link>
    </li>
  );
}

export function DavlatNazoratKarta({ kompaniyaId, obyektId }: { kompaniyaId: number | null | undefined; obyektId: number | null | undefined }) {
  const [d, setD] = useState<DavlatKartaMalumot | null>(null);
  const [xato, setXato] = useState('');
  const [tekshiruvchilar, setTekshiruvchilar] = useState<Tekshiruvchi[]>([]);
  useEffect(() => {
    setD(null); setXato(''); setTekshiruvchilar([]);
    if (!kompaniyaId || !obyektId) return;
    let tirik = true;
    void davlatKartaOl(kompaniyaId, obyektId).then(async (r) => {
      if (!tirik) return;
      if (!r.ok) { setXato(r.error); return; }
      // «Ulanmagan» deyishdan oldin: inspektorni buyurtmachi tayinlagan bo'lishi mumkin (u bilan bevosita aloqam yo'q).
      const n = r.natija.ulangan ? null : await nazoratTayinlarOl(kompaniyaId);
      if (!tirik) return;
      if (n?.ok) setTekshiruvchilar(n.natija.kim_tekshiradi.filter((x) => x.obyekt_id === obyektId));
      setD(r.natija);
    });
    return () => { tirik = false; };
  }, [kompaniyaId, obyektId]);
  if (!kompaniyaId || !obyektId) return null;
  if (xato) return <p role="alert" className="fz-note fz-note--warn" data-testid="davlat-xato">{t('Davlat nazorati yuklanmadi')}: {xato}</p>;
  if (!d) return <div className="skel h-20 rounded-xl" aria-label={t('Yuklanmoqda…')} />;
  return <DavlatNazoratKartaKorinish malumot={d} bugun={bugunToshkent()} tekshiruvchilar={tekshiruvchilar} />;
}
