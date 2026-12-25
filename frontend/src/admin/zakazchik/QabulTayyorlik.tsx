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
import { YuklashXatosi } from './YuklashXatosi';
import { labYigindisi, murojaatOchiqmi, ochiqMurojaatSoni, taqdimYigindisi, type Belgi } from './qabul-tayyorlik-yordam';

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

  const [xato, setXato] = useState('');
  const [urinish, setUrinish] = useState(0);

  useEffect(() => {
    let bekor = false;
    setMurojaatlar(undefined); setLabRoyxat(undefined); setXato('');
    const yiqildi = (e: unknown) => { if (!bekor) setXato((x) => x || (e instanceof Error ? e.message : String(e))); };
    void murojaatlarOl(kompaniyaId, { aloqaId }).then((r) => { if (bekor) return; setMurojaatlar(r.ok ? r.natija : null); if (!r.ok) yiqildi(r.error); }).catch((e) => { if (!bekor) setMurojaatlar(null); yiqildi(e); });
    void labNatijalarOl(kompaniyaId, obyektId).then((r) => { if (bekor) return; setLabRoyxat(r.ok ? r.natija : null); if (!r.ok) yiqildi(r.error); }).catch((e) => { if (!bekor) setLabRoyxat(null); yiqildi(e); });
    return () => { bekor = true; };
  }, [kompaniyaId, aloqaId, obyektId, obyektNom, urinish]);

  const ochiq = useMemo(() => (murojaatlar === undefined ? undefined : murojaatlar === null ? null : ochiqMurojaatSoni(murojaatlar, obyektNom)), [murojaatlar, obyektNom]);
  const lab = useMemo(() => (labRoyxat === undefined ? undefined : labRoyxat === null ? null : labYigindisi(labRoyxat)), [labRoyxat]);
  const aiMalumot = useMemo(() => ({ obyektNom, taqdimlar, murojaatlar: murojaatlar ?? null, lab: labRoyxat ?? null }), [obyektNom, taqdimlar, murojaatlar, labRoyxat]);

  const qatorlar = useMemo(() => {
    const taqdimQatori = (kalit: string, resurs: string, nom: string, havola: string): Qator => {
      const y = taqdimYigindisi(taqdimlar, resurs);
      return { kalit, nom, belgi: y.belgi, havola, tafsilot: y.jami === 0 ? '' : `${t('qabul qilingan')}: ${y.qabul}/${y.jami}${y.kutmoqda ? ` · ${t('qaror kutmoqda')}: ${y.kutmoqda}` : ''}${y.rad ? ` · ${t('rad etilgan')}: ${y.rad}` : ''}` };
    };
    // Ochiq murojaat havolasi shu obyektga (va qaysi tabga) ochiladi — tomon ma'lum bo'lsagina.
    const ochiqlar = (murojaatlar ?? []).filter((m) => m.obyekt_nom === obyektNom && murojaatOchiqmi(m));
    const tomonMalum = ochiqlar.some((m) => typeof m.menga === 'boolean');
    const murojaatHavola = tomonMalum && obyektNom
      ? `/admin/murojaatlar?yonalish=${ochiqlar.some((m) => m.menga) ? 'menga' : 'mendan'}&obyekt_nom=${encodeURIComponent(obyektNom)}`
      : '/admin/murojaatlar';
    const r: Qator[] = [
      taqdimQatori('aosr', 'aosr', t('АОСР'), '/admin/taqdimlar?tur=aosr'),
      taqdimQatori('f2', 'f2', t('F-2 aktlar'), '/admin/taqdimlar?tur=f2'),
      { kalit: 'murojaat', nom: t('Ochiq murojaat va predpisaniyalar'), havola: murojaatHavola,
        belgi: ochiq == null ? 'yoq' : ochiq === 0 ? 'tayyor' : 'ogoh', tafsilot: ochiq == null ? '' : ochiq === 0 ? '' : `${t('ochiq murojaat')}: ${ochiq}` },
    ];
    if (lab) r.push({ kalit: 'lab', nom: t('Laboratoriya natijalari'), belgi: lab.belgi, tafsilot: lab.jami === 0 ? '' : `${t('mos emas natija')}: ${lab.mosEmas}/${lab.jami}` });
    return r;
  }, [taqdimlar, ochiq, lab, murojaatlar, obyektNom]);

  const tayyorEmas = qatorlar.filter((q) => q.belgi === 'ogoh').length;
  const yuklanmoqda = ochiq === undefined || lab === undefined;
  // Yashil faqat asosiy bandlar HAQIQATAN tayyor bo'lsa: AOSR va F-2 bor va qabul qilingan, murojaat va lab manbasi javob bergan.
  // Hujjatsiz yoki yuklanmagan holat — «ma'lumot yetarli emas», hech qachon yashil emas.
  const tasdiqlangan = lab !== null && ['aosr', 'f2', 'murojaat'].every((k) => qatorlar.find((q) => q.kalit === k)?.belgi === 'tayyor');

  return (
    <section className="fz-panel" data-testid="qabul-tayyorlik" aria-label={t('Qabul tayyorligi')}>
      <div className="fz-panel__h">
        <span>{t('Qabul tayyorligi')}</span>
        {!yuklanmoqda && <QabulTayyorlikAi kompaniyaId={kompaniyaId} malumot={aiMalumot} />}
        {!yuklanmoqda && <span className={tayyorEmas || !tasdiqlangan ? 'text-text-mute' : 'text-ok'} data-testid="qabul-xulosa">{tayyorEmas ? t('{n} ta band tayyor emas', { n: tayyorEmas }) : tasdiqlangan ? `✓ ${t('Qabulga tayyor (ma’lumotlar bo‘yicha)')}` : t('Qabulga tayyor emas — ma’lumot yetarli emas')}</span>}
      </div>
      <ul className="divide-y divide-border">{qatorlar.map((q) => (
        <li key={q.kalit} className="flex flex-wrap items-center gap-2 py-1.5 text-[13px]" data-testid="qabul-qator">
          <BelgiMatn b={q.belgi} /><span className="font-medium">{q.nom}</span>
          {q.tafsilot ? <span className="text-text-dim">{q.tafsilot}</span> : q.belgi === 'yoq' && !yuklanmoqda && <span className="text-text-mute">{t('ma’lumot yo‘q')}</span>}
          {q.belgi === 'ogoh' && q.havola && <Link to={q.havola} className="ml-auto text-xs text-accent underline">{t('Sahifani ochish')}</Link>}
        </li>))}</ul>
      {xato && <YuklashXatosi xato={xato} qayta={() => setUrinish((n) => n + 1)} />}
      <p className="text-[11px] text-text-mute">{t('Bu ko‘rsatkich, qabulni bloklamaydi. Yakuniy qabul dalolatnomasi keyingi bosqichda.')}</p>
    </section>
  );
}
