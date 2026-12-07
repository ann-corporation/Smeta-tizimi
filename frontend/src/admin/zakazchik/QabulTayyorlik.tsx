/**
 * QabulTayyorlik.tsx — buyurtmachi obyekt portalida «Qabul tayyorligi» (ekspluatatsiyaga qabul): faqat o'qish, hech narsani bloklamaydi.
 * Manba (hammasi mavjud): portal bergan taqdimlar (AOSR / F-2 holati), `murojaatlarOl` (ochiq murojaat/predpisaniya),
 * `labNatijalarOl` (lab natija 'mos_emas'). Noma'lum = «—», 0 emas. Yakuniy qabul dalolatnomasi keyingi bosqichda.
 */
import { useEffect, useMemo, useState } from 'react';
import { Link } from 'react-router-dom';
import { murojaatlarOl, type MurojaatQisqa, type TaqdimQisqa } from '../../api/t2-tomon';
import { labNatijalarOl, type LabNatija } from '../../api/t2-lab-sorov';
import { t } from '../../i18n/til';
import QabulTayyorlikAi from './QabulTayyorlikAi';
import { labYigindisi, ochiqMurojaatSoni, taqdimYigindisi, type Belgi } from './qabul-tayyorlik-yordam';

type Qator = { kalit: string; nom: string; belgi: Belgi; tafsilot: string; havola?: string };
type Props = { kompaniyaId: number; aloqaId: number; obyektId: number; taqdimlar: TaqdimQisqa[]; obyektNom?: string | null };

function BelgiMatn({ b }: { b: Belgi }) {
  return b === 'tayyor' ? <span className="text-ok" aria-label={t('Band tayyor')}>✓</span>
    : b === 'ogoh' ? <span className="fz-chip fz-chip--warn" aria-label={t('Band tayyor emas')}>⚠</span>
    : <span className="text-text-mute" aria-label={t('Band bo‘yicha ma’lumot yo‘q')}>—</span>;
}

export default function QabulTayyorlik({ kompaniyaId, aloqaId, obyektId, taqdimlar, obyektNom }: Props) {
  const [murojaatlar, setMurojaatlar] = useState<MurojaatQisqa[] | null | undefined>(undefined); // undefined = yuklanmoqda, null = noma'lum
  const [labRoyxat, setLabRoyxat] = useState<LabNatija[] | null | undefined>(undefined);

  useEffect(() => {
    let bekor = false;
    setMurojaatlar(undefined); setLabRoyxat(undefined);
    void murojaatlarOl(kompaniyaId, { aloqaId }).then((r) => { if (!bekor) setMurojaatlar(r.ok ? r.natija : null); }).catch(() => { if (!bekor) setMurojaatlar(null); });
    void labNatijalarOl(kompaniyaId, obyektId).then((r) => { if (!bekor) setLabRoyxat(r.ok ? r.natija : null); }).catch(() => { if (!bekor) setLabRoyxat(null); });
    return () => { bekor = true; };
  }, [kompaniyaId, aloqaId, obyektId, obyektNom]);

  const ochiq = useMemo(() => (murojaatlar === undefined ? undefined : murojaatlar === null ? null : ochiqMurojaatSoni(murojaatlar, obyektNom)), [murojaatlar, obyektNom]);
  const lab = useMemo(() => (labRoyxat === undefined ? undefined : labRoyxat === null ? null : labYigindisi(labRoyxat)), [labRoyxat]);
  const aiMalumot = useMemo(() => ({ obyektNom, taqdimlar, murojaatlar: murojaatlar ?? null, lab: labRoyxat ?? null }), [obyektNom, taqdimlar, murojaatlar, labRoyxat]);

  const qatorlar = useMemo(() => {
    const taqdimQatori = (kalit: string, resurs: string, nom: string, havola: string): Qator => {
      const y = taqdimYigindisi(taqdimlar, resurs);
      return { kalit, nom, belgi: y.belgi, havola, tafsilot: y.jami === 0 ? '' : `${t('qabul qilingan')}: ${y.qabul}/${y.jami}${y.kutmoqda ? ` · ${t('qaror kutmoqda')}: ${y.kutmoqda}` : ''}${y.rad ? ` · ${t('rad etilgan')}: ${y.rad}` : ''}` };
    };
    const r: Qator[] = [
      taqdimQatori('aosr', 'aosr', t('АОСР'), '/admin/taqdimlar?tur=aosr'),
      taqdimQatori('f2', 'f2', t('F-2 aktlar'), '/admin/taqdimlar?tur=f2'),
      { kalit: 'murojaat', nom: t('Ochiq murojaat va predpisaniyalar'), havola: '/admin/murojaatlar',
        belgi: ochiq == null ? 'yoq' : ochiq === 0 ? 'tayyor' : 'ogoh', tafsilot: ochiq == null ? '' : ochiq === 0 ? '' : `${t('ochiq murojaat')}: ${ochiq}` },
    ];
    if (lab) r.push({ kalit: 'lab', nom: t('Laboratoriya natijalari'), belgi: lab.belgi, tafsilot: lab.jami === 0 ? '' : `${t('mos emas natija')}: ${lab.mosEmas}/${lab.jami}` });
    return r;
  }, [taqdimlar, ochiq, lab]);

  const tayyorEmas = qatorlar.filter((q) => q.belgi === 'ogoh').length;
  const yuklanmoqda = ochiq === undefined || lab === undefined;

  return (
    <section className="fz-panel" data-testid="qabul-tayyorlik" aria-label={t('Qabul tayyorligi')}>
      <div className="fz-panel__h">
        <span>{t('Qabul tayyorligi')}</span>
        {!yuklanmoqda && <QabulTayyorlikAi kompaniyaId={kompaniyaId} malumot={aiMalumot} />}
        {!yuklanmoqda && <span className={tayyorEmas ? 'text-text-mute' : 'text-ok'} data-testid="qabul-xulosa">{tayyorEmas ? t('{n} ta band tayyor emas', { n: tayyorEmas }) : `✓ ${t('Qabulga tayyor (ma’lumotlar bo‘yicha)')}`}</span>}
      </div>
      <ul className="divide-y divide-border">{qatorlar.map((q) => (
        <li key={q.kalit} className="flex flex-wrap items-center gap-2 py-1.5 text-[13px]" data-testid="qabul-qator">
          <BelgiMatn b={q.belgi} /><span className="font-medium">{q.nom}</span>
          {q.tafsilot && <span className="text-text-dim">{q.tafsilot}</span>}
          {q.belgi === 'ogoh' && q.havola && <Link to={q.havola} className="ml-auto text-xs text-accent underline">{t('Sahifani ochish')}</Link>}
        </li>))}</ul>
      <p className="text-[11px] text-text-mute">{t('Bu ko‘rsatkich, qabulni bloklamaydi. Yakuniy qabul dalolatnomasi keyingi bosqichda.')}</p>
    </section>
  );
}
