/**
 * NazoratUy.tsx - /admin/nazorat. TEXNIK NAZORAT (texnadzor) uyi: "pult" - bitta ko'rinishda kundalik ish.
 * Besh katta tugma (yangi tekshiruv, АОСР qarori, F2 qarori, predpisaniyalar, jurnal) + o'zi nazorat qiladigan obyektlar
 * (har birida ochiq predpisaniya, kechikkan, kutayotgan hujjat va oxirgi tekshiruv). Ma'lumot: 2 ta parallel so'rov.
 * Buyurtmachi tayinlagan texnadzor (vakil) obyekti ham shu ro'yxatda: «X nomidan», aloqa buyurtmachi bilan, pudratchi — `qarshi_nom`.
 * Davlat inspeksiyasi АОСР/F-2 bo'yicha qaror chiqarmaydi: unga bu tugmalar chizilmaydi (server ham rad etadi).
 */
import { lazy, Suspense, useEffect, useMemo, useState } from 'react';
import { Link } from 'react-router-dom';
import { ClipboardCheck, FileSignature, FileSpreadsheet, ListChecks, NotebookText } from 'lucide-react';
import { KompaniyaKerak } from '../../umumiy/kontekst/KompaniyaKerak';
import { useKompaniya } from '../../umumiy/kontekst/KompaniyaKontekst';
import { Sahifa } from '../../umumiy/ui/Sahifa';
import { aloqalarOl, zakazchikObyektlarOl } from '../../api/t2-tomon';
import { davlatAloqami, pulsizObyektlar, type PulsizObyekt } from '../../lib/nazorat/davlat-nazorat';
import { DavlatObyektPasport } from './DavlatObyektPasport';
import { KechikkanPredpisaniyalar } from './KechikkanPredpisaniyalar';
import { KorikChaqiruvlar } from './KorikChaqiruvlar';
import { NazoratQabul } from './NazoratQabul';
import { faqatInspeksiya, inspeksiyaAloqalari, nomidanXaritasi, obyektKaliti, vakolatdaQaror } from './nazorat-rol';
import { nazoratUyOl, type NazoratUy as UyMalumot } from '../../api/t2-nazorat';
import { labNatijalarOl, type LabNatija } from '../../api/t2-lab-sorov';
import { nazoratTayinlarOl, type NazoratTayinlar } from '../../api/t2-tomon';
import { useRuxsat } from '../../umumiy/kontekst/useRuxsat';
import { t } from '../../i18n/til';
import { Bolim } from '../zakazchik/tomon-ui';
import { YuklashXatosi } from '../zakazchik/YuklashXatosi';

const MaterialNazorati = lazy(() => import('./MaterialNazorati'));

type Tugma = { yol: string; nom: string; son?: number; ogoh?: boolean; ikonka: typeof ClipboardCheck; izoh: string };

function KattaTugma({ x }: { x: Tugma }) {
  const I = x.ikonka;
  return (
    <Link to={x.yol} className={`fz-card flex min-h-[96px] flex-col justify-between gap-1 p-4 hover:border-accent ${x.ogoh ? 'border-warn/60' : ''}`}>
      <span className="flex items-center gap-2 text-base font-semibold"><I size={20} aria-hidden />{t(x.nom)}
        {x.son != null && x.son > 0 && <span className={`ml-auto fz-chip ${x.ogoh ? 'fz-chip--warn' : ''}`}>{x.son}</span>}</span>
      <span className="text-xs text-text-dim">{t(x.izoh)}</span>
    </Link>
  );
}

export default function NazoratUy() {
  const { joriy } = useKompaniya();
  const kompaniyaId = joriy?.id ?? null;
  const qarorQiladi = useRuxsat('quality.decide');
  const [obyektlar, setObyektlar] = useState<PulsizObyekt[]>([]);
  const [davlat, setDavlat] = useState(false);
  /** null — rolim hali noma'lum: qaror tugmalari inspektorga bir lahza ham ko'rinib qolmasin. */
  const [faqatDavlat, setFaqatDavlat] = useState<boolean | null>(null);
  const [davlatAloqalar, setDavlatAloqalar] = useState<ReadonlySet<number>>(new Set());
  const [nomidan, setNomidan] = useState<ReadonlyMap<string, string>>(new Map());
  const [ochiq, setOchiq] = useState<{ kalit: string; tur: 'pasport' | 'qabul' } | null>(null);
  const [uy, setUy] = useState<UyMalumot | null>(null);
  const [lab, setLab] = useState<LabNatija[]>([]);
  const [tayin, setTayin] = useState<NazoratTayinlar | null>(null);
  const [xato, setXato] = useState('');
  const [yuklandi, setYuklandi] = useState(false);
  const [labXato, setLabXato] = useState('');
  const [urinish, setUrinish] = useState(0);

  useEffect(() => {
    if (!kompaniyaId) return;
    let bekor = false;
    setXato(''); setLabXato(''); setYuklandi(false); setFaqatDavlat(null); setOchiq(null);
    void aloqalarOl(kompaniyaId).then((a) => {
      if (bekor) return;
      const al = a.ok && Array.isArray(a.natija) ? a.natija : [];
      setDavlat(al.some((x) => x.holat === 'faol' && davlatAloqami(x.men_rol)));
      setFaqatDavlat(faqatInspeksiya(al)); setDavlatAloqalar(inspeksiyaAloqalari(al));
    });
    void Promise.all([zakazchikObyektlarOl(kompaniyaId), nazoratUyOl(kompaniyaId)]).then(([o, u]) => {
      if (bekor) return;
      let oxato = '';
      let ob: PulsizObyekt[] = [];
      // Chegara tekshiruvi (qoida 16) + pulsiz proyeksiya: shartnoma/F2 pul maydonlari holatga umuman kirmaydi.
      if (o.ok) { try { ob = pulsizObyektlar(o.natija); setNomidan(nomidanXaritasi(o.natija)); } catch (er) { oxato = er instanceof Error ? er.message : String(er); } }
      const e = [o, u].find((x) => !x.ok);
      setXato(e && !e.ok ? e.error : oxato);
      if (o.ok) setObyektlar(ob);
      if (u.ok) setUy(u.natija);
      setYuklandi(true);
    });
    void labNatijalarOl(kompaniyaId).then((l) => { if (bekor) return; if (l.ok) setLab(l.natija); else setLabXato(l.error); });
    void nazoratTayinlarOl(kompaniyaId).then((x) => { if (!bekor && x.ok) setTayin(x.natija); });
    return () => { bekor = true; };
  }, [kompaniyaId, urinish]);

  const sonlar = useMemo(() => new Map((uy?.obyektlar ?? []).map((x) => [x.obyekt_id, x])), [uy]);
  if (!kompaniyaId) return <KompaniyaKerak nima="Texnik nazorat" />;
  const j = uy?.jami;
  const qarorTugmalari: Tugma[] = [
    { yol: '/admin/taqdimlar?tur=aosr', nom: 'АОСР qarori', ikonka: FileSignature, izoh: 'Pudratchi yuborgan yashirin ish aktlari', son: j?.aosr_kutayotgan, ogoh: (j?.aosr_kutayotgan ?? 0) > 0 },
    { yol: '/admin/taqdimlar?tur=f2', nom: 'F2 qarori', ikonka: FileSpreadsheet, izoh: 'Bajarilgan ishlar akti, fakt va АОСР bilan solishtirish', son: j?.f2_kutayotgan, ogoh: (j?.f2_kutayotgan ?? 0) > 0 },
  ];
  const tugmalar: Tugma[] = [
    { yol: '/admin/nazorat/tekshiruv', nom: 'Yangi tekshiruv', ikonka: ClipboardCheck, izoh: 'Obyektga borib, ishni tekshiring va foto bilan yozing', son: j?.qoralama_tekshiruv },
    ...(faqatDavlat === false ? qarorTugmalari : []),
    { yol: '/admin/murojaatlar?yonalish=mendan&turi=predpisaniya', nom: 'Predpisaniyalar', ikonka: ListChecks, izoh: 'Berilgan ko‘rsatmalar, qayta tekshiruv va muddat', son: (j?.pred_qayta_tekshiruv ?? 0) + (j?.pred_kechikkan ?? 0), ogoh: (j?.pred_kechikkan ?? 0) > 0 },
    { yol: '/admin/nazorat/jurnal', nom: 'Tekshiruvlar jurnali', ikonka: NotebookText, izoh: 'Kunlik jurnal va Excelga yuklash', son: j?.bugungi_tekshiruv },
  ];

  return (
    <Sahifa sarlavha={davlat ? 'Davlat nazorati' : 'Texnik nazorat'} tavsif={faqatDavlat ? 'Bugungi ishingiz: obyektni tekshirish, predpisaniya berish va bajarilishini nazorat qilish' : 'Bugungi ishingiz: tekshirish, qaror chiqarish, predpisaniyalarni nazorat qilish'}>
      <div className="space-y-4">
        {xato && <YuklashXatosi xato={xato} qayta={() => setUrinish((n) => n + 1)} />}
        <section className="grid gap-3 sm:grid-cols-2 lg:grid-cols-3" aria-label={t('Asosiy amallar')}>{tugmalar.map((x) => <KattaTugma key={x.yol} x={x} />)}</section>
        {faqatDavlat && <p className="fz-note" data-testid="davlat-qarorsiz">{t('Davlat nazorati АОСР va F-2 ni qabul qilmaydi yoki rad etmaydi: bu buyurtmachi va texnik nazorat qarori. Siz tekshirasiz va predpisaniya berasiz.')}</p>}

        {j && (j.pred_kechikkan > 0 || j.pred_qayta_tekshiruv > 0) && (
          <p className="fz-note fz-note--warn" data-testid="nazorat-diqqat">
            {j.pred_qayta_tekshiruv > 0 && `${t('Pudratchi bajardi, siz qayta tekshirishingiz kerak')}: ${j.pred_qayta_tekshiruv}. `}
            {j.pred_kechikkan > 0 && `${t('Muddati o‘tgan predpisaniya')}: ${j.pred_kechikkan}.`}
          </p>
        )}

        <KorikChaqiruvlar kompaniyaId={kompaniyaId} royxat={uy?.chaqiruvlar} yangila={() => setUrinish((n) => n + 1)} />
        <KechikkanPredpisaniyalar key={urinish} kompaniyaId={kompaniyaId} />

        {qarorQiladi && <Suspense fallback={null}><MaterialNazorati key={kompaniyaId} kompaniyaId={kompaniyaId} /></Suspense>}

        {tayin && tayin.olgan.length > 0 && (
          <Bolim sarlavha="Men kimning nomidan nazorat qilaman">
            <ul className="divide-y divide-border" data-testid="nazorat-nomidan">
              {tayin.olgan.map((x) => (
                <li key={x.id} className="flex flex-wrap items-center gap-2 py-2 text-[13px]">
                  <span className="font-semibold">{x.nomidan_nom}</span>
                  <span className="text-text-dim">{x.obyekt_nom}</span>
                  <span className="fz-chip">{x.amallar.includes('qaror') ? t('yakuniy qaror vakolati bor') : vakolatdaQaror(x) ? t('texnik qaror vakolati') : t('ko‘rish va tekshirish')}</span>
                  {vakolatdaQaror(x) && <span className="text-text-mute">{t('Qarorlaringiz shu kompaniya nomidan yoziladi')}</span>}
                  {yuklandi && !xato && !obyektlar.some((o) => o.obyekt_id === x.obyekt_id) && (
                    <span className="basis-full text-warn" data-testid="vakolat-obyekt-yopiq">{t('Obyekt hali ochilmadi: {nom} vakolatda «Obyekt holati»ni belgilashi va bu ruxsatni pudratchidan olgan bo‘lishi kerak.', { nom: x.nomidan_nom })}</span>)}
                </li>))}
            </ul>
          </Bolim>
        )}
        <Bolim sarlavha="Laboratoriya natijalari">
          {labXato && <YuklashXatosi xato={labXato} qayta={() => setUrinish((n) => n + 1)} />}
          {yuklandi && !labXato && lab.length === 0 && <p className="text-sm text-text-dim" data-testid="lab-natija-bosh">{t('Sizga ochilgan laboratoriya natijalari yo‘q. Ularni pudratchi «Tomonlar aloqasi» sahifasidan yoki sizni tayinlagan buyurtmachi vakolatda ochadi.')}</p>}
          <ul className="divide-y divide-border">
            {lab.map((x) => (
              <li key={x.id} className="flex flex-wrap items-center gap-2 py-2 text-[13px]" data-testid="lab-natija">
                <span className="font-semibold">{x.sinov_nom}</span>
                <span className="text-text-dim">{x.obyekt_nom}</span>
                <span className={`fz-chip ${x.natija === 'mos_emas' ? 'fz-chip--warn' : ''}`}>{x.natija === 'mos' ? t('mos') : t('mos emas')}</span>
                <span className="text-text-mute">{x.protokol_raqam ? `№ ${x.protokol_raqam}` : ''}{x.protokol_sana ? ` · ${x.protokol_sana}` : ''}</span>
                {x.xulosa && <span className="text-text-dim">{x.xulosa}</span>}
              </li>
            ))}
          </ul>
        </Bolim>
        <Bolim sarlavha="Men nazorat qiladigan obyektlar">
          {yuklandi && !xato && obyektlar.length === 0 && <p className="text-sm text-text-dim">{joriy?.rol === 'inspektor'
            ? t('Hali sizga obyekt biriktirilmagan. Buni shu kompaniya rahbari qiladi, keyin obyekt shu yerda ko‘rinadi.')
            : t('Hali sizga obyekt ochilmagan. Obyekt ikki yo‘l bilan ochiladi: pudratchi «Tomonlar aloqasi» sahifasidan ruxsat beradi yoki buyurtmachi sizni shu obyektga texnik nazoratchi qilib tayinlaydi.')}</p>}
          <ul className="divide-y divide-border">
            {obyektlar.map((o) => {
              const s = sonlar.get(o.obyekt_id);
              const kalit = obyektKaliti(o.aloqa_id, o.obyekt_id);
              const nom = nomidan.get(kalit) ?? null;
              const qarorsiz = faqatDavlat !== false || davlatAloqalar.has(o.aloqa_id);
              const navbat = (tur: 'aosr' | 'f2') => `/admin/taqdimlar?tur=${tur}&taqdim_obyekt=${o.obyekt_id}&obyekt_nom=${encodeURIComponent(o.obyekt_nom)}`;
              const almash = (tur: 'pasport' | 'qabul') => setOchiq((v) => (v?.kalit === kalit && v.tur === tur ? null : { kalit, tur }));
              const ochiqmi = (tur: 'pasport' | 'qabul') => ochiq?.kalit === kalit && ochiq.tur === tur;
              return (
                <li key={kalit} data-testid={`nazorat-obyekt-${o.obyekt_id}`} className="flex flex-wrap items-center gap-2 py-2 text-[13px]">
                  <span className="font-semibold">{o.obyekt_nom}</span>
                  <span className="text-text-dim">{o.qarshi_nom}</span>
                  {nom && <span className="fz-chip" data-testid="nomidan">{t('{nom} nomidan', { nom })}</span>}
                  {s && s.ochiq_pred > 0 && <span className="fz-chip">{t('ochiq predpisaniya')}: {s.ochiq_pred}</span>}
                  {s && s.kechikkan > 0 && <span className="fz-chip fz-chip--warn">{t('kechikkan')}: {s.kechikkan}</span>}
                  {!qarorsiz && s && s.aosr_kutayotgan > 0 && <Link className="fz-chip fz-chip--warn" to={navbat('aosr')}>{t('АОСР kutmoqda')}: {s.aosr_kutayotgan}</Link>}
                  {!qarorsiz && s && s.f2_kutayotgan > 0 && <Link className="fz-chip fz-chip--warn" to={navbat('f2')}>{t('F2 kutmoqda')}: {s.f2_kutayotgan}</Link>}
                  <span className="text-text-mute">{s?.oxirgi_tekshiruv ? `${t('oxirgi tekshiruv')}: ${s.oxirgi_tekshiruv}` : t('hali tekshirilmagan')}</span>
                  <button type="button" className="fz-btn fz-btn--sm ml-auto" aria-expanded={ochiqmi('pasport')} onClick={() => almash('pasport')}>{t('Pasport')}</button>
                  {!qarorsiz && <button type="button" className="fz-btn fz-btn--sm" aria-expanded={ochiqmi('qabul')} onClick={() => almash('qabul')}>{t('Ishlarni qabul qilish')}</button>}
                  <Link className="fz-btn fz-btn--sm fz-btn--primary" to={`/admin/nazorat/tekshiruv?aloqa=${o.aloqa_id}&obyekt=${o.obyekt_id}`}>{t('Tekshirish')}</Link>
                  {ochiqmi('pasport') && <div className="w-full"><DavlatObyektPasport kompaniyaId={kompaniyaId} aloqaId={o.aloqa_id} obyektId={o.obyekt_id} nomidan={nom} /></div>}
                  {/* aloqa_id — ro'yxat qatoridagi: vakilda bu BUYURTMACHI bilan aloqa; ijrochi — obyekt egasi (pudratchi). */}
                  {!qarorsiz && ochiqmi('qabul') && <div className="w-full"><NazoratQabul kompaniyaId={kompaniyaId} aloqaId={o.aloqa_id} obyektId={o.obyekt_id} obyektNom={o.obyekt_nom} beruvchiNom={joriy?.nom ?? null} ijrochiNom={o.qarshi_nom} /></div>}
                </li>
              );
            })}
          </ul>
        </Bolim>
      </div>
    </Sahifa>
  );
}
