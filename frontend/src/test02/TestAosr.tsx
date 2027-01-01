import { MoneyInput } from '../umumiy/ui/MoneyInput';
import { obyektHujjatManba } from '../lib/disk-hujjat';
import { downloadBlob } from '../lib/construction-document-control/export/download-helper';
/**
 * TestAosr.tsx — Ijro hujjatlari: АОСР (ШНК 3.01.01-22 Прил.6) va laboratoriya.
 * ═══════════════════════════════════════════════════════════════════
 * 2026-08-27: birinchi reestr (T1 `45_Hujjatlar.js` dan). 2026-10-01 (egasi):
 * to'liq blank maydonlari, komissiya, Excel (egasining blanki tuzilmasida,
 * kompaniya logosi va kolontitul bilan), laboratoriya — alohida kompaniya
 * (kontragent, roli `laboratoriya`) protokollari, aktlarga bog'lash, invoys summalari.
 *
 * "Aktlar" varag'i:
 *   chap — bajarilgan (FAKT>0) ishlar: yashirin ish belgisi, akt bor/yo'q;
 *          belgilanganlardan yangi akt qoralamasi (ish tavsifi, materiallar);
 *   o'ng — akt reestri; tanlangan akt — to'liq forma + Excel.
 * "Laboratoriya" varag'i: protokollar ro'yxati, forma, aktlarga bog'lash, jami.
 * Qiymat yo'q bo'lsa — bo'sh qoladi (o'ylab topilmaydi); Excel'da to'ldirish chizig'i.
 */
import { lazy, Suspense, useEffect, useMemo, useRef, useState } from 'react';
import { FileText, BookOpen, Layers, ClipboardList, Plus, Link2, Unlink, AlertTriangle, CheckCircle2, FileSpreadsheet, Save, FlaskConical, X, ShieldCheck, FileArchive, Eye } from 'lucide-react';
import { BepulKorish } from '../components/f2-hujjat/BepulKorish';
import { ArxivTugma } from '../components/arxiv/ArxivTugma';
import { coverageTurBilan, resursKatmi } from '../lib/aosr-resurs';
import { aktgaBogla, bogYozuvlari } from '../api/t2-aosr-hajm';
import { nazoratRoyxatOl } from '../api/t2-sifat';
import { aktHajmlari, aosrQamrovi, faolIshQatorlari, qolganHajmBilan } from '../lib/akt-hajm';
import { AktHajmBelgisi } from './AktHajmBelgisi';
import type { NazoratYozuv } from '../lib/quruvchi/sifat';
import { sbAosrCoverageOl, sbAosrBekor, sbAosrBogOl, sbAosrBogHajmOl, sbQatorMetaOl, sbFaktSanalarOl, sbObyektManzilOl, type AosrCoverage, type QatorMetaYozuv } from '../api/t2-aosr';
import {
  sbAosrV2Ol, sbAosrYozV2, sbLabProtokollarOl, sbLabProtokolYoz, sbLabProtokolBekor, sbLabProtokolBogSaqla,
  sbKompaniyaLogoOl, SINOV_TURI_NOM, SINOV_NATIJA_NOM,
  type AosrV2, type AosrMalumot, type AosrKomissiyaYozuv, type LabProtokol, type LabProtokolMalumot, type SinovTuri, type SinovNatija,
} from '../api/t2-ijro';
import { sbKontragentlarOl, sbKontragentSaqla, type Kontragent } from '../api/t2-kontragent';
import { sbT2ObyektlarOlKomp, yangiOperationId, type T2Obyekt } from '../api/supabase';
import { aosrIlovaExcel, aosrIlovaFaylNomi, aosrKitobExcel, aosrKitobFaylNomi, aosrFaylNomi, aosrKomissiyaTartibi, type AosrKirish } from '../lib/aosr-export';
import { hajmQatorlari, labIlovaQur, LAB_SOROV_TURI } from '../lib/aosr-ilova';
import { daraxtQur, type ObyektLike } from '../lib/obyekt-ierarxiya';
import { ObyektOptionlari } from '../umumiy/ui/ObyektOptionlari';
import { IyerarxiyaRoyxat } from '../umumiy/ui/IyerarxiyaRoyxat';
import { useIyerarxiya } from '../umumiy/ui/useIyerarxiya';
import { AosrHayotBlok, AosrQoralamaPanel, AosrSvodPanel, ImzoChip } from './AosrHayot';
import { IMZO_HOLAT_NOM, aktSoni, imzoHolati, qoralamaSababi } from '../lib/aosr-hayot';
import { bekorQilsaBoladigan, keyingiAosrRaqam, namunaAkt } from '../lib/aosr-zanjir';
import { AosrZanjir } from './AosrZanjir';
import { qoralamaTanlangandan } from '../lib/aosr-qoralama';
import { aosrReestrXlsx, labReestrXlsx } from '../lib/ijro-reestr-export';
import { toast } from '../umumiy/ui/Toast';
import { hujjatTokenBilan, xlsxYacheykaSoni } from '../lib/token-hujjat';
import { faktManbaTasdiq, ijroUchunTekshir } from '../api/t2-fakt-manba';
import { qatorIdlariBirlash } from '../lib/fakt-manba/mantiq';
import { narxHisob, tokenHolatOl } from '../api/t2-token';
import { useGlobalObyektId, usePTOWorkspace } from '../umumiy/kontekst/PTOWorkspaceContext';
import { useKompaniya } from './KompaniyaTanlov';
import { t } from '../i18n/til';
import { Tanlov } from '../umumiy/ui/Tanlov';
import { KASB_MANBA } from '../lib/tanlov/manba';
import { Sahifa } from '../umumiy/ui/Sahifa';
import { tasdiqSora } from '../umumiy/ui/Tasdiq';
import { aosrQoplama, protokolXulosa } from '../lib/aosr-korinish';
import { aosrTartibMeta, aosrTartibla, keyingiIshNomi, komissiyaImzochilardan, qoralamaGuruhdan, qoralamaYetishmaydi, raqamTekshiruv, razdelXaritasi, sanaOraligi, yetishmayotganlar } from '../lib/ijro-tayyorla';
import { labYetishmaydi, LAB_TALAB_NOM, aktSifatMuammolari, aktDublikatlari, AKT_SIFAT_NOM } from '../lib/ijro-qoida';
import { zipSync } from 'fflate';
import { AosrYetishmaydi } from './AosrYetishmaydi';
import { AosrOmmaviy } from './AosrOmmaviy';
import { dalilManbaOl, dalilniBiriktir } from '../lib/hujjat-paket/aosr-dalil';
import { saqlashOgohlari, ogohMatni, qatorSmetaHajmlariOl } from '../lib/hujjat-paket/aosr-ogoh';
import { UlashilganBelgi, UlashilganOptionlar, useUlashilganTanlov } from '../components/ulashilgan-tanlov';
const UlashilganAosr = lazy(() => import('./UlashilganAosr'));
import { AosrReestrXulosa, AosrTekshiruvPaneli, topilmaMatni } from './AosrTekshiruvPaneli';
import { aosrReestrTekshir, aosrTekshir, faqatIshlar } from '../lib/aosr-tekshiruv';
import { AosrTaklif } from './AosrTaklif';
import { obyektZakazchikNomi } from '../lib/pto-markazi/obyekt-zakazchik';
import { obyektImzochiSaqla, obyektImzochilarOl, type ImzochiRol } from '../api/obyekt-imzochi';
import { useSearchParams } from 'react-router-dom';
import { ZakazchigaYuborish } from '../admin/zakazchik/ZakazchigaYuborish';
import { KorikChaqiruv } from '../admin/zakazchik/KorikChaqiruv';
import { HolatBelgi } from '../admin/zakazchik/tomon-ui';
import { taqdimlarOl, type TaqdimHolat } from '../api/t2-tomon';
import { aosrTaqdimHolatlari } from '../lib/aosr-yuborilgan';
import { AosrFotoBiriktir } from '../admin/nazorat/AosrFotoBiriktir';
import { AosrImzoPanel } from './AosrImzoPanel';
import { AosrToliqlik } from './AosrToliqlik';
import { useSahifaKontekst } from '../lib/jarvis/useSahifaKontekst';
import { sahifaHolati } from '../lib/jarvis/sahifa-kontekst';
import { AiSon } from '../umumiy/ui/AiKorsatkich';
import { AosrTahrirForma } from './AosrTahrirForma';
import { AosrGeneratorSinx } from './AosrGeneratorSinx';
import { AosrSkanTugma } from './AosrFaylTugma';
import { aosrPdfYasa } from '../lib/aosr-pdf';
import { pdfQrHavolasi } from '../api/t2-nashr';
import type { NashrMeta } from '../lib/imzo/nashr';
import { aosrSanaXatosi, AOSR_SANA_XATO_MATNI, bugunToshkent } from '../lib/aosr-sana';
import { aosrFaylniSaqla } from '../api/t2-aosr-imzo';
import { AosrChizmaTanlash } from '../admin/loyihachi/AosrChizmaTanlash';
import { OpsKpi, OpsKpiQator, OpsTablar } from '../components/kompaniya-ops/OpsUi';
import { LabIlova } from '../admin/laboratoriya/LabIlova';
import { SinovSorovYubor, type SorovKontekst } from '../admin/laboratoriya/SinovSorovYubor';
import { SorovlarRoyxati } from '../admin/laboratoriya/SorovlarRoyxati';
import { aosrSinovHolatiOl, type AosrSinovHolati } from '../api/t2-lab-sorov';
import { aosrSinovMatni } from '../lib/laboratoriya/sinov-maslahat';
import { ZanjirChizigi } from '../admin/components/ZanjirChizigi';
import { AktIshTanlash } from './AktIshTanlash';

const ROL_NOMI: Record<string, string> = {
  smo: 'Qurilish-montaj tashkiloti (СМО)', subpudratchi: 'Subpudratchi', bosh_pudratchi: 'Bosh pudratchi',
  texnadzor: 'Texnik nazorat (buyurtmachi)', loyihachi: 'Loyihachi (avtorlik nazorati)', boshqa: 'Boshqa',
};
const TUR_NOMI: Record<AosrV2['tur'], string> = { aosr: 'АОСР (yashirin ishlar)', oraliq_qabul: 'Oraliq qabul (mas’ul konstruksiyalar)', sinov: 'Sinov akti', ustanovka: 'Uskuna oʻrnatish akti (АУ)' };
const HOLAT_NOMI: Record<string, string> = { yangi: 'Qoralama', tasdiqlangan: 'Tasdiqlangan', qogoz: 'Imzo belgisi (qog‘ozda)', bekor: 'Bekor' };

const inp = 'w-full h-8 px-2 text-[13px]';
const inpKop = 'w-full px-2 py-1.5 text-[13px]';
const lbl = 'mb-0.5 block text-[11.5px] font-medium text-text-dim';
const HOLAT_STAMP: Record<string, string> = { yangi: 'fz-stamp--draft', tasdiqlangan: 'fz-stamp--ok', qogoz: 'fz-stamp--frozen', bekor: 'fz-stamp--danger' };
const NATIJA_STAMP: Record<string, string> = { mos: 'fz-stamp--ok', mos_emas: 'fz-stamp--danger', kutilmoqda: 'fz-stamp--warn' };

type AktForma = AosrMalumot & { id?: number; versiya?: number };
/** Reestrdagi akt → forma (bekor qilingani ochilsa, saqlashda yangidan «yangi» bo'ladi). */
const aktFormaga = (a: AosrV2): AktForma => ({ ...a, komissiya: Array.isArray(a.komissiya) ? a.komissiya : [], holat: a.holat === 'bekor' ? 'yangi' : a.holat });

/** Ro'yxat belgisi: qoralama АОСР qarshi tomonga yuborilgan bo'lsa — «Qoralama» emas, taqdim holati (yuborilgan / qaror). */
function aktHolatBelgisi(a: AosrV2, taqdim: TaqdimHolat | undefined) {
  const holat = a.holat;
  if (holat === 'yangi' && taqdim) return <HolatBelgi holat={taqdim} turi="taqdim" />;
  /* «Imzolangan» faqat skan bilan: belgi bor-u skan bo'lmasa — shunday deb aytiladi (saqlangan holat o'zgarmaydi). */
  const imzo = imzoHolati(a);
  if (imzo !== 'belgisiz') return <span className={`fz-stamp ${imzo === 'imzolangan' ? 'fz-stamp--ok' : 'fz-stamp--warn'}`} data-testid="aosr-imzo-holat">{t(IMZO_HOLAT_NOM[imzo])}</span>;
  return <span className={`fz-stamp ${HOLAT_STAMP[holat] ?? ''}`}>{t(HOLAT_NOMI[holat] ?? holat)}</span>;
}

export default function TestAosr() {
  const { joriy } = useKompaniya();
  const kompaniyaId = joriy?.id ?? null;
  /* Obyekt: ?obyekt= (qadam chizig'i/boshqa sahifalardan) — birinchi obyektga o'zi tushmaydi (audit 47). */
  const [qidiruv, setQidiruv] = useSearchParams();
  const urlObyekt = Number(qidiruv.get('obyekt')) || null;
  /* «Oyni topshirish → Tuzatish» shu oyga olib keladi. */
  const oyUrl = /^\d{4}-\d{2}$/.test(qidiruv.get('oy') ?? '') ? qidiruv.get('oy')! : null;
  const urlQator = Number(qidiruv.get('qator')) || null;
  /** «?akt=» - aynan shu akt ochiladi (bir marta). */
  const urlAkt = useRef(Number(qidiruv.get('akt')) || null);
  const [varaq, setVaraq] = useState<'akt' | 'lab'>('akt');
  const [obyektlar, setObyektlar] = useState<T2Obyekt[]>([]);
  const [obyektId, setObyektId] = useGlobalObyektId(); // yagona yuqori tanlov (navigatsiya oqimi)
  const ws = usePTOWorkspace();
  const ulashilgan = useUlashilganTanlov(kompaniyaId);
  /* O'z obyekti YO'Q (ro'yxat o'qildi va bo'sh) — texnik nazorat va h.k.: ulashilgan obyektlar ko'rinishi. */
  const [ozYoq, setOzYoq] = useState<number | null>(null);
  const [aktlar, setAktlar] = useState<AosrV2[]>([]);
  const [coverageXom, setCoverage] = useState<AosrCoverage[]>([]);
  const [protokollar, setProtokollar] = useState<LabProtokol[]>([]);
  const [lablar, setLablar] = useState<Kontragent[]>([]);
  const [belgilangan, setBelgilangan] = useState<Set<number>>(new Set());
  const [forma, setForma] = useState<AktForma | null>(null);
  const [pForma, setPForma] = useState<(LabProtokolMalumot & { id?: number; versiya?: number; aosr_ids?: number[] }) | null>(null);
  const [yuklanmoqda, setYuklanmoqda] = useState(false);
  /** Asosiy ro'yxat bir marta o'qildi (zanjir chizig'i shundan keyin so'raydi — og'ir so'rovlar parallel yig'ilib qolmasin). */
  const [yuklandi, setYuklandi] = useState(false);
  /** O'qilmagan qism: «0» yoki «hammasida bor» emas, «o'qilmadi» deyiladi (NULL ≠ 0). */
  const [oqishXato, setOqishXato] = useState({ akt: false, ish: false, lab: false });
  /** Javoblar raqami: obyekt almashgach kech kelgan javob yangi obyekt ustiga yozilmasin. */
  const oqishRaqam = useRef(0);
  const [saqlanmoqda, setSaqlanmoqda] = useState(false);
  const [saqlashXato, setSaqlashXato] = useState<string | null>(null);
  /** Hozirgina saqlangan akt: ro'yxat yangilangach ko'rsatiladi va fokuslanadi. */
  const [saqlandi, setSaqlandi] = useState<{ id: number; raqam: string; bogsiz?: boolean } | null>(null);
  /** «Saqlash» yangi aktga ish tanlanmagani uchun to'xtadi: forma ishni so'raydi. */
  const [ishSorov, setIshSorov] = useState(false);
  /** Yangi yaratilgan akt id si — ro'yxatdan o'qilishi bilan ochiladi. */
  const ochiladi = useRef<number | null>(null);
  const [faqatAktsiz, setFaqatAktsiz] = useState(false);
  const [qatorMeta, setQatorMeta] = useState<QatorMetaYozuv[]>([]);
  // Resurs belgisi smeta daraxtidagi turdan (kategoriyasiz material ish bilan adashmasin).
  const [bog, setBog] = useState<Map<number, number[]>>(new Map());
  // Oraliq qabul / sinov akti yashirin ish aktining o'rnini bosmaydi (aosrQamrovi).
  const coverage = useMemo(() => aosrQamrovi(coverageTurBilan(coverageXom, qatorMeta), aktlar, bog), [coverageXom, qatorMeta, aktlar, bog]);
  const [bekorKorsat, setBekorKorsat] = useState(false);
  const [paketBand, setPaketBand] = useState(false);
  /** «Sanasiz chop etish» — akt/boshlanish/tugash sanalari bo'sh (egasi o'zi qo'yadi). */
  const [sanasiz, setSanasiz] = useState(false);
  /** Zanjirli qoralama paneli (belgilangan ishlardan bosqichlar zanjiri). */
  const [zanjirOchiq, setZanjirOchiq] = useState(false);
  /** Akt → qator → bog'langan hajm (ijro hajm hisobi ilovasi uchun). */
  const [bogHajm, setBogHajm] = useState<Map<number, Map<number, number | null>>>(new Map());
  /** Kirish nazorati (material sifat hujjatlari): akt matni va ilova raqamlari uchun; o'qilmasa — bo'sh. */
  const [nazorat, setNazorat] = useState<NazoratYozuv[]>([]);
  useEffect(() => {
    setNazorat([]);
    if (!kompaniyaId || !obyektId) return;
    let faol = true;
    void nazoratRoyxatOl(kompaniyaId, obyektId).then((n) => { if (faol && n.ok) setNazorat(n.data.yozuvlar); }).catch(() => {});
    return () => { faol = false; };
  }, [kompaniyaId, obyektId]);
  const otaOf = useMemo(() => new Map(qatorMeta.map((m) => [m.id, m.ota_id] as const)), [qatorMeta]);
  /** Reestr/paket sarlavhasidagi «Заказчик» — obyekt shartnomasidan (bo'sh qoldirilmasin). */
  const [zakazchikNomi, setZakazchikNomi] = useState<string | null>(null);
  useEffect(() => {
    setZakazchikNomi(null);
    if (!kompaniyaId || !obyektId) return;
    let faol = true;
    void obyektZakazchikNomi(kompaniyaId, obyektId).then((n) => { if (faol) setZakazchikNomi(n); });
    return () => { faol = false; };
  }, [kompaniyaId, obyektId]);
  /* Sinov so'rovlari (laboratoriya): АОСР bo'yicha holat (bloklangan / kutilmoqda), so'rov formasi, ro'yxat yangilanishi. */
  const [sinovHolat, setSinovHolat] = useState<Map<number, AosrSinovHolati>>(new Map());
  /* Qarshi tomonga yuborilgan АОСР lar: ro'yxatda «Qoralama» o'rniga taqdim holati ko'rinadi. */
  const [yuborilgan, setYuborilgan] = useState<Map<number, TaqdimHolat>>(new Map());
  const [sorovKontekst, setSorovKontekst] = useState<SorovKontekst | null>(null);
  const [sorovYangila, setSorovYangila] = useState(0);

  useEffect(() => {
    if (!kompaniyaId) { setObyektlar([]); return; }
    sbT2ObyektlarOlKomp(kompaniyaId).then((r) => {
      const q = r.ok ? r.qatorlar ?? [] : [];
      setObyektlar(q);
      setOzYoq(r.ok && !q.length ? kompaniyaId : null);
      setObyektId((eski) => (eski && q.some((o) => o.id === eski) ? eski : urlObyekt && q.some((o) => o.id === urlObyekt) ? urlObyekt : q[0]?.id ?? null));
    });
    sbKontragentlarOl(kompaniyaId).then((r) => { setLablar((r.qatorlar ?? []).filter((k) => k.mavqe === 'laboratoriya')); setBoshqaKontragent((r.qatorlar ?? []).filter((k) => k.mavqe !== 'laboratoriya' && !!k.inn?.trim())); });
  // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [kompaniyaId]);

  const yukla = () => {
    if (!obyektId || !kompaniyaId) return;
    const raqam = ++oqishRaqam.current;
    setYuklanmoqda(true);
    Promise.all([sbAosrV2Ol(kompaniyaId, obyektId), sbAosrCoverageOl(obyektId), sbLabProtokollarOl(kompaniyaId, obyektId)]).then(([a, c, p]) => {
      if (raqam !== oqishRaqam.current) return;
      setYuklanmoqda(false); setYuklandi(true);
      /* ok bo'lib ro'yxat kelmasa ham — o'qilmagan. */
      const yaxshi = (x: { ok: boolean; qatorlar?: unknown }) => x.ok && (x.qatorlar === undefined || Array.isArray(x.qatorlar));
      setOqishXato({ akt: !yaxshi(a), ish: !yaxshi(c), lab: !yaxshi(p) });
      const aq = yaxshi(a) ? a.qatorlar ?? [] : [];
      setAktlar(aq);
      setCoverage(yaxshi(c) ? c.qatorlar ?? [] : []);
      // Tartib uchun razdel ma'lumoti (olinmasa — faqat sana bo'yicha tartib).
      void Promise.all([sbQatorMetaOl(obyektId), sbAosrBogOl(kompaniyaId, aq.map((x) => x.id)), sbAosrBogHajmOl(kompaniyaId, aq.map((x) => x.id))]).then(([m, b, h]) => { setQatorMeta(m); setBog(b); setBogHajm(h); });
      setProtokollar(yaxshi(p) ? p.qatorlar ?? [] : []);
      void aosrSinovHolatiOl(kompaniyaId, obyektId).then((s) => setSinovHolat(new Map((s.ok ? s.natija : []).map((x) => [x.aosr_id, x] as const))));
      /* Qayta o'qish (ierarxiya kech keldi, ilova yangilandi) belgini o'chirmaydi: aks holda akt ishsiz saqlanardi. Faqat ro'yxatdan chiqib ketgan ish olinadi. */
      if (yaxshi(c)) setBelgilangan((s) => { const bor = new Set((c.qatorlar ?? []).map((x) => x.qator_id)); const n = [...s].filter((x) => bor.has(x)); return n.length === s.size ? s : new Set(n); });
      void taqdimlarOl(kompaniyaId, { yonalish: 'yuborilgan' }).then((q) => setYuborilgan(aosrTaqdimHolatlari(q.ok ? q.natija : [])));
    }).catch(() => {
      if (raqam !== oqishRaqam.current) return;
      setYuklanmoqda(false); setYuklandi(true); setOqishXato({ akt: true, ish: true, lab: true });
      setAktlar([]); setCoverage([]); setProtokollar([]);
    });
  };
  // eslint-disable-next-line react-hooks/exhaustive-deps
  /* Obyektlar ro'yxati (og'ir t2_obyekt_jami view) hali yuklanayotgan bo'lsa — sahifa so'rovlari kutadi: parallel og'ir so'rovlar serverni to'ldirib 60 s vaqt chegarasiga olib kelardi. */
  const ierarxiyaYuklanmoqda = ws.isProvider && !!ws.loading?.hierarchy;
  useEffect(() => {
    oqishRaqam.current++;
    ochiladi.current = null;
    setYuklandi(false); setForma(null); setPForma(null); setSaqlandi(null);setOqishXato({ akt: false, ish: false, lab: false });
    setAktlar([]); setCoverage([]); setProtokollar([]); setQatorMeta([]); setBelgilangan(new Set()); setIshSorov(false);
  }, [obyektId, kompaniyaId]);
  useEffect(() => { if (!ierarxiyaYuklanmoqda) yukla(); }, [obyektId, kompaniyaId, ierarxiyaYuklanmoqda]);

  const faolAktlar = aktlar.filter((a) => a.holat !== 'bekor');
  const sonlar = aktSoni(aktlar); // haqiqiy aktlar; avtomatik qoralama alohida
  /* Reestr tartibi (bir xil hamma joyda): razdel tartibi → ish sanasi → raqam; laboratoriya talabi kalit so'z qoidasidan. */
  const rz = useMemo(() => razdelXaritasi(qatorMeta), [qatorMeta]);
  const tartibMeta = useMemo(() => new Map(aktlar.map((a) => [a.id, aosrTartibMeta(a, bog.get(a.id) ?? [], rz)] as const)), [aktlar, bog, rz]);
  const labYoq = useMemo(() => new Map(aktlar.map((a) => [a.id, labYetishmaydi(a, protokollar.filter((p) => p.aosr_ids?.includes(a.id)).map((p) => p.sinov_turi))] as const)), [aktlar, protokollar]);
  const tartiblangan = useMemo(() => aosrTartibla(aktlar.filter((a) => bekorKorsat || a.holat !== 'bekor'), tartibMeta), [aktlar, tartibMeta, bekorKorsat]);
  const korinadiganAktlar = oyUrl ? tartiblangan.filter((a) => String(a.sana ?? '').startsWith(oyUrl)) : tartiblangan;
  const raqamHolati = useMemo(() => raqamTekshiruv(faolAktlar, aktlar.filter((a) => a.holat === 'bekor')), [aktlar]); // eslint-disable-line react-hooks/exhaustive-deps
  const sifat = useMemo(() => new Map(aktlar.map((a) => [a.id, aktSifatMuammolari(a)] as const)), [aktlar]);
  const dublikat = useMemo(() => new Set(aktDublikatlari(aktlar)), [aktlar]);
  const tartibNomi = useMemo(() => { const m = new Map<number, number>(); let n = 0; for (const a of tartiblangan) if (a.holat !== 'bekor') m.set(a.id, ++n); return m; }, [tartiblangan]);
  const reestrTartib = useMemo(() => new Map([...tartibMeta].map(([id, m]) => [id, { ...m, labYetishmaydi: labYoq.get(id) ?? [] }] as const)), [tartibMeta, labYoq]);
  const guruhlar = useMemo(() => yetishmayotganlar(coverage, qatorMeta), [coverage, qatorMeta]);
  /* A-12: qamrov faqat ISHLAR bo'yicha — material/uskuna qatorlari sanalmaydi. */
  const ishCoverage = useMemo(() => faqatIshlar(coverage), [coverage]);
  /* Akt hajmi ↔ fakt. Biror aktning hajmlari kelmagan bo'lsa (o'qish uzilgan) — hech qanday xulosa chiqarilmaydi. */
  const aktHajm = useMemo(() => aktHajmlari({
    aktlar: aktlar.map((a) => ({ id: a.id, holat: a.holat, tur: a.tur, qoralama: !!qoralamaSababi(a) })), bog,
    hajm: [...bog].every(([id, q]) => !q.length || bogHajm.has(id)) ? bogHajm : null,
    qamrov: ishCoverage, faolIshlar: new Set(faolIshQatorlari(qatorMeta).keys()),
  }), [aktlar, bog, bogHajm, ishCoverage, qatorMeta]);
  const yashirinAktsiz = ishCoverage.filter((c) => c.yashirin && !c.akt_bor).length;
  /* Faqat muvaffaqiyatli o'qilgan ma'lumot sanaladi; yuklanmagan yoki o'qilmagan — noma'lum. */
  const ishTayyor = yuklandi && !oqishXato.ish;
  const aktTayyor = yuklandi && !oqishXato.akt;
  const oqilmadi = yuklandi && (oqishXato.akt || oqishXato.ish || oqishXato.lab);
  const nomalumOst = (xato: boolean) => (yuklandi && xato ? t('o‘qilmadi') : t('o‘qilmoqda…'));

  /* YANGI akt saqlangach ro'yxatdan o'qilgan nusxasi o'zi ochiladi (bir marta; boshqa forma ochiq bo'lsa tegilmaydi). */
  useEffect(() => {
    if (yuklanmoqda) return;
    if (urlAkt.current != null && aktlar.some((x) => x.id === urlAkt.current)) { ochiladi.current = urlAkt.current; urlAkt.current = null; }
    if (ochiladi.current == null) return;
    const a = aktlar.find((x) => x.id === ochiladi.current);
    if (!a) return;
    ochiladi.current = null;
    setForma((x) => x ?? aktFormaga(a));
  }, [yuklanmoqda, aktlar]);
  /* Saqlangandan keyin: ro'yxat yangilangach yangi akt ko'rinadigan joyga suriladi va fokuslanadi. */
  useEffect(() => {
    if (!saqlandi || yuklanmoqda || forma) return;
    const el = document.getElementById(`aosr-akt-${saqlandi.id}`);
    el?.scrollIntoView?.({ behavior: 'smooth', block: 'center' });
    el?.focus?.();
  }, [saqlandi, yuklanmoqda, aktlar, forma]);
  /* WP-16: АОСР tekshiruvi (bloklamaydi). Kontekst: bog'langan qatorlar, fakt hajmi, laboratoriya talabi. */
  const tekshiruvKontekst = useMemo(() => ({
    bogQatorlar: bog.size ? bog : undefined,
    faktHajm: new Map(coverage.map((c) => [c.qator_id, c.fakt_hajm == null ? null : Number(c.fakt_hajm)] as const)),
    labYetishmaydi: new Map([...labYoq].map(([id, v]) => [id, v as readonly string[]] as const)),
  }), [bog, coverage, labYoq]);
  const tekshiruv = useMemo(() => aosrReestrTekshir(Array.isArray(aktlar) ? aktlar : [], tekshiruvKontekst), [aktlar, tekshiruvKontekst]);
  const korinadiganIshlar = faqatAktsiz ? coverage.filter((c) => !c.akt_bor) : coverage;

  /** Imzochilar (t2_obyekt_imzochi) bo'sh bo'lsa — shu formada bir marta kiritiladi. */
  const [imzochiForma, setImzochiForma] = useState<{ rol: ImzochiRol; fio: string; lavozim: string }>({ rol: 'texnadzor', fio: '', lavozim: '' });
  const imzochiniSaqla = async () => {
    if (!kompaniyaId || !obyektId) return;
    if (!imzochiForma.fio.trim()) { toast(t('F.I.Sh. ni kiriting'), 'warn'); return; }
    const r = await obyektImzochiSaqla(kompaniyaId, obyektId, imzochiForma.rol, 'obyekt', null, { fio: imzochiForma.fio.trim(), lavozim: imzochiForma.lavozim.trim() || null });
    if (!r.ok) { toast(r.error || t('Xato'), 'danger'); return; }
    // Formadagi mos bo'sh komissiya a'zosiga ham qo'yiladi (shu akt uchun darhol ko'rinsin).
    setForma((x) => (x ? { ...x, komissiya: (x.komissiya ?? []).map((k) => (k.rol === imzochiForma.rol && !String(k.fio ?? '').trim() ? { ...k, fio: imzochiForma.fio.trim(), lavozim: k.lavozim || imzochiForma.lavozim.trim() || undefined } : k)) } : x));
    if (barqaror.current) barqaror.current.imzochiSiz = false;
    toast(t('✓ Imzochi obyekt uchun saqlandi'), 'ok');
  };

  /** Komissiya roli → reestr roli (reestrga saqlanadigan imzochi); boshqa rollar (masalan «boshqa») reestrga yozilmaydi. */
  const imzochiRoli = (rol: string): ImzochiRol | null => (rol === 'smo' || rol === 'bosh_pudratchi' ? 'pudratchi' : rol === 'subpudratchi' || rol === 'texnadzor' || rol === 'loyihachi' ? rol : null);
  /** Qo'lda bir marta kiritilgan komissiya a'zosi → obyekt reestriga (keyingi barcha aktlarda o'zi chiqadi; faqat «O'zgartirish» qoladi). */
  const azoniReestrgaSaqla = async (k: AosrKomissiyaYozuv) => {
    const rol = imzochiRoli(k.rol);
    if (!kompaniyaId || !obyektId || !rol) return;
    const r = await obyektImzochiSaqla(kompaniyaId, obyektId, rol, 'obyekt', null, { tashkilot: k.tashkilot?.trim() || null, lavozim: k.lavozim?.trim() || null, fio: k.fio?.trim() || null });
    if (!r.ok) { toast(r.error || t('Xato'), 'danger'); return; }
    setAktToldi((x) => (x ? { reestrdan: [...x.reestrdan, k.rol] } : x));
    toast(t('✓ Imzochi obyekt uchun saqlandi'), 'ok');
  };
  /** Obyekt manzili (eksport sarlavhasida nomdan keyin chiqadi); o'qilmasa — bo'sh. */
  const [obyektManzil, setObyektManzil] = useState<string | null>(null);
  useEffect(() => {
    setObyektManzil(null);
    if (!obyektId) return;
    let faol = true;
    void sbObyektManzilOl(obyektId).then((m) => { if (faol) setObyektManzil(m); });
    return () => { faol = false; };
  }, [obyektId]);

  /** Oxirgi aktning komissiyasi — yangi akt uchun sukut (har safar qayta yozmaslik uchun). */
  const oxirgiKomissiya = (): AosrKomissiyaYozuv[] => {
    const a = namunaAkt(faolAktlar.filter((x) => Array.isArray(x.komissiya) && x.komissiya.length));
    return a ? a.komissiya.map((k) => ({ ...k })) : aosrKomissiyaTartibi('subpudratchisiz', []).map((k) => ({ rol: String(k.rol) }));
  };
  const keyingiRaqam = () => String(keyingiAosrRaqam(aktlar));

  /** Yangi qoralama ma'lumotdan o'zi to'ldirilgach — «yetishmaydi» ajratiladi (reestrdan kelgan komissiya rollari bilan). */
  const [aktToldi, setAktToldi] = useState<{ reestrdan: string[] } | null>(null);
  const yetRoyxat: string[] = forma && !forma.id && aktToldi ? qoralamaYetishmaydi(forma) : [];
  const yetKalit = new Set(yetRoyxat);
  /* Forma ochiq turganda sariq bloklar yozish paytida yo'qolib maydonlarni surmasin (ism pastdagi qatorga tushardi):
   * banner ro'yxati kamaymaydi (to'lgani chizib qo'yiladi), imzochi taklifi forma ochilgandagi holatida qoladi. */
  const barqaror = useRef<{ yet: Set<string>; imzochiSiz: boolean } | null>(null);
  if (!forma || forma.id) barqaror.current = null;
  else {
    barqaror.current ??= { yet: new Set<string>(), imzochiSiz: (forma.komissiya ?? []).every((k) => !String(k.fio ?? '').trim()) };
    for (const k of yetKalit) barqaror.current.yet.add(k);
  }
  const yet = (k: string) => (yetKalit.has(k) ? ' !border-warn' : '');
  const YET_NOMI: Record<string, string> = { loyiha_tashkiloti: 'Loyiha tashkiloti', sanalar: 'Ish sanalari', keyingi_ishlar: 'Keyingi ish', materiallar: 'Materiallar' };
  const yetNomi = (k: string) => (k.startsWith('komissiya.') ? t('{rol} — F.I.Sh.', { rol: t(ROL_NOMI[k.slice(10)] ?? k.slice(10)) }) : t(YET_NOMI[k] ?? k));

  /**
   * «Ishlarni tanla → tayyor qoralama»: komissiya (razdel → obyekt → loyiha reestri, oxirgi akt faqat zaxira), ish sanalari (fakt min/max),
   * akt sanasi (oxirgi fakt sanasi yoki bugun, Toshkent), loyiha tashkiloti, keyingi ish, materiallar o'zi to'ladi. Forma darhol ochiladi;
   * ma'lumot kelgach faqat TEGILMAGAN maydonlar almashadi (foydalanuvchi yozganini bosmaydi).
   */
  const yangiAkt = async (tanlanganlardan: boolean, tur: AktForma['tur'] = 'aosr') => {
    /* Hajmli akti bor ish: matnga faktning AKTSIZ QOLGAN qismi tushadi (faqat АОСР uchun — oraliq qabul alohida akt). */
    const tanlangan = tanlanganlardan ? coverage.filter((c) => belgilangan.has(c.qator_id)) : [];
    const q = tur === 'aosr' ? qolganHajmBilan(tanlangan, aktHajm) : tanlangan;
    const oxirgi = namunaAkt(faolAktlar);
    const asos: AktForma = {
      tur, raqam: keyingiRaqam(), sana: bugunToshkent(), blank_varianti: oxirgi?.blank_varianti ?? 'subpudratchisiz',
      loyiha_tashkiloti: oxirgi?.loyiha_tashkiloti ?? '', chetlanishlar: 'Нет', komissiya: oxirgiKomissiya(),
      ...(q.length ? qoralamaTanlangandan(q) : {}),
    };
    setForma(asos); setAktToldi(null); setIshSorov(false);
    if (!q.length || !kompaniyaId || !obyektId) return;
    try {
      const ids = q.map((c) => c.qator_id);
      const razdellar = new Set(ids.map((id) => rz.get(id)?.id ?? null));
      const razdel = razdellar.size === 1 ? rz.get(ids[0]) ?? null : null;
      const [fakt, imzo] = await Promise.all([
        sbFaktSanalarOl(obyektId, ids).catch(() => ({ links: [], aktlar: [] })),
        obyektImzochilarOl(kompaniyaId, obyektId, razdel?.id ?? null).catch(() => null),
      ]);
      const imzochilar = imzo && imzo.ok ? imzo.natija.imzochilar : null;
      const sukut = oxirgi ? { komissiya: Array.isArray(oxirgi.komissiya) ? oxirgi.komissiya.map((k) => ({ ...k })) : undefined, blank: oxirgi.blank_varianti, loyihaTashkiloti: oxirgi.loyiha_tashkiloti } : undefined;
      const m = qoralamaGuruhdan({ nom: razdel?.nom ?? '', resurslar: [] }, q, {
        raqam: asos.raqam ?? '', sanalar: sanaOraligi(ids, fakt.links, fakt.aktlar), imzochilar, sukut, bugun: bugunToshkent(), keyingiIshlar: keyingiIshNomi(q, coverage, qatorMeta), nazorat, otaOf,
      });
      setForma((x) => {
        if (!x || x.id) return x;
        const tegilmagan = (k: keyof AktForma) => JSON.stringify(x[k] ?? null) === JSON.stringify(asos[k] ?? null);
        return {
          ...x,
          sana: tegilmagan('sana') ? m.sana : x.sana,
          boshlanish_sana: x.boshlanish_sana || m.boshlanish_sana, tugash_sana: x.tugash_sana || m.tugash_sana,
          blank_varianti: tegilmagan('blank_varianti') ? m.blank_varianti : x.blank_varianti,
          loyiha_tashkiloti: tegilmagan('loyiha_tashkiloti') ? m.loyiha_tashkiloti : x.loyiha_tashkiloti,
          komissiya: tegilmagan('komissiya') ? m.komissiya : x.komissiya,
          materiallar: tegilmagan('materiallar') ? m.materiallar : x.materiallar,
          keyingi_ishlar: String(x.keyingi_ishlar ?? '').trim() ? x.keyingi_ishlar : m.keyingi_ishlar,
        };
      });
      setAktToldi({ reestrdan: imzochilar ? komissiyaImzochilardan(imzochilar).komissiya.filter((k) => String(k.fio ?? '').trim()).map((k) => k.rol) : [] });
    } catch { setAktToldi({ reestrdan: [] }); }
  };

  /* Forma ochilganda ko'rinishga suriladi (audit 74: forma sahifa pastida ochilib, foydalanuvchi ko'rmasdi). */
  const formaOchiq = forma !== null;
  useEffect(() => { if (formaOchiq) document.getElementById('aosr-akt-forma')?.scrollIntoView?.({ behavior: 'smooth', block: 'nearest' }); }, [formaOchiq]);

  const almash = (id: number) => setBelgilangan((s) => { const n = new Set(s); if (n.has(id)) n.delete(id); else n.add(id); return n; });

  const saqla = async (ishsiz = false) => {
    if (!forma || !obyektId || !kompaniyaId) return;
    if (!String(forma.ish_nomi ?? '').trim()) { toast(t('Ish nomini kiriting'), 'warn'); return; }
    const sanaXato = aosrSanaXatosi({ sana: forma.sana, boshlanish_sana: forma.boshlanish_sana, tugash_sana: forma.tugash_sana });
    if (sanaXato) { toast(t(AOSR_SANA_XATO_MATNI[sanaXato]), 'warn'); return; }
    /* Yangi akt ishsiz jim saqlanmaydi: avval ish so'raladi. Eski aktlarga tegilmaydi (ro'yxatda belgisi bor). */
    if (!forma.id && !belgilangan.size && !ishsiz) { setIshSorov(true); toast(t('Akt qaysi smeta ishiga yozilayotganini tanlang'), 'warn'); return; }
    if (ishsiz && !(await tasdiqSora({ sarlavha: t('Ishga bog‘lamasdan saqlash'), matn: t('Akt reestrda «Smeta ishiga bog‘lanmagan» bo‘lib turadi va hech qaysi ishni yopmaydi. Keyin ulash mumkin.'), tasdiqMatni: t('Bog‘lamasdan saqlash') }))) return;
    /* Saqlashdan oldingi tekshiruvlar: to'smaydi, so'raydi. Bog'lanadigan ishlar shu yerda qotiriladi. */
    const bogIdlar = forma.id ? bog.get(forma.id) ?? [] : Array.from(belgilangan);
    const smeta = await qatorSmetaHajmlariOl(bogIdlar);
    const ogoh = saqlashOgohlari({
      forma, aktlar, ortiqcha: coverage.filter((c) => bogIdlar.includes(c.qator_id)).map((c) => ({ nom: c.nom, fakt: c.fakt_hajm, smeta: smeta.get(c.qator_id) ?? null })),
    });
    /* Qoralamada imzochi bo'sh bo'lishi odatiy - u forma ostida ko'rinib turadi, oynani faqat xatolar ochadi. */
    if (ogoh.some((o) => o.kod !== 'imzochi_yoq') && !(await tasdiqSora({ sarlavha: t('Saqlashdan oldin tekshiring'), matn: ogoh.map(ogohMatni).join(' · '), tasdiqMatni: t('Baribir saqlash') }))) return;
    setSaqlanmoqda(true); setSaqlashXato(null); setSaqlandi(null);
    const { id, versiya, ...malumot } = forma;
    // «Tasdiqlangan» — qarshi tomon qarori natijasi: muallif yubormaydi (server ham rad etadi).
    if (malumot.holat === 'tasdiqlangan') delete malumot.holat;
    const r = await sbAosrYozV2({ kompaniyaId, obyektId, malumot, id, kutilganVersiya: versiya, operationId: id ? undefined : yangiOperationId() });
    if (!r.ok) {
      setSaqlanmoqda(false);
      const xato = r.sabab === 'versiya' ? t('Akt boshqa joyda o‘zgargan — qayta yuklang') : r.error || t('Xato');
      setSaqlashXato(xato); toast(xato, 'danger'); return;
    }
    // Yangi akt belgilangan ishlardan yaratilgan bo'lsa — ularni darhol bog'laymiz.
    let bogsiz = !id && !bogIdlar.length;
    if (!id && r.id && bogIdlar.length) {
      const b = await aktgaBogla(kompaniyaId, r.id, bogYozuvlari(malumot.ish_tavsifi, bogIdlar, coverage));
      if (b.ok && b.hajmsizSabab) toast(t('Ish ulandi, lekin akt hajmi yozilmadi: {x}', { x: t(b.hajmsizSabab) }), 'warn');
      if (!b.ok) { bogsiz = true; toast(t('Akt saqlandi, lekin ishlar bog‘lanmadi: {x}', { x: b.error || t('Xato') }), 'warn'); }
      else await dalilniBiriktir(kompaniyaId, r.id, bogIdlar, await dalilManbaOl(kompaniyaId, obyektId));
    }
    setSaqlanmoqda(false); setIshSorov(false);
    if (!bogsiz) toast(t('✓ Akt saqlandi'), 'ok');
    /* Bog'lash o'tmagan bo'lsa belgi qoladi: ochilgan aktga «Ochiq aktga ulash» bilan darrov ulanadi. */
    if (!id && !bogsiz) setBelgilangan(new Set());
    const yangiId = id ?? r.id;
    setSaqlandi(yangiId ? { id: yangiId, raqam: String(malumot.raqam ?? ''), bogsiz } : null);
    ochiladi.current = !id && yangiId ? yangiId : null;
    setForma(null);
    yukla();
  };

  /** Akt → eksport kirishi: blank maydonlari + ilovalar (ijro hajm hisobi, laboratoriya/sertifikat ro'yxati). */
  /** Hujjat chiqarishdan OLDIN: tekshiruv topilmalari soni (bloklamaydi — hujjat baribir chiqadi). */
  const eksportOgoh = (aktId: number) => {
    const x = (tekshiruv.akt.get(aktId) ?? []).filter((p) => p.daraja !== 'malumot');
    if (x.length) toast(t('Tekshiruv: {n} ta topilma — hujjat chiqadi, lekin akt formasida ko‘rib chiqing', { n: x.length }), 'warn');
  };
  const aktKirish = (a: AosrV2, logo: Awaited<ReturnType<typeof sbKompaniyaLogoOl>>): AosrKirish => {
    const qIds = bog.get(a.id) ?? [];
    const ishlar = qIds.map((id) => coverage.find((c) => c.qator_id === id)).filter((c): c is AosrCoverage => !!c);
    const ilova = {
      hajm: hajmQatorlari(ishlar, bogHajm.get(a.id) ?? null, ishlar.map((c) => c.qator_id)),
      lab: labIlovaQur(a, ishlar, { qatorlar: ishlar.filter((c) => resursKatmi(c.kat)), nazorat, ishOf: (id) => otaOf.get(id) }),
    };
    return {
    ilova,
    tur: a.tur, raqam: a.raqam, sana: a.sana, ishNomi: a.ish_nomi, obyektNomi: a.obyekt, obyektManzil,
    ishTavsifi: a.ish_tavsifi, smoNomi: joriy?.nom ?? null, loyihaTashkiloti: a.loyiha_tashkiloti,
    loyihaHujjati: a.loyiha_hujjati, materiallar: a.materiallar, chetlanishlar: a.chetlanishlar,
    boshlanishSana: a.boshlanish_sana, tugashSana: a.tugash_sana, keyingiIshlar: a.keyingi_ishlar,
    blankVarianti: a.blank_varianti, komissiya: a.komissiya ?? [],
    seriyaNom: a.seriya_nom ?? null, sinov: a.sinov ?? null,
    asosRaqam: a.asos_aosr_id ? aktlar.find((x) => x.id === a.asos_aosr_id)?.raqam ?? null : null,
    protokollar: protokollar.filter((p) => p.aosr_ids?.includes(a.id)).map((p) => ({
      raqam: p.raqam, sana: p.sana, laboratoriya: p.laboratoriya, sinovTuri: p.sinov_turi, natija: p.natija,
    })),
    logo: logo ? { base64: logo.data_b64, ext: logo.mime === 'image/png' ? 'png' : 'jpeg' } : null,
    };
  };
  /** Bitta akt egasining АКТ shablonida (xlsx). Eski «Excel (blank)» o'rniga (egasi qarori 2026-12-14); ilovalar alohida fayl. */
  const shablonBaytlari = async (a: AosrV2, logo: Awaited<ReturnType<typeof sbKompaniyaLogoOl>>) => {
    const k = aktKirish(a, logo);
    const { aosrShablonXlsx } = await import('../lib/aosr-shablon/yoz');
    return aosrShablonXlsx(sanasiz ? { ...k, sana: null, boshlanishSana: null, tugashSana: null } : k);
  };

  /* Bepul ko'rish (egasi 2026-12-25): shablonning aynan yuklab olinadigan baytlari ekranda; token olinmaydi, fayl berilmaydi, hech narsa yozilmaydi. */
  const [bepulNusxa, setBepulNusxa] = useState<{ bytes: Uint8Array; sarlavha: string } | null>(null);
  const korish = async (a: AosrV2) => {
    if (!kompaniyaId) { toast(t('Kompaniyani tanlang'), 'warn'); return; }
    try {
      const logo = await sbKompaniyaLogoOl(kompaniyaId);
      setBepulNusxa({ bytes: await shablonBaytlari(a, logo), sarlavha: `АОСР № ${a.raqam ?? '—'} · ${a.ish_nomi ?? ''}` });
    } catch (e) {
      toast(t('Ko‘rish nusxasi tuzilmadi: {x}', { x: e instanceof Error ? e.message : String(e) }), 'danger');
    }
  };

  /**
   * Ijro hujjati (AOSR) prorab tasdig'isiz chiqmaydi (WP-15, A-15): bog'langan ishlarning fakt qatorlarida tasdiq bo'lmasa, sabab ko'rsatiladi va
   * prorab (fakt.write) tasdiqlagandan keyingina davom etadi. Tekshiruv o'qilmasa - fail-closed (hujjat chiqmaydi). Server funksiyasi yo'q (migratsiya
   * qo'llanmagan) - eski xulq. Aktga hech qanday fakt bog'lanmagan bo'lsa tasdiqlanadigan narsa yo'q. Faqat fakt tasdig'i yoziladi, akt o'zgarmaydi.
   */
  const ijroTasdigi = async (royxat: readonly AosrV2[]): Promise<boolean> => {
    if (!kompaniyaId || !obyektId) return true;
    try {
      const idlar = royxat.map((a) => a.id).filter((x): x is number => typeof x === 'number');
      const tek = await ijroUchunTekshir(kompaniyaId, obyektId, qatorIdlariBirlash(await sbAosrBogOl(kompaniyaId, idlar), idlar));
      if ('yoq' in tek || tek.tozami) return true;
      const s = tek.sabablar;
      const sabab = [s.nomalum ? t('manbasi noma’lum: {n}', { n: s.nomalum }) : '', s.kelishilgan ? t('prorab bilan kelishilgan, tasdiqsiz: {n}', { n: s.kelishilgan }) : '', s.tasdiqsiz ? t('prorab tasdig‘isiz: {n}', { n: s.tasdiqsiz }) : ''].filter(Boolean).join('; ');
      const ok = await tasdiqSora({ sarlavha: t('Prorab tasdig‘i kerak'), matn: t('Ijro hujjati faktga tayanadi, lekin {n} ta fakt qatorini prorab tasdiqlamagan ({sabab}). Prorab tasdiqlasa hujjat chiqadi.', { n: tek.tasdiqsiz.length, sabab }), tasdiqMatni: t('Prorab tasdiqlaydi, davom etish') });
      if (!ok) return false;
      const w = await faktManbaTasdiq({ kompaniyaId, obyektId, qatorIdlar: tek.qatorIdlar, sabab: t('Ijro hujjati chiqarishdan oldin tasdiqlandi') });
      if ('ok' in w && w.ok) return true;
      toast('xato' in w ? w.xato : t('Prorab tasdig‘i yozilmadi'), 'danger');
      return false;
    } catch (e) {
      toast(t('Prorab tasdig‘i tekshirilmadi: {x}', { x: e instanceof Error ? e.message : String(e) }), 'danger');
      return false;
    }
  };

  /** QR shu akt yozuviga bog'lanadi: skaner qilinganda bekor bo'lgani yoki o'zgargani ko'rinadi. */
  const qrMeta = (a: AosrV2): NashrMeta => ({ turi: 'aosr', kompaniyaId, obyektId: obyektId ?? null, manba: { jadval: 't2_aosr', id: a.id } });
  /** «Pechat kitobi»: hamma faol aktlar (razdel tartibida) bitta xlsx da — har akt alohida varaq + ilovalari. Avto-qoralamalar kirmaydi. */
  const pechatKitobi = async () => {
    if (!kompaniyaId || !obyektId) { toast(t('Kompaniyani tanlang'), 'warn'); return; }
    const royxat = tartiblangan.filter((a) => a.holat !== 'bekor' && !qoralamaSababi(a));
    if (!royxat.length) { toast(t('Kitob uchun akt yo‘q'), 'warn'); return; }
    if (!(await ijroTasdigi(royxat))) return;
    setPaketBand(true);
    try {
      const logo = await sbKompaniyaLogoOl(kompaniyaId);
      const bytes = await aosrKitobExcel(royxat.map((a) => aktKirish(a, logo)), { sanasiz });
      const obyektNomi = obyektlar.find((o) => o.id === obyektId)?.nom ?? 'Объект';
      const tk = await hujjatTokenBilan({ kompaniyaId, bytes, hujjat: 'AOSR', sabab: `Печатная книга АОСР · ${obyektNomi} · ${royxat.length} акт`, obyekt: obyektId,
        /* Disk (A2): AOSR pechat kitobi obyekt bo'yicha bitta fayl; qayta yasalsa - yangi versiya. */
        ...(obyektId ? { disk: { turi: 'aosr' as const, obyektId, faylNomi: aosrKitobFaylNomi(obyektNomi, royxat.length, sanasiz ? null : new Date().toISOString().slice(0, 10)), manba: obyektHujjatManba({ tur: 'aosr', obyektId, obyekt: obyektNomi, oy: null }) } } : {}) }, () => {
        downloadBlob(bytes, aosrKitobFaylNomi(obyektNomi, royxat.length, sanasiz ? null : new Date().toISOString().slice(0, 10)));
      });
      if (!tk.ok) toast(tk.xabar, 'danger'); else if (tk.xabar) toast(tk.xabar, 'ok');
      else toast(t('✓ Pechat kitobi tayyor: {n} akt', { n: royxat.length }), 'ok');
    } catch (e) {
      toast(t('Kitob yasalmadi: {x}', { x: e instanceof Error ? e.message : String(e) }), 'danger');
    } finally { setPaketBand(false); }
  };

  /** Tizim o'zi yasagan (avto) qoralamalar: qarshi tomonga yuborilmagan, protokolsiz — bekor qilinadi (o'chirilmaydi, tarixda qoladi). */
  const avtoIdlar = useMemo(() => bekorQilsaBoladigan(aktlar, new Set(yuborilgan.keys())), [aktlar, yuborilgan]);
  const avtoBekor = async () => {
    if (!avtoIdlar.length) return;
    if (!(await tasdiqSora({ sarlavha: t('Avto-qoralamalarni bekor qilish'), matn: t('Tizim avtomatik yasagan {n} ta qoralama bekor qilinsinmi? (o‘chirilmaydi, tarixda qoladi; yuborilgan va protokolli aktlarga tegilmaydi)', { n: avtoIdlar.length }), tasdiqMatni: t('Bekor qilish'), xavfli: true }))) return;
    let ok = 0; let xato = '';
    for (const id of avtoIdlar) {
      const a = aktlar.find((x) => x.id === id);
      const r = await sbAosrBekor(id, a?.versiya);
      if (r.ok) ok++; else { xato = r.error || t('Xato'); break; }
    }
    if (ok) toast(t('✓ {n} ta avto-qoralama bekor qilindi', { n: ok }), 'ok');
    if (xato) toast(xato, 'danger');
    yukla();
  };

  /** АОСР PDF (6-ilova shakli): xlsx dan mavjud yagona PDF dvigateli orqali; token bilan beriladi, so'ng aktga biriktiriladi (pdf_url). */
  const pdf = async (a: AosrV2) => {
    if (!kompaniyaId) { toast(t('Kompaniyani tanlang'), 'warn'); return; }
    if (!(await ijroTasdigi([a]))) return;
    eksportOgoh(a.id);
    try {
      const logo = await sbKompaniyaLogoOl(kompaniyaId);
      const r = await aosrPdfYasa(aktKirish(a, logo), { sanasiz, qrHavola: (x, nom) => pdfQrHavolasi(x, nom, qrMeta(a)) });
      const tk = await hujjatTokenBilan({ kompaniyaId, bytes: r.xlsx, hujjat: 'AOSR', sabab: `АОСР PDF № ${a.raqam ?? ''} · ${a.obyekt ?? ''}`, obyekt: obyektId ?? undefined }, () => {
        downloadBlob(r.pdf, r.faylNomi, 'application/pdf');
      });
      if (!tk.ok) { toast(tk.xabar, 'danger'); return; }
      if (tk.xabar) toast(tk.xabar, 'ok');
      const s = await aosrFaylniSaqla({ kompaniyaId, aosrId: a.id, fayl: new File([r.pdf as BlobPart], r.faylNomi, { type: 'application/pdf' }), tur: 'pdf' });
      if (s.ok) yukla(); else toast(t('PDF yuklab olindi, lekin aktga biriktirilmadi: {x}', { x: s.xato }), 'warn');
    } catch (e) {
      toast(t('PDF yasalmadi: {x}', { x: e instanceof Error ? e.message : String(e) }), 'danger');
    }
  };

  /** Egasining АКТ shabloni (xlsx; ШНК 3.01.01-22 Прил.6): bitta akt — xlsx yoki PDF; token mavjud AOSR yo'li bilan. */
  const shablon = async (a: AosrV2, format: 'xlsx' | 'pdf') => {
    if (!kompaniyaId) { toast(t('Kompaniyani tanlang'), 'warn'); return; }
    if (!(await ijroTasdigi([a]))) return;
    eksportOgoh(a.id);
    try {
      const logo = await sbKompaniyaLogoOl(kompaniyaId);
      const kirish = aktKirish(a, logo);
      if (format === 'pdf') {
        const r = await (await import('../lib/aosr-shablon/pdf')).aosrShablonPdf(kirish, { sanasiz, qrHavola: (x, nom) => pdfQrHavolasi(x, nom, qrMeta(a)) });
        const tk = await hujjatTokenBilan({ kompaniyaId, bytes: r.xlsx, hujjat: 'AOSR', sabab: `АОСР PDF (шаблон) № ${a.raqam ?? ''} · ${a.obyekt ?? ''}`, obyekt: obyektId ?? undefined }, () => {
          downloadBlob(r.pdf, r.faylNomi, 'application/pdf');
        });
        if (!tk.ok) { toast(tk.xabar, 'danger'); return; }
        if (tk.xabar) toast(tk.xabar, 'ok');
        /* Shablon PDF ham aktga biriktiriladi: aks holda aktda «fayl yo'q» bo'lib qolar edi. «Sanasiz» nusxa biriktirilmaydi. */
        if (!sanasiz) {
          const s = await aosrFaylniSaqla({ kompaniyaId, aosrId: a.id, fayl: new File([r.pdf as BlobPart], r.faylNomi, { type: 'application/pdf' }), tur: 'pdf' });
          if (s.ok) yukla(); else toast(t('PDF yuklab olindi, lekin aktga biriktirilmadi: {x}', { x: s.xato }), 'warn');
        }
        return;
      }
      const bytes = await shablonBaytlari(a, logo);
      const nom = aosrFaylNomi(a.obyekt, a.raqam, sanasiz ? null : a.sana);
      const tk = await hujjatTokenBilan({ kompaniyaId, bytes, hujjat: 'AOSR', sabab: `АОСР (шаблон) № ${a.raqam ?? ''} · ${a.obyekt ?? ''}`, obyekt: obyektId ?? undefined,
        /* Disk (A2): har AOSR akti o'z fayli (kalit aosr_akt:<akt_id>); tahrirlanib qayta yasalsa - yangi versiya. */
        ...(obyektId && a.id ? { disk: { turi: 'aosr' as const, obyektId, faylNomi: nom, manba: { turi: 'aosr', id: Number(a.id), kalit: `aosr_akt:${a.id}`, nom: `AOSR №${a.raqam ?? a.id}${a.obyekt ? ` — ${a.obyekt}` : ''}` } } } : {}) }, () => {
        downloadBlob(bytes, nom, undefined, qrMeta(a)); // tizim imzosi shu yo'lda qo'yiladi
      });
      if (!tk.ok) toast(tk.xabar, 'danger'); else if (tk.xabar) toast(tk.xabar, 'ok');
    } catch (e) {
      toast(t('Shablon eksporti yasalmadi: {x}', { x: e instanceof Error ? e.message : String(e) }), 'danger');
    }
  };

  /** Ommaviy: hamma faol aktlar (tartib bo'yicha) shablonda, har biri alohida xlsx, bitta zip; bitta paket sifatida bir marta token. */
  const shablonZip = async () => {
    if (!kompaniyaId || !obyektId) { toast(t('Kompaniyani tanlang'), 'warn'); return; }
    const royxat = tartiblangan.filter((a) => a.holat !== 'bekor' && !qoralamaSababi(a));
    if (!royxat.length) { toast(t('Paket uchun akt yo‘q'), 'warn'); return; }
    if (!(await ijroTasdigi(royxat))) return;
    setPaketBand(true);
    try {
      const logo = await sbKompaniyaLogoOl(kompaniyaId);
      const { aosrShablonXlsx } = await import('../lib/aosr-shablon/yoz');
      const fayllar: Record<string, Uint8Array> = {}; const qrlar: Record<string, NashrMeta> = {};
      royxat.forEach((a, i) => {
        const k = aktKirish(a, logo);
        const nom = `${String(i + 1).padStart(3, '0')}_${aosrFaylNomi(a.obyekt, a.raqam, sanasiz ? null : a.sana)}`;
        qrlar[nom] = qrMeta(a);
        fayllar[nom] = aosrShablonXlsx(sanasiz ? { ...k, sana: null, boshlanishSana: null, tugashSana: null } : k);
      });
      const zip = zipSync(fayllar, { level: 6 });
      const obyektNomi = obyektlar.find((o) => o.id === obyektId)?.nom ?? 'Объект';
      const tk = await hujjatTokenBilan({ kompaniyaId, bytes: zip, hujjat: 'AOSR_PAKET', sabab: `АОСР (шаблон) · ${obyektNomi} · ${royxat.length} акт`, obyekt: obyektId, fayllar: Object.values(fayllar).map((b) => xlsxYacheykaSoni(b)) },
        () => downloadBlob(zip, `${obyektNomi.replace(/[\\/:*?"<>|]+/g, '_')}_АОСР_шаблон_${royxat.length}.zip`, 'application/zip', { fayllar: qrlar }));
      if (!tk.ok) toast(tk.xabar, 'danger'); else if (tk.xabar) toast(tk.xabar, 'ok');
    } catch (e) {
      toast(t('Shablon eksporti yasalmadi: {x}', { x: e instanceof Error ? e.message : String(e) }), 'danger');
    } finally { setPaketBand(false); }
  };
  /** Reestr Excel (РЕЕСТР АОСР / РЕЕСТР ПРОТОКОЛОВ) — joriy obyekt bo'yicha. */
  const reestr = async (tur: 'aosr' | 'lab') => {
    try {
      if (!kompaniyaId) { toast(t('Kompaniyani tanlang'), 'warn'); return; }
      const obyektNomi = obyektlar.find((o) => o.id === obyektId)?.nom ?? 'Объект';
      const imzo = { pudratchi: joriy?.nom, zakazchik: zakazchikNomi ?? undefined };
      const { bytes, faylNomi } = tur === 'aosr' ? aosrReestrXlsx(aktlar, { obyektNomi, imzo, tartib: reestrTartib }) : labReestrXlsx(protokollar, { obyektNomi, imzo });
      const tk = await hujjatTokenBilan({ kompaniyaId, bytes, hujjat: tur === 'aosr' ? 'REESTR_AOSR' : 'REESTR_LAB', sabab: `${tur === 'aosr' ? 'Реестр АОСР' : 'Реестр протоколов'} · ${obyektNomi}`, obyekt: obyektId }, () => {
        downloadBlob(bytes, faylNomi);
      });
      if (!tk.ok) toast(tk.xabar, 'danger'); else if (tk.xabar) toast(tk.xabar, 'ok');
    } catch (e) {
      toast(t('Reestr yasalmadi: {x}', { x: e instanceof Error ? e.message : String(e) }), 'danger');
    }
  };

  /** Butun obyekt ijro paketi (bitta ZIP): reestr (tartib bilan) + hamma АОСР + protokollar reestri. Mavjud eksportchilar; har fayl o'z yo'lida token oladi. */
  const paket = async () => {
    if (!kompaniyaId || !obyektId) { toast(t('Kompaniyani tanlang'), 'warn'); return; }
    if (!tartiblangan.some((a) => a.holat !== 'bekor')) { toast(t('Paket uchun akt yo‘q'), 'warn'); return; }
    if (!(await ijroTasdigi(tartiblangan.filter((x) => x.holat !== 'bekor' && !qoralamaSababi(x))))) return;
    setPaketBand(true);
    try {
      const obyektNomi = obyektlar.find((o) => o.id === obyektId)?.nom ?? 'Объект';
      const imzo = { pudratchi: joriy?.nom, zakazchik: zakazchikNomi ?? undefined };
      const logo = await sbKompaniyaLogoOl(kompaniyaId);
      const fayllar: Record<string, Uint8Array> = {};
      const sana = new Date().toISOString().slice(0, 10);
      /* Paket: fayllar avval TO'PLANADI (token yechilmaydi); narx tasdiqdan OLDIN ko'rsatiladi; oxirida BITTA paket sifatida
       * bir marta yechiladi (audit 93: 32 ta alohida yechim). O'zgarmagan paketni qayta yuklash — bepul (mazmun xeshi). */
      const qosh = (bytes: Uint8Array, nom: string) => { fayllar[nom] = bytes; };
      const r = aosrReestrXlsx(aktlar, { obyektNomi, imzo, tartib: reestrTartib });
      qosh(r.bytes, `00_${r.faylNomi}`);
      if (protokollar.length) {
        const l = labReestrXlsx(protokollar, { obyektNomi, imzo });
        qosh(l.bytes, `00_${l.faylNomi}`);
      }
      let no = 0; const qrlar: Record<string, NashrMeta> = {};
      for (const a of tartiblangan.filter((x) => x.holat !== 'bekor' && !qoralamaSababi(x))) {
        no++;
        const tartib = String(no).padStart(3, '0');
        const sanaF = sanasiz ? null : a.sana;
        const nom = `${tartib}_${aosrFaylNomi(a.obyekt, a.raqam, sanaF)}`;
        qosh(await shablonBaytlari(a, logo), nom); qrlar[nom] = qrMeta(a);
        const ilova = await aosrIlovaExcel(aktKirish(a, logo), { sanasiz });
        if (ilova) qosh(ilova, `${tartib}_${aosrIlovaFaylNomi(a.obyekt, a.raqam, sanaF)}`);
      }
      const zip = zipSync(fayllar, { level: 6 });
      const fayllarSoni = Object.keys(fayllar).length;
      const fayllarYacheyka = Object.values(fayllar).map((b) => xlsxYacheykaSoni(b));
      const holat = await tokenHolatOl(kompaniyaId);
      const narxQoidasi = holat.ok ? holat.natija.narxlar.find((n) => n.amal === 'hujjat') : undefined;
      /* Paket narxi = har fayl narxining yig'indisi (server 	2_token_hisobla_paket_v1 bilan bir xil); yashirin chegirma yo'q. */
      const hisoblar = holat.ok ? fayllarYacheyka.map((c) => narxHisob(narxQoidasi, c, holat.natija.sozlama)) : [];
      const narx = hisoblar.length && hisoblar.every((x) => x != null) ? { token: hisoblar.reduce((s, x) => s + (x?.token ?? 0), 0), yakuniy_som: hisoblar.reduce((s, x) => s + (x?.yakuniy_som ?? 0), 0) } : null;
      if (narx && !(await tasdiqSora({ sarlavha: t('Ijro paketi'), matn: t('{n} fayl, bitta paket: {tk} token (≈ {som} so‘m). Avval to‘langan o‘zgarmagan paketni qayta yuklash bepul. Davom etasizmi?', { n: fayllarSoni, tk: narx.token, som: Math.round(narx.yakuniy_som).toLocaleString('ru-RU') }), tasdiqMatni: t('Yuklab olish') }))) return;
      const tk = await hujjatTokenBilan({ kompaniyaId, bytes: zip, hujjat: 'AOSR_PAKET', sabab: `Ijro paketi · ${obyektNomi} · ${fayllarSoni} fayl`, obyekt: obyektId, fayllar: fayllarYacheyka },
        () => downloadBlob(zip, `${obyektNomi.replace(/[\\/:*?"<>|]+/g, '_')}_ИСПОЛНИТЕЛЬНАЯ_ДОКУМЕНТАЦИЯ_${sana}.zip`, 'application/zip', { fayllar: qrlar }));
      if (!tk.ok) { toast(tk.xabar, 'danger'); return; }
      if (tk.xabar) toast(tk.xabar, 'ok');
      toast(t('✓ Ijro paketi tayyor: {n} fayl', { n: fayllarSoni }), 'ok');
    } catch (e) {
      toast(t('Paket yasalmadi: {x}', { x: e instanceof Error ? e.message : String(e) }), 'danger');
    } finally { setPaketBand(false); }
  };

  const ulash = async () => {
    if (!forma?.id || belgilangan.size === 0) { toast(t('Aktni oching va kamida bitta ish belgilang'), 'warn'); return; }
    if (!kompaniyaId) return;
    /* Allaqachon ulangan ishga tegilmaydi: uning yozilgan hajmi (natural hajmi ham) o'chib ketmasin. */
    const bor = new Set(bog.get(forma.id) ?? []);
    const yangi = Array.from(belgilangan).filter((id) => !bor.has(id));
    const r = await aktgaBogla(kompaniyaId, forma.id, bogYozuvlari(forma.ish_tavsifi, yangi, coverage));
    if (!r.ok) { toast(r.error || t('Xato'), 'danger'); return; }
    toast(t('✓ {n} ta ish ulandi', { n: yangi.length }), 'ok');
    if (r.hajmsizSabab) toast(t('Ish ulandi, lekin akt hajmi yozilmadi: {x}', { x: t(r.hajmsizSabab) }), 'warn');
    setBelgilangan(new Set()); setSaqlandi((x) => (x?.bogsiz ? null : x));
    yukla();
  };

  const bekorQil = async (a: AosrV2) => {
    if (!(await tasdiqSora({ sarlavha: t('Aktni bekor qilish'), matn: t('Akt № {r} bekor qilinsinmi? (o‘chirilmaydi, tarixda qoladi)', { r: a.raqam ?? '' }), tasdiqMatni: t('Bekor qilish'), xavfli: true }))) return;
    const r = await sbAosrBekor(a.id, a.versiya);
    if (r.ok) { toast(t('Akt bekor qilindi'), 'ok'); setForma(null); yukla(); }
    else toast(r.error || t('Xato'), 'danger');
  };

  /* ── Laboratoriya ── */
  /** Laboratoriya kontragentini shu yerning o'zida qo'shish (Logistika → Kontragentlar ga bormasdan). */
  const [yangiLab, setYangiLab] = useState({ nom: '', inn: '' });
  /** Mavjud kontragent (STIR bor) — laboratoriya roli berish uchun (upsert STIR bo'yicha, dublikat yaratilmaydi). */
  const [boshqaKontragent, setBoshqaKontragent] = useState<Kontragent[]>([]);
  const [tanlanganKontragent, setTanlanganKontragent] = useState('');
  const kontragentniLabQil = async () => {
    const k = boshqaKontragent.find((x) => String(x.id) === tanlanganKontragent);
    if (!k || !kompaniyaId) return;
    if (!(await tasdiqSora({ sarlavha: t('Laboratoriya roli'), matn: t('«{nom}» kontragentining roli «laboratoriya» ga o‘zgaradi. Davom etasizmi?', { nom: k.nom }), tasdiqMatni: t('Ha, laboratoriya qilish') }))) return;
    const r = await sbKontragentSaqla({ kompaniyaId, inn: k.inn ?? undefined, nom: k.nom, rahbar: k.rahbar ?? undefined, manzil: k.manzil ?? undefined, mfo: k.mfo ?? undefined, hisobRaqam: k.hisob_raqam ?? undefined, qqsTolovchi: k.qqs_tolovchi ?? undefined, mavqe: 'laboratoriya' });
    if (!r.ok) { toast(r.error || t('Xato'), 'danger'); return; }
    const q = await sbKontragentlarOl(kompaniyaId);
    const royxat = (q.qatorlar ?? []).filter((x) => x.mavqe === 'laboratoriya');
    setLablar(royxat);
    setBoshqaKontragent((q.qatorlar ?? []).filter((x) => x.mavqe !== 'laboratoriya' && !!x.inn?.trim()));
    const yangi = royxat.find((x) => x.inn === k.inn);
    if (yangi) setPForma((x) => (x ? { ...x, laboratoriya_id: yangi.id } : x));
    setTanlanganKontragent('');
    toast(t('✓ Laboratoriya tanlandi'), 'ok');
  };
  const labQosh = async () => {
    if (!kompaniyaId || !yangiLab.nom.trim()) { toast(t('Laboratoriya nomini kiriting'), 'warn'); return; }
    const r = await sbKontragentSaqla({ kompaniyaId, nom: yangiLab.nom.trim(), inn: yangiLab.inn.trim() || undefined, mavqe: 'laboratoriya' });
    if (!r.ok) { toast(r.error || t('Xato'), 'danger'); return; }
    const q = await sbKontragentlarOl(kompaniyaId);
    const royxat = (q.qatorlar ?? []).filter((k) => k.mavqe === 'laboratoriya');
    setLablar(royxat);
    const yangi = royxat.find((k) => k.nom === yangiLab.nom.trim());
    if (yangi) setPForma((x) => (x ? { ...x, laboratoriya_id: yangi.id } : x));
    setYangiLab({ nom: '', inn: '' });
    toast(t('✓ Laboratoriya qo‘shildi'), 'ok');
  };
  /** Aktga ilova belgilanganda bo'sh maydonlar aktdan/bog'langan ishdan to'ldiriladi (mavjud qiymat bosilmaydi). */
  const aktdanToldir = (a: AosrV2) => setPForma((x) => {
    if (!x) return x;
    const ish = (bog.get(a.id) ?? []).map((id) => coverage.find((c) => c.qator_id === id)).find((c) => c && Number(c.fakt_hajm) > 0);
    return {
      ...x,
      konstruksiya: x.konstruksiya?.trim() ? x.konstruksiya : a.ish_nomi ?? x.konstruksiya,
      hajm: x.hajm == null || String(x.hajm) === '' ? (ish ? (String(ish.fakt_hajm) as unknown as number) : x.hajm) : x.hajm,
      birlik: x.birlik?.trim() ? x.birlik : ish?.birlik ?? x.birlik,
    };
  });  const pSaqla = async () => {
    if (!pForma || !obyektId || !kompaniyaId) return;
    if (!String(pForma.raqam ?? '').trim()) { toast(t('Protokol raqamini kiriting'), 'warn'); return; }
    setSaqlanmoqda(true);
    const { id, versiya, aosr_ids, ...malumot } = pForma;
    const r = await sbLabProtokolYoz({ kompaniyaId, obyektId, malumot, id, kutilganVersiya: versiya, operationId: id ? undefined : yangiOperationId() });
    if (r.ok && r.id) {
      const eski = protokollar.find((p) => p.id === r.id);
      const b = await sbLabProtokolBogSaqla(kompaniyaId, r.id, aosr_ids ?? [], eski?.qator_ids ?? []);
      if (!b.ok) toast(t('Protokol saqlandi, lekin aktlarga bog‘lanmadi: {x}', { x: b.error || '' }), 'warn');
    }
    setSaqlanmoqda(false);
    if (!r.ok) { toast(r.sabab === 'versiya' ? t('Protokol boshqa joyda o‘zgargan — qayta yuklang') : r.error || t('Xato'), 'danger'); return; }
    toast(t('✓ Protokol saqlandi'), 'ok');
    setPForma(null);
    yukla();
  };
  const pBekor = async (p: LabProtokol) => {
    if (!kompaniyaId) return;
    if (!(await tasdiqSora({ sarlavha: t('Protokolni bekor qilish'), matn: t('Protokol № {r} bekor qilinsinmi?', { r: p.raqam }), tasdiqMatni: t('Bekor qilish'), xavfli: true }))) return;
    const r = await sbLabProtokolBekor(kompaniyaId, p.id, p.versiya);
    if (r.ok) { toast(t('Protokol bekor qilindi'), 'ok'); setPForma(null); yukla(); } else toast(r.error || t('Xato'), 'danger');
  };
  const labJami = useMemo(() => {
    const m = new Map<string, { soni: number; summa: number | null; nomalum: number; mosEmas: number }>();
    for (const p of protokollar) {
      const k = p.laboratoriya ?? t('— laboratoriya ko‘rsatilmagan —');
      const x = m.get(k) ?? { soni: 0, summa: 0, nomalum: 0, mosEmas: 0 };
      x.soni++;
      if (p.summa == null) x.nomalum++; else x.summa = (x.summa ?? 0) + Number(p.summa);
      if (p.natija === 'mos_emas') x.mosEmas++;
      m.set(k, x);
    }
    return [...m.entries()];
  }, [protokollar]);

  const qoplama = useMemo(() => aosrQoplama(ishCoverage), [ishCoverage]);
  /* Qoplama — imzo belgisi bor akt bo'yicha; holat o'qilmasa (eski server) — akt bor bo'yicha, shunday deb yoziladi. */
  const ulush = qoplama.imzoAniq ? qoplama.imzoliUlush : qoplama.yashirinUlush;
  const labX = useMemo(() => protokolXulosa(protokollar), [protokollar]);
  const f = (k: keyof AktForma) => (e: { target: { value: string } }) => setForma((x) => (x ? { ...x, [k]: e.target.value } : x));
  const pf = (k: keyof LabProtokolMalumot) => (e: { target: { value: string } }) => setPForma((x) => (x ? { ...x, [k]: e.target.value } : x));

  /* AI sahifa konteksti: ochiq AOSR formasi (id), belgilangan qatorlar, varaq va «faqat aktsiz» filtri; holat belgilari sahifa ko'rsatgan soni(lar)dan. */
  useSahifaKontekst(sahifaHolati({ kalit: 'aosr', kompaniyaId,
    hujjat: { tur: 'aosr', id: forma?.id ?? null },
    tanlangan: belgilangan.size ? { tur: 'aosr_qator', idlar: belgilangan } : null,
    filtr: { varaq, faqat_aktsiz: faqatAktsiz, bekorlar: bekorKorsat },
    belgilar: { aosrsiz_ish: qoplama.yashirinAktsiz > 0, imzosiz_aosr: faolAktlar.some((a) => a.holat === 'yangi') } }));

  const iyerarxiya = useIyerarxiya(kompaniyaId, true);
  const tanlovObyektlari: readonly ObyektLike[] = ws.isProvider ? ws.objects : obyektlar;
  const tanlovDaraxti = useMemo(() => daraxtQur(tanlovObyektlari, iyerarxiya), [tanlovObyektlari, iyerarxiya]);
  const pul2 = (v: number) => v.toLocaleString('ru-RU', { minimumFractionDigits: 2 });
  const foiz = (u: number | null) => (u == null ? '—' : `${Math.round(u * 100)}%`);

  if (kompaniyaId && ozYoq === kompaniyaId && ulashilgan.royxat.length) {
    return <>{ulashilgan.koprik}<Suspense fallback={<div className="skel h-48 rounded-xl" />}><UlashilganAosr kompaniyaId={kompaniyaId} obyektlar={ulashilgan.royxat} /></Suspense></>;
  }

  return (
    <Sahifa
      sarlavha="Yashirin ishlar akti (АОСР)"
      tavsif="Yashirin ishlar dalolatnomasi (АОСР) bajarilgan har yashirin ishni qoplashi kerak; laboratoriya protokollari aktlarga ilova qilinadi."
      amallar={ws.isProvider ? undefined : <label className="inline-flex items-center gap-1.5 text-[12px] text-text-dim">{t('Obyekt')}
        <select aria-label={t('Obyekt')} className="h-8 max-w-xs px-2 text-[13px]" value={obyektId ?? ''} onChange={(e) => { const id = Number(e.target.value); setObyektId(id); setQidiruv((p) => { const x = new URLSearchParams(p); x.set('obyekt', String(id)); return x; }, { replace: true }); }}>
          <ObyektOptionlari obyektlar={obyektlar} kompaniyaId={kompaniyaId} />
          <UlashilganOptionlar royxat={ulashilgan.royxat} />
        </select></label>}
    >
      <div className="flex flex-col gap-3">
        {ulashilgan.koprik}
        <UlashilganBelgi royxat={ulashilgan.royxat} obyektId={obyektId} />
        {bepulNusxa && <BepulKorish bytes={bepulNusxa.bytes} sarlavha={bepulNusxa.sarlavha} onClose={() => setBepulNusxa(null)} />}
        {!obyektId ? (
          <div className="fz-card" data-testid="aosr-obyekt-tanla">
            <div className="fz-card__head"><div><h2 className="fz-card__title">{t('Obyektni tanlang')}</h2><p className="fz-card__sub">{ws.error ? t('Obyektlar ro‘yxati o‘qilmadi — qayta yuklang.') : t('АОСР shu obyekt bo‘yicha yuritiladi.')}</p></div>
              {ws.error && <button type="button" className="fz-btn fz-btn--sm" onClick={() => ws.refresh?.()}>{t('Qayta yuklash')}</button>}
            </div>
            <div className="p-2">
              <IyerarxiyaRoyxat daraxt={tanlovDaraxti} joy={`aosr:${kompaniyaId ?? '-'}`} onTanla={(o) => { setObyektId(o.id); setQidiruv((p) => { const x = new URLSearchParams(p); x.set('obyekt', String(o.id)); return x; }, { replace: true }); }} />
            </div>
          </div>
        ) : null}
        {obyektId && yuklandi ? <ZanjirChizigi joriy="aosr" obyektId={obyektId} aosr={ishTayyor && coverage.length > 0 ? { yashirin: qoplama.yashirinJami, aktsiz: qoplama.yashirinAktsiz, qoralama: qoplama.imzoAniq ? qoplama.yashirinQoralama : 0 } : null} qoshimcha={coverage.length > 0 ? { faktHolatda: coverage.some((c) => Number(c.fakt_hajm) > 0) } : undefined} /> : null}
        {obyektId && oqilmadi ? (
          <div className="fz-note fz-note--warn" role="alert" data-testid="aosr-oqilmadi">
            <AlertTriangle />
            <span>{[oqishXato.akt ? t('Aktlar reestri o‘qilmadi') : '', oqishXato.ish ? t('Bajarilgan ishlar o‘qilmadi') : '', oqishXato.lab ? t('Laboratoriya protokollari o‘qilmadi') : ''].filter(Boolean).join('; ')}. {t('Sonlar ko‘rsatilmaydi: bu «0» degani emas.')}</span>
            <button type="button" className="fz-btn fz-btn--sm" onClick={yukla} disabled={yuklanmoqda}>{t('Qayta urinish')}</button>
          </div>
        ) : null}
        {obyektId ? <OpsKpiQator yorliq={t('Ijro hujjatlari ko‘rsatkichlari')}>
          <OpsKpi nom={t('Yashirin ishlar qoplamasi')} rang={!ishTayyor ? undefined : ulush === 1 ? 'var(--ok)' : ulush == null ? undefined : 'var(--warn)'}
            qiymat={<span className={ishTayyor && qoplama.yashirinJami > 0 && ulush !== 1 ? 'text-warn' : ''}>{ishTayyor ? foiz(ulush) : '—'}</span>}
            ost={!ishTayyor ? nomalumOst(oqishXato.ish) : <span className="flex flex-col gap-1">
              <span className="fz-meter" data-testid="aosr-qoplama">
                <span className="fz-meter__t"><i className="fz-meter__shu" style={{ width: `${(ulush ?? 0) * 100}%`, background: ulush === 1 ? 'var(--ok)' : 'var(--warn)' }} /></span>
              </span>
              <span data-testid="aosr-qoplama-matn">{!qoplama.yashirinJami ? t('yashirin ish belgilanmagan')
                : qoplama.imzoAniq ? t('{a} / {j} yashirin ish imzo belgisi bor АОСР bilan · faqat qoralama: {q}', { a: qoplama.yashirinImzoli, j: qoplama.yashirinJami, q: qoplama.yashirinQoralama })
                  : t('{a} / {j} yashirin ish АОСР bilan (qoralama ham; imzo holati o‘qilmadi)', { a: qoplama.yashirinAktli, j: qoplama.yashirinJami })}</span>
            </span>} />
          <OpsKpi nom={t('Aktsiz yashirin ish')} rang={ishTayyor ? 'var(--danger)' : undefined} qiymat={<span className={ishTayyor && qoplama.yashirinAktsiz ? 'text-danger' : ''} data-ai-korsatkich="aosr" data-ai-nom="AOSR holati">{ishTayyor ? qoplama.yashirinAktsiz : '—'}</span>} ost={ishTayyor ? t('F2 bloklanmaydi — ogohlantirish') : nomalumOst(oqishXato.ish)} />
          <OpsKpi nom={t('Faol aktlar')} qiymat={aktTayyor ? <AiSon kalit="aosr" nom="AOSR holati">{sonlar.haqiqiy}</AiSon> : '—'}
            ost={!aktTayyor ? nomalumOst(oqishXato.akt) : <span data-testid="aosr-akt-sonlari">{t('imzolangan (skan bor): {i} · belgi bor, skan yo‘q: {s}', { i: sonlar.imzolangan, s: sonlar.skanYoq })}{sonlar.qoralama ? ' · ' + t('alohida {q} ta avtomatik qoralama', { q: sonlar.qoralama }) : ''}</span>} />
          <OpsKpi nom={t('Laboratoriya protokollari')} rang={!yuklandi || oqishXato.lab ? undefined : labX.mosEmas ? 'var(--danger)' : 'var(--ok)'} qiymat={yuklandi && !oqishXato.lab ? protokollar.length : '—'}
            ost={yuklandi && !oqishXato.lab ? t('mos: {m} · mos emas: {e} · kutilmoqda: {k}', { m: labX.mos, e: labX.mosEmas, k: labX.kutilmoqda }) : nomalumOst(oqishXato.lab)} />
        </OpsKpiQator> : null}
        {obyektId && kompaniyaId && yuklandi ? <LabIlova kompaniyaId={kompaniyaId} obyektId={obyektId} yangilash={aktlar} onOzgardi={yukla} /> : null}
        {obyektId ? <div className="flex flex-wrap items-center gap-2">
        <OpsTablar<'akt' | 'lab'> yorliq={t('Ijro hujjatlari bo‘limlari')} joriy={varaq} onTanla={setVaraq} tablar={[
          { id: 'akt', nom: t('Aktlar (АОСР)'), ikon: <ClipboardList />, soni: aktTayyor ? sonlar.haqiqiy : undefined },
          { id: 'lab', nom: t('Laboratoriya'), ikon: <FlaskConical />, soni: yuklandi && !oqishXato.lab ? protokollar.length : undefined },
        ]} />
        {aktTayyor && varaq === 'akt' && <button type="button" onClick={() => void yangiAkt(belgilangan.size > 0)} className="fz-btn fz-btn--sm fz-btn--primary ml-auto" data-testid="aosr-yangi-yuqori"><Plus /> {t('Yangi akt')}</button>}
        </div> : null}

        {varaq === 'akt' && ishTayyor && aktTayyor && kompaniyaId && obyektId && guruhlar.length > 0 && (
          <AosrOmmaviy key={obyektId} boshOy={oyUrl} boshQator={urlQator} avto={qidiruv.get('taklif') === '1'} kompaniyaId={kompaniyaId} obyektId={obyektId} guruhlar={guruhlar} coverage={coverage} meta={qatorMeta} aktlar={aktlar} onTayyor={yukla} />
        )}
        {varaq === 'akt' && ishTayyor && aktTayyor && kompaniyaId && obyektId && ishCoverage.some((x) => x.yashirin) && (
          <AosrYetishmaydi kompaniyaId={kompaniyaId} obyektId={obyektId} guruhlar={guruhlar} aktlar={aktlar} onTayyor={yukla} />
        )}
        {varaq === 'akt' && yuklandi && kompaniyaId && obyektId && (
          <AosrGeneratorSinx kompaniyaId={kompaniyaId} obyektId={obyektId} onTayyor={yukla} />
        )}
        {varaq === 'akt' && ishTayyor && aktTayyor && (
          <AosrTaklif aktlar={aktlar} qatorMeta={qatorMeta} coverage={coverage} onTayyor={yukla} kompaniyaId={kompaniyaId ?? undefined} />
        )}
        {varaq === 'akt' && zanjirOchiq && kompaniyaId && obyektId && (
          <AosrZanjir kompaniyaId={kompaniyaId} obyektId={obyektId} coverage={coverage} qatorMeta={qatorMeta} tanlangan={belgilangan} aktlar={aktlar}
            onYopish={() => setZanjirOchiq(false)} onTayyor={() => { setZanjirOchiq(false); setBelgilangan(new Set()); yukla(); }} />
        )}
        {varaq === 'akt' && kompaniyaId && <AosrSvodPanel kompaniyaId={kompaniyaId} />}
        {varaq === 'akt' && aktTayyor && kompaniyaId && obyektId && (
          <AosrQoralamaPanel kompaniyaId={kompaniyaId} aktlar={aktlar} onYangila={yukla}
            onOch={(x) => setForma({ ...x, komissiya: Array.isArray(x.komissiya) ? x.komissiya : [], holat: x.holat === 'bekor' ? 'yangi' : x.holat })} />
        )}
        {varaq === 'akt' && aktTayyor && kompaniyaId && obyektId && (
          <AosrToliqlik kompaniyaId={kompaniyaId} obyektId={obyektId} aktlar={aktlar} onYangila={yukla}
            onOch={(x) => setForma({ ...x, komissiya: Array.isArray(x.komissiya) ? x.komissiya : [], holat: x.holat === 'bekor' ? 'yangi' : x.holat })}
            amallar={(a) => <>
              <button type="button" onClick={() => void korish(a)} className="fz-btn fz-btn--sm" data-testid="aosr-korish-toliqlik"><Eye /> {t('Ko‘rish')}</button>
              <button type="button" onClick={() => void pdf(a)} className="fz-btn fz-btn--sm"><FileText /> {t('PDF')}</button>
              <AosrSkanTugma kompaniyaId={kompaniyaId} aosrId={a.id} onTayyor={yukla} />
              {a.holat === 'yangi' && <KorikChaqiruv kompaniyaId={kompaniyaId} aosrId={a.id} />}
              {a.holat === 'yangi' && <ZakazchigaYuborish kompaniyaId={kompaniyaId} aktId={a.id} resurs="aosr" blok={sinovHolat.get(a.id)?.bloklangan ? aosrSinovMatni(sinovHolat.get(a.id)) : null} kamchiliklar={(sifat.get(a.id) ?? []).map((x) => AKT_SIFAT_NOM[x])} onYuborildi={yukla} />}
            </>} />
        )}

        {ishTayyor && yashirinAktsiz > 0 && varaq === 'akt' && (
          <p className="text-[11.5px] text-text-mute">{t('F2 bloklanmaydi — АОСР yo‘qligi faqat ogohlantirish.')}</p>
        )}

        {!obyektId ? null : !yuklandi ? <div className="skel h-48 rounded-xl" data-testid="aosr-skelet" /> : varaq === 'akt' ? (
          <div className="grid grid-cols-1 gap-3 xl:grid-cols-[minmax(0,1fr)_minmax(0,1.2fr)]">
            {/* CHAP: bajarilgan ishlar */}
            <section className="fz-card" aria-label={t('Bajarilgan ishlar')}>
              <div className="fz-card__head">
                <div><h2 className="fz-card__title">{t('Bajarilgan ishlar')}</h2><p className="fz-card__sub">{t('Belgilang → akt yarating yoki ochiq aktga ulang')}</p></div>
                <div className="flex flex-wrap items-center gap-2">
                  <label className="inline-flex items-center gap-1 text-[12px] text-text-dim"><input type="checkbox" checked={faqatAktsiz} onChange={(e) => setFaqatAktsiz(e.target.checked)} /> {t('faqat aktsiz')}</label>
                  <button type="button" onClick={() => yangiAkt(true)} disabled={belgilangan.size === 0} className="fz-btn fz-btn--sm fz-btn--primary"><Plus /> {t('Belgilanganlardan akt ({n})', { n: belgilangan.size })}</button>
                  <button type="button" onClick={() => void yangiAkt(true, 'oraliq_qabul')} disabled={belgilangan.size === 0} className="fz-btn fz-btn--sm" data-testid="aosr-oraliq-tugma" title={t('Mas’ul konstruksiyani oraliq qabul qilish dalolatnomasi (акт промежуточной приёмки ответственных конструкций)')}><Plus /> {t('Oraliq qabul akti')}</button>
                  <button type="button" onClick={() => void ulash()} disabled={!forma?.id || belgilangan.size === 0} className="fz-btn fz-btn--sm" title={t('Ochiq aktga ulash')}><Link2 /> {t('Ochiq aktga ulash')}</button>
                  <button type="button" onClick={() => setZanjirOchiq(true)} disabled={belgilangan.size === 0} className="fz-btn fz-btn--sm" data-testid="aosr-zanjir-tugma"
                    title={t('Tanlangan ishning yashiriladigan bosqichlari bo‘yicha АОСР qoralamalari (zamin → … → qoplama asosi)')}><Layers /> {t('Zanjirli qoralama')}</button>
                </div>
              </div>
              <div className="max-h-[70vh] divide-y divide-border overflow-y-auto">
                {korinadiganIshlar.length === 0 && <div className="p-4 text-center text-[13px] text-text-mute">{oqishXato.ish ? t('Bajarilgan ishlar o‘qilmadi') : t('Bajarilgan ish topilmadi')}</div>}
                {korinadiganIshlar.map((c) => (
                  <label key={c.qator_id} className="flex cursor-pointer items-center gap-3 px-4 py-2.5 hover:bg-surface-2"
                    style={c.yashirin && !c.akt_bor && !resursKatmi(c.kat) ? { boxShadow: 'inset 3px 0 0 var(--warn)' } : undefined}>
                    <input type="checkbox" checked={belgilangan.has(c.qator_id)} onChange={() => almash(c.qator_id)} className="h-4 w-4" />
                    <div className="min-w-0 flex-1">
                      <div className="truncate text-[13px] text-text" title={c.nom ?? ''}>{c.nom}</div>
                      <div className="text-[11.5px] text-text-mute">{c.kod} · {c.kat} · {c.fakt_hajm} {c.birlik}</div>
                    </div>
                    {c.yashirin && !resursKatmi(c.kat) && <span className="fz-chip fz-chip--warn" title={t('Yashirin ish — akt talab qilinadi')}><AlertTriangle size={11} />{t('yashirin')}</span>}
                    {c.akt_bor ? (c.akt_holat === 'yangi' ? <span className="fz-stamp fz-stamp--warn" title={t('Faqat imzosiz qoralama — qoplama emas')}>{t('qoralama')}</span>
                      : <span className="fz-stamp fz-stamp--ok"><CheckCircle2 size={11} />{t('akt')}</span>)
                      : <span className="fz-stamp fz-stamp--draft">{t('aktsiz')}</span>}
                  </label>
                ))}
              </div>
            </section>

            {/* O'NG: reestr + forma */}
            <section className="fz-card" aria-label={t('Akt reestri')}>
              <div className="fz-card__head">
                <h2 className="fz-card__title">{aktTayyor ? t('Akt reestri ({n})', { n: faolAktlar.length }) : t('Akt reestri')}</h2>
                <div className="flex flex-wrap gap-2">
                  <label className="inline-flex items-center gap-1 text-[12px] text-text-dim"><input type="checkbox" checked={bekorKorsat} onChange={(e) => setBekorKorsat(e.target.checked)} /> {t('bekor qilinganlar')}</label>
                  <button type="button" onClick={() => void paket()} disabled={!faolAktlar.length || !ishTayyor || paketBand} className="fz-btn fz-btn--sm" title={t('Butun obyekt ijro paketi (ZIP): reestr + hamma АОСР')}><FileArchive /> {paketBand ? t('Yig‘ilmoqda…') : t('Butun paket')}</button>
                  <label className="inline-flex items-center gap-1 text-[12px] text-text-dim" title={t('Akt, boshlanish va tugash sanalari bo‘sh chop etiladi — sanani o‘zingiz qo‘yasiz')}><input type="checkbox" checked={sanasiz} onChange={(e) => setSanasiz(e.target.checked)} data-testid="aosr-sanasiz" /> {t('sanasiz chop')}</label>
                  <button type="button" onClick={() => void pechatKitobi()} disabled={!faolAktlar.length || !ishTayyor || paketBand} className="fz-btn fz-btn--sm" data-testid="aosr-pechat-kitobi" title={t('Bitta Excel: har akt alohida varaq (ШНК 3.01.01-22 Прил.6) + hajm hisobi va laboratoriya ilovalari')}><BookOpen /> {t('Pechat kitobi')}</button>
                  {avtoIdlar.length > 0 && <button type="button" onClick={() => void avtoBekor()} className="fz-btn fz-btn--sm fz-btn--ghost" data-testid="aosr-avto-bekor" title={t('Tizim avtomatik yasagan, yuborilmagan qoralamalarni bekor qilish')}><Unlink /> {t('Avto-qoralamalar ({n})', { n: avtoIdlar.length })}</button>}
                  <button type="button" onClick={() => void shablonZip()} disabled={!faolAktlar.length || !ishTayyor || paketBand} className="fz-btn fz-btn--sm" data-testid="aosr-shablon-zip" title={t('Egasining АКТ shablonida: har akt alohida xlsx, bitta ZIP')}><FileArchive /> {t('Shablon (ZIP)')}</button>
                  <button type="button" onClick={() => void reestr('aosr')} disabled={!faolAktlar.length} className="fz-btn fz-btn--sm fz-btn--ghost" title={t('РЕЕСТР АОСР (Excel)')}><FileSpreadsheet /> {t('Reestr')}</button>
                  <button type="button" onClick={() => void yangiAkt(belgilangan.size > 0)} className="fz-btn fz-btn--sm fz-btn--primary"><Plus /> {t('Yangi akt')}</button>
                </div>
              </div>
              {kompaniyaId && obyektId ? <div className="px-4 pt-3"><AosrImzoPanel kompaniyaId={kompaniyaId} obyektId={obyektId} yangilanish={aktlar.length} onYangila={yukla} onAktOch={(id) => { const x = aktlar.find((q) => q.id === id); if (x) setForma({ ...x, komissiya: Array.isArray(x.komissiya) ? x.komissiya : [], holat: x.holat === 'bekor' ? 'yangi' : x.holat }); }} /></div> : null}
              {saqlandi && (!forma || forma.id === saqlandi.id) && (
                <div className={`fz-note ${saqlandi.bogsiz ? 'fz-note--warn' : 'fz-note--info'} mx-4 mt-3`} role="status" data-testid="aosr-saqlandi">{saqlandi.bogsiz ? <AlertTriangle /> : <CheckCircle2 />}<span>{saqlandi.bogsiz ? t('Akt № {r} saqlandi, lekin smeta ishiga bog‘lanmagan. Ishni belgilab, «Ochiq aktga ulash»ni bosing.', { r: saqlandi.raqam }) : t('✓ Akt № {r} saqlandi', { r: saqlandi.raqam })}{yuklanmoqda ? ' · ' + t('ro‘yxat yangilanmoqda…') : ''}</span>
                  <button type="button" className="fz-btn fz-btn--ghost fz-btn--icon fz-btn--sm ml-auto" aria-label={t('Xabarni yopish')} onClick={() => setSaqlandi(null)}><X /></button></div>
              )}
              {forma ? (
                <div id="aosr-akt-forma" className="max-h-[75vh] space-y-2.5 overflow-y-auto p-4">
                  <div className="flex items-center justify-between">
                    <div className="text-[14px] font-semibold text-text">{forma.id ? t('Akt № {r}', { r: forma.raqam ?? '' }) : t('Yangi akt')}</div>
                    <div className="flex items-center gap-1">
                      {forma.id && aktlar.some((x) => x.id === forma.id && x.holat !== 'bekor') && (
                        <button type="button" onClick={() => void korish(aktlar.find((x) => x.id === forma.id)!)} className="fz-btn fz-btn--sm" data-testid="aosr-korish-forma" title={t('Saqlangan aktni hujjat shaklida ko‘rish (bepul)')}><Eye /> {t('Ko‘rish')}</button>
                      )}
                      <button type="button" onClick={() => setForma(null)} className="fz-btn fz-btn--ghost fz-btn--icon fz-btn--sm" aria-label={t('Yopish')}><X /></button>
                    </div>
                  </div>
                  <AosrTekshiruvPaneli topilmalar={forma.id ? tekshiruv.akt.get(forma.id) ?? [] : aosrTekshir({ ...forma, id: 0, boglangan_ish_soni: undefined, pdf_url: null, generator_akt_id: null }, { ...tekshiruvKontekst, bogQatorlar: undefined }).filter((x) => x.daraja !== 'malumot')} />
                  {!forma.id && <AktIshTanlash ishlar={ishCoverage} nomlar={coverage} tanlangan={belgilangan} onAlmash={almash} soralgan={ishSorov && !belgilangan.size} oqilmadi={oqishXato.ish} band={saqlanmoqda} onIshsiz={() => void saqla(true)} />}
                  {(barqaror.current?.yet.size ?? 0) > 0 ? (
                    <div className="fz-note fz-note--warn flex-col items-stretch gap-1" role="status" data-testid="aosr-yetishmaydi-banner">
                      <span className="font-medium">{t('{n} ta maydon yetishmaydi', { n: yetKalit.size })}</span>
                      <span className="text-[12px]">{[...(barqaror.current?.yet ?? [])].map((k, i) => <span key={k}>{i > 0 ? ' · ' : ''}<span className={yetKalit.has(k) ? '' : 'line-through opacity-60'}>{yetNomi(k)}</span></span>)}</span>
                    </div>
                  ) : null}
                  {yetKalit.size === 0 && !barqaror.current?.yet.size && aktToldi && !forma.id && <div className="fz-note fz-note--info" role="status" data-testid="aosr-toldirildi"><span>{t('Avtomatik to‘ldirildi')}</span></div>}
                  <div className="grid grid-cols-2 gap-2 md:grid-cols-4">
                    <div><span className={lbl}>{t('Turi')}</span><select className={inp} value={forma.tur ?? 'aosr'} onChange={f('tur')}>{Object.entries(TUR_NOMI).map(([k, v]) => <option key={k} value={k}>{t(v)}</option>)}</select></div>
                    <div><span className={lbl}>{t('Raqam')}</span><input className={inp} value={forma.raqam ?? ''} onChange={f('raqam')} /></div>
                    <div><span className={lbl}>{t('Akt sanasi')}</span><input type="date" className={inp} value={forma.sana ?? ''} onChange={f('sana')} /></div>
                    <div><span className={lbl}>{t('Blank')}</span><select className={inp} value={forma.blank_varianti ?? 'subpudratchisiz'} onChange={f('blank_varianti')}><option value="subpudratchisiz">{t('Subpudratchisiz')}</option><option value="subpudratchili">{t('Subpudratchili')}</option></select></div>
                  </div>
                  <div><span className={lbl}>{t('Ish nomi (sarlavha) *')}</span><input className={inp} value={forma.ish_nomi ?? ''} onChange={f('ish_nomi')} /></div>
                  <div><span className={lbl}>{t('1. Taqdim etilgan ishlar (har qator — alohida band)')}</span><textarea rows={3} className={inpKop} value={forma.ish_tavsifi ?? ''} onChange={f('ish_tavsifi')} /></div>
                  <div className="grid grid-cols-2 gap-2">
                    <div><span className={lbl}>{t('2. Loyiha tashkiloti')}</span><input className={inp + yet('loyiha_tashkiloti')} value={forma.loyiha_tashkiloti ?? ''} onChange={f('loyiha_tashkiloti')} /></div>
                    <div><span className={lbl}>{t('Chizmalar № / sana')}</span><input className={inp} value={forma.loyiha_hujjati ?? ''} onChange={f('loyiha_hujjati')} />
                      {kompaniyaId && obyektId && <AosrChizmaTanlash kompaniyaId={kompaniyaId} obyektId={obyektId} aosrId={forma.id} onToldir={(m) => setForma((x) => (x ? { ...x, loyiha_hujjati: m } : x))} />}</div>
                  </div>
                  <div><span className={lbl}>{t('3. Qo‘llangan materiallar (sertifikat/hujjat havolasi bilan)')}</span><textarea rows={2} className={inpKop + yet('materiallar')} value={forma.materiallar ?? ''} onChange={f('materiallar')} /></div>
                  <div><span className={lbl}>{t('4. Loyihadan chetlanishlar')}</span><input className={inp} value={forma.chetlanishlar ?? ''} onChange={f('chetlanishlar')} /></div>
                  <div className="grid grid-cols-2 gap-2">
                    <div><span className={lbl}>{t('5. Boshlanish')}</span><input type="date" className={inp + yet('sanalar')} value={forma.boshlanish_sana ?? ''} onChange={f('boshlanish_sana')} /></div>
                    <div><span className={lbl}>{t('Tugash')}</span><input type="date" className={inp + yet('sanalar')} value={forma.tugash_sana ?? ''} onChange={f('tugash_sana')} /></div>
                  </div>
                  <div><span className={lbl}>{t('Keyingi ishlarga ruxsat (ishlar va konstruksiyalar)')}</span><input className={inp + yet('keyingi_ishlar')} value={forma.keyingi_ishlar ?? ''} onChange={f('keyingi_ishlar')} /></div>

                  {!forma.id && barqaror.current?.imzochiSiz && !aktToldi?.reestrdan.length && (
                    <div className="fz-note fz-note--warn flex-col items-stretch gap-1.5" data-testid="aosr-imzochi-taklif">
                      <span>{t('Bu obyekt uchun imzochilar kiritilmagan. Bir marta kiriting — keyingi barcha aktlar va hujjatlarda o‘zi chiqadi.')}</span>
                      <div className="flex flex-wrap items-center gap-1">
                        <select aria-label={t('Imzochi roli')} className="h-8 px-2 text-[13px]" value={imzochiForma.rol} onChange={(e) => setImzochiForma((y) => ({ ...y, rol: e.target.value as ImzochiRol }))}>
                          {([['texnadzor', 'Texnik nazorat'], ['zakazchik', 'Buyurtmachi'], ['pudratchi', 'Pudratchi'], ['loyihachi', 'Loyihachi']] as const).map(([r, n]) => <option key={r} value={r}>{t(n)}</option>)}
                        </select>
                        <input aria-label={t('F.I.Sh.')} className="h-8 min-w-[9rem] flex-1 px-2 text-[13px]" placeholder={t('F.I.Sh.')} value={imzochiForma.fio} onChange={(e) => setImzochiForma((y) => ({ ...y, fio: e.target.value }))} />
                        <Tanlov manba={KASB_MANBA} className="w-44" tugmaClass="h-8" qiymat={imzochiForma.lavozim} xotira="kasb" yorliq={t('Lavozim')} placeholder={t('Lavozim')} boshqaRuxsat onTanla={(kod, b) => setImzochiForma((y) => ({ ...y, lavozim: b ? b.ru : kod }))} />
                        <button type="button" className="fz-btn fz-btn--sm" onClick={() => void imzochiniSaqla()}>{t('Obyekt uchun saqlash')}</button>
                      </div>
                    </div>
                  )}
                  <div className="fz-panel">
                    <div className="fz-panel__h"><span>{t('Komissiya va imzolar')}</span>
                      <button type="button" className="fz-btn fz-btn--ghost fz-btn--sm" onClick={() => setForma((x) => (x ? { ...x, komissiya: [...(x.komissiya ?? []), { rol: 'boshqa' }] } : x))}><Plus /> {t('a’zo')}</button></div>
                    {(forma.komissiya ?? []).map((k, i) => {
                      const set = (p: Partial<AosrKomissiyaYozuv>) => setForma((x) => (x ? { ...x, komissiya: (x.komissiya ?? []).map((y, j) => (j === i ? { ...y, ...p } : y)) } : x));
                      return (
                        <div key={i} className="grid grid-cols-[1.1fr_1fr_1fr_1.2fr_auto] gap-1.5">
                          <select className={inp} value={k.rol} onChange={(e) => set({ rol: e.target.value })}>{Object.entries(ROL_NOMI).map(([r, n]) => <option key={r} value={r}>{t(n)}</option>)}</select>
                          <input className={inp + yet('komissiya.' + k.rol)} placeholder={t('F.I.Sh.')} value={k.fio ?? ''} onChange={(e) => set({ fio: e.target.value })} />
                          <Tanlov manba={KASB_MANBA} qiymat={k.lavozim ?? ''} xotira="kasb" yorliq={`${t('Lavozim')} ${i + 1}`} placeholder={t('Lavozim')} boshqaRuxsat onTanla={(kod, b) => set({ lavozim: b ? b.ru : kod })} />
                          <input className={inp} placeholder={t('Tashkilot')} value={k.tashkilot ?? ''} onChange={(e) => set({ tashkilot: e.target.value })} />
                          <span className="flex items-center gap-1">
                            {aktToldi && !forma.id && imzochiRoli(k.rol) && String(k.fio ?? '').trim() && !aktToldi.reestrdan.includes(k.rol) && (
                              <button type="button" className="fz-btn fz-btn--sm" title={t('Bir marta kiritildi — obyektning imzochilar reestriga saqlanadi, keyingi hujjatlarda o‘zi chiqadi')} onClick={() => void azoniReestrgaSaqla(k)}>{t('Reestrga saqlash')}</button>
                            )}
                            <button type="button" className="fz-btn fz-btn--ghost fz-btn--icon fz-btn--sm" aria-label={t('A’zoni olib tashlash')} onClick={() => setForma((x) => (x ? { ...x, komissiya: (x.komissiya ?? []).filter((_, j) => j !== i) } : x))}><X /></button>
                          </span>
                        </div>
                      );
                    })}
                  </div>
                  {forma.id && kompaniyaId && (
                    <AosrTahrirForma key={`${forma.id}:${forma.versiya}`} kompaniyaId={kompaniyaId} akt={forma as never} onSaqlandi={() => { yukla(); setForma(null); }} />
                  )}
                  {kompaniyaId && aktlar.find((x) => x.id === forma.id && x.holat !== 'bekor') && (
                    <AosrHayotBlok key={`hayot:${forma.id}`} kompaniyaId={kompaniyaId} akt={aktlar.find((x) => x.id === forma.id)!} obyektlar={ws.isProvider ? ws.objects : obyektlar}
                      onTayyor={() => { setForma(null); yukla(); }} />
                  )}
                  {forma.id && kompaniyaId && obyektId && (
                    <div className="fz-panel">
                      <div className="fz-panel__h"><span>{t('Laboratoriya sinovi')}</span>
                        <button type="button" className="fz-btn fz-btn--ghost fz-btn--sm" onClick={() => setSorovKontekst({ obyektId, aosrId: forma.id, aosrNom: forma.raqam ?? String(forma.id) })}><FlaskConical /> {t('Sinov so‘rovi')}</button></div>
                      {(() => {
                        const talab = labIlovaQur(forma)?.talablar ?? [];
                        if (!talab.length) return null;
                        return (
                          <div className="flex flex-wrap items-center gap-1.5 px-2 pt-2 text-[12px] text-text-dim" data-testid="aosr-lab-talab">
                            <span>{t('Talab qilinadi:')}</span>
                            {talab.map((x) => (
                              <button key={x} type="button" className="fz-btn fz-btn--ghost fz-btn--sm"
                                onClick={() => setSorovKontekst({ obyektId, aosrId: forma.id, aosrNom: forma.raqam ?? String(forma.id), sinovTuri: LAB_SOROV_TURI[x], konstruksiya: forma.ish_nomi ?? undefined })}>
                                <FlaskConical /> {t('Laboratoriyaga so‘rov')}: {LAB_TALAB_NOM[x]}</button>
                            ))}
                            <span className="text-[11px] text-text-mute">{t('Kubik seriyasi va sertifikatlar ro‘yxati Excel ilovasida (Прил) chiqadi.')}</span>
                          </div>
                        );
                      })()}
                      {sorovKontekst?.aosrId === forma.id && <div className="p-2"><SinovSorovYubor kompaniyaId={kompaniyaId} kontekst={sorovKontekst} onYopish={() => setSorovKontekst(null)} onYuborildi={() => { setSorovKontekst(null); setSorovYangila((x) => x + 1); yukla(); }} /></div>}
                      <div className="p-2"><SorovlarRoyxati kompaniyaId={kompaniyaId} yonalish="yuborilgan" obyektId={obyektId} aosrId={forma.id} yangilash={sorovYangila}
                        onQayta={(s) => setSorovKontekst({ obyektId, aosrId: forma.id, aosrNom: forma.raqam ?? String(forma.id), qatorId: s.qator_id, aslSorovId: s.id })} /></div>
                    </div>
                  )}
                  <div className="flex items-center justify-between gap-2 pt-1">
                    {forma.holat === 'tasdiqlangan'
                      ? <span className="fz-stamp fz-stamp--ok" title={t('Tasdiqlangan holatni buyurtmachi / texnadzor qarori qo‘yadi')}>{t(HOLAT_NOMI.tasdiqlangan)}</span>
                      : <div className="flex flex-col gap-0.5"><select aria-label={t('Akt holati')} className={inp + ' max-w-[200px]'} value={forma.holat ?? 'yangi'} onChange={f('holat')}>{['yangi', 'qogoz'].map((h) => <option key={h} value={h}>{t(HOLAT_NOMI[h])}</option>)}</select>
                        <span className="text-[10.5px] text-text-mute">{t('«Tasdiqlangan» — buyurtmachi / texnadzor qarori: ro‘yxatdan «Zakazchikka yuborish»')}</span></div>}
                    <button type="button" onClick={() => void saqla()} disabled={saqlanmoqda} className="fz-btn fz-btn--primary"><Save /> {saqlanmoqda ? t('Saqlanmoqda…') : t('Saqlash')}</button>
                  </div>
                  {saqlashOgohlari({ forma, aktlar, ortiqcha: [] }).map((o) => <p key={o.kod} className="text-[12px] text-warn" data-testid={`aosr-ogoh-${o.kod}`}>{ogohMatni(o)}</p>)}
                  {saqlashXato && <p className="fz-note fz-note--warn" role="alert" data-testid="aosr-saqlash-xato"><AlertTriangle /><span>{t('Saqlanmadi: {x}', { x: saqlashXato })}</span></p>}
                </div>
              ) : (
                <div className="max-h-[70vh] divide-y divide-border overflow-y-auto">
                  {faolAktlar.length === 0 && <div className="p-4 text-center text-[13px] text-text-mute">{oqishXato.akt ? t('Aktlar reestri o‘qilmadi') : yuklanmoqda ? t('O‘qilmoqda…') : t('Akt yo‘q — chapdan ishlarni belgilab akt yarating')}</div>}
                  {(raqamHolati.yoq.length > 0 || raqamHolati.takror.length > 0) && (
                    <div className="fz-note fz-note--warn m-3"><AlertTriangle /><span>
                      {raqamHolati.yoq.length > 0 && t('Raqamlarda bo‘shliq: {x}. ', { x: raqamHolati.yoq.slice(0, 12).join(', ') })}
                      {raqamHolati.takror.length > 0 && t('Takror raqamlar: {x}.', { x: raqamHolati.takror.join(', ') })}
                    </span></div>
                  )}
                  <AosrReestrXulosa k={tekshiruv.korsatkich} />
                  {oyUrl && (
                    <div className="fz-note fz-note--info m-3 flex flex-wrap items-center gap-2" data-testid="aosr-oy-filtr">
                      <span>{t('Faqat {oy} oyi aktlari: {n} ta', { oy: oyUrl, n: korinadiganAktlar.length })}</span>
                      <button type="button" className="fz-btn fz-btn--sm" onClick={() => setQidiruv((p) => { const x = new URLSearchParams(p); x.delete('oy'); return x; }, { replace: true })}>{t('Hamma oylar')}</button>
                    </div>
                  )}
                  {korinadiganAktlar.map((a) => (
                    <div key={a.id} id={`aosr-akt-${a.id}`} tabIndex={-1} data-yangi={saqlandi?.id === a.id || undefined} className={`cursor-pointer px-4 py-2.5 hover:bg-surface-2 ${a.holat === 'bekor' ? 'opacity-60' : ''} ${saqlandi?.id === a.id ? 'bg-surface-2 ring-2 ring-accent/60' : ''}`} onClick={() => setForma({ ...a, komissiya: Array.isArray(a.komissiya) ? a.komissiya : [], holat: a.holat === 'bekor' ? 'yangi' : a.holat })}>
                      <div className="flex flex-wrap items-start justify-between gap-2 sm:flex-nowrap">
                        <div className="min-w-0">
                          <div className="flex flex-wrap items-center gap-x-2 gap-y-1 md:flex-nowrap">
                            <span className="w-6 shrink-0 text-right text-[11.5px] tabular-nums text-text-mute">{a.holat === 'bekor' ? '' : tartibNomi.get(a.id)}</span>
                            <span className="min-w-0 break-words text-[13px] font-medium text-text md:truncate" title={`№ ${a.raqam || '—'} · ${a.ish_nomi || '—'}`} data-testid="aosr-akt-nom">№ {a.raqam || '—'} · {a.ish_nomi || '—'}</span>
                            {aktHolatBelgisi(a, yuborilgan.get(a.id))}
                            {a.holat !== 'bekor' && qoralamaSababi(a) && !yuborilgan.has(a.id) && <span className="fz-chip fz-chip--warn" data-testid="aosr-avto-belgi" title={t('Tizim avtomatik yasagan qoralama — haqiqiy akt emas. Tekshiring yoki bekor qiling.')}>{t('avto-qoralama')}</span>}
                          </div>
                          <div className="mt-0.5 flex flex-wrap gap-1.5 text-[11.5px] text-text-mute">
                            <span>{t(TUR_NOMI[a.tur])}</span><span>·</span><span>{a.sana ?? t('sana yo‘q')}</span>
                            {a.holat !== 'bekor' && a.boglangan_ish_soni === 0
                              ? <span className="fz-chip fz-chip--warn" data-testid="aosr-bogsiz" title={t('Akt hech qaysi smeta ishini yopmaydi. Aktni oching, ishni belgilang va «Ochiq aktga ulash»ni bosing.')}>{t('Smeta ishiga bog‘lanmagan')}</span>
                              : <span className="fz-chip">{t('{n} ish', { n: a.boglangan_ish_soni })}</span>}
                            <span className={`fz-chip ${a.protokol_soni ? 'fz-chip--accent' : ''}`}>{t('{n} protokol', { n: a.protokol_soni })}</span>
                            {tartibMeta.get(a.id)?.razdel.nom && <span className="min-w-0 break-words md:truncate" title={tartibMeta.get(a.id)?.razdel.nom}>{tartibMeta.get(a.id)?.razdel.nom}</span>}
                            {a.holat !== 'bekor' && (sifat.get(a.id) ?? []).length > 0 && (
                              <span className="fz-chip" title={(sifat.get(a.id) ?? []).map((x) => t(AKT_SIFAT_NOM[x])).join('; ')}>{t('{n} ta maydon kamchiligi', { n: (sifat.get(a.id) ?? []).length })}</span>
                            )}
                            {a.holat !== 'bekor' && (tekshiruv.akt.get(a.id) ?? []).some((x) => x.daraja !== 'malumot') && (
                              <span className={`fz-chip ${(tekshiruv.akt.get(a.id) ?? []).some((x) => x.daraja === 'xato') ? 'fz-chip--warn' : ''}`} data-testid="aosr-tekshiruv-chip" title={(tekshiruv.akt.get(a.id) ?? []).filter((x) => x.daraja !== 'malumot').map(topilmaMatni).join('; ')}>{t('{n} ta tekshiruv topilmasi', { n: (tekshiruv.akt.get(a.id) ?? []).filter((x) => x.daraja !== 'malumot').length })}</span>
                            )}
                            {a.holat !== 'bekor' && <AktHajmBelgisi x={aktHajm.akt.get(a.id)} />}
                            {dublikat.has(a.id) && <span className="fz-chip fz-chip--warn" title={t('Shu obyektda bir xil ish nomli akt bor')}>{t('dublikat?')}</span>}
                            {a.holat !== 'bekor' && aosrSinovMatni(sinovHolat.get(a.id)) && (
                              <span className={`fz-chip ${sinovHolat.get(a.id)?.bloklangan ? 'fz-chip--warn' : ''}`} data-testid="aosr-sinov-chip" title={aosrSinovMatni(sinovHolat.get(a.id)) ?? ''}><AlertTriangle size={11} />{sinovHolat.get(a.id)?.holat.nomos.length ? t('Sinov mos emas') : t('Sinov natijasi kutilmoqda')}{sinovHolat.get(a.id)?.bloklangan ? ' · ' + t('yuborib bo‘lmaydi') : ''}</span>
                            )}
                            {a.holat !== 'bekor' && (labYoq.get(a.id) ?? []).length > 0 && (
                              <span className="fz-chip fz-chip--warn" title={t('Bu ish turiga laboratoriya protokoli kerak, lekin ulanmagan')}><AlertTriangle size={11} />{t('protokol yo‘q: {x}', { x: (labYoq.get(a.id) ?? []).map((x) => LAB_TALAB_NOM[x]).join(', ') })}</span>
                            )}
                          </div>
                        </div>
                        <div className="flex w-full flex-wrap items-center justify-end gap-1 sm:w-auto sm:max-w-[45%]">
                          {a.holat === 'yangi' && kompaniyaId && <span onClick={(e) => e.stopPropagation()}><KorikChaqiruv kompaniyaId={kompaniyaId} aosrId={a.id} /></span>}
                          {a.holat === 'yangi' && kompaniyaId && <span onClick={(e) => e.stopPropagation()}><ZakazchigaYuborish kompaniyaId={kompaniyaId} aktId={a.id} resurs="aosr" blok={sinovHolat.get(a.id)?.bloklangan ? aosrSinovMatni(sinovHolat.get(a.id)) : null} kamchiliklar={(sifat.get(a.id) ?? []).map((x) => AKT_SIFAT_NOM[x])} onYuborildi={yukla} /></span>}
                  {a.holat !== 'bekor' && kompaniyaId && <span onClick={(e) => e.stopPropagation()}><AosrFotoBiriktir kompaniyaId={kompaniyaId} aosrId={a.id} /></span>}
                          {a.holat !== 'bekor' && <button type="button" onClick={(e) => { e.stopPropagation(); void korish(a); }} className="fz-btn fz-btn--ghost fz-btn--sm" title={t('Saqlangan aktni hujjat shaklida ko‘rish (bepul)')} aria-label={t('Ko‘rish')} data-testid="aosr-korish"><Eye /> <span className="text-[11px]">{t('Ko‘rish')}</span></button>}
                          {a.holat !== 'bekor' && <button type="button" onClick={(e) => { e.stopPropagation(); void pdf(a); }} className="fz-btn fz-btn--ghost fz-btn--sm" title={t('PDF (6-ilova shakli)')} aria-label={t('PDF (6-ilova shakli)')} data-testid="aosr-pdf"><FileText /> <span className="text-[11px]">{t('PDF')}</span></button>}
                          {a.holat !== 'bekor' && kompaniyaId && <AosrSkanTugma kompaniyaId={kompaniyaId} aosrId={a.id} onTayyor={yukla} />}
                          <button type="button" onClick={(e) => { e.stopPropagation(); void shablon(a, 'xlsx'); }} className="fz-btn fz-btn--ghost fz-btn--sm" title={t('Shablon: xlsx')} aria-label={t('Shablon: xlsx')} data-testid="aosr-shablon-xlsx"><FileSpreadsheet /> <span className="text-[11px]">{t('Shablon: xlsx')}</span></button>
                          {a.holat !== 'bekor' && <button type="button" onClick={(e) => { e.stopPropagation(); void shablon(a, 'pdf'); }} className="fz-btn fz-btn--ghost fz-btn--sm" title={t('Shablon: PDF')} aria-label={t('Shablon: PDF')} data-testid="aosr-shablon-pdf"><FileText /> <span className="text-[11px]">{t('Shablon: PDF')}</span></button>}
                          <button type="button" onClick={(e) => { e.stopPropagation(); void bekorQil(a); }} className="fz-btn fz-btn--ghost fz-btn--icon fz-btn--sm" title={t('Bekor qilish')} aria-label={t('Bekor qilish')}><Unlink /></button>
                          {a.holat === 'yangi' && <ArxivTugma tur="aosr" id={a.id} nom={`№ ${a.raqam ?? ''}`} ikonFaqat onDone={() => { setForma(null); yukla(); }} />}
                        </div>
                      </div>
                    </div>
                  ))}
                </div>
              )}
            </section>
          </div>
        ) : (
          /* ── LABORATORIYA ── */
          <div className="grid grid-cols-1 gap-3 xl:grid-cols-[minmax(0,1.3fr)_minmax(0,1fr)]">
            <section className="fz-card" aria-label={t('Laboratoriya protokollari')}>
              <div className="fz-card__head">
                <h2 className="fz-card__title">{t('Laboratoriya protokollari ({n})', { n: protokollar.length })}</h2>
                <div className="flex gap-2">
                  <button type="button" onClick={() => void reestr('lab')} disabled={!protokollar.length} className="fz-btn fz-btn--sm fz-btn--ghost" title={t('РЕЕСТР ПРОТОКОЛОВ (Excel)')}><FileSpreadsheet /> {t('Reestr')}</button>
                  <button type="button" onClick={() => setPForma({ sinov_turi: 'beton', natija: 'kutilmoqda', laboratoriya_id: lablar[0]?.id ?? null, sana: new Date().toISOString().slice(0, 10), aosr_ids: [] })}
                    className="fz-btn fz-btn--sm fz-btn--primary"><Plus /> {t('Protokol')}</button>
                </div>
              </div>
              {lablar.length === 0 && <p className="fz-note fz-note--info m-3">{t('Laboratoriya kompaniyasi hali yo‘q — protokol formasida shu yerning o‘zida qo‘shing.')}</p>}
              {protokollar.length > 0 && (
                <div className="px-4 pt-3">
                  <div className="fz-split" role="img" aria-label={t('mos: {m} · mos emas: {e} · kutilmoqda: {k}', { m: labX.mos, e: labX.mosEmas, k: labX.kutilmoqda })}>
                    {labX.mos > 0 && <i style={{ background: 'var(--ok)', flexGrow: labX.mos }} />}
                    {labX.mosEmas > 0 && <i style={{ background: 'var(--danger)', flexGrow: labX.mosEmas }} />}
                    {labX.kutilmoqda > 0 && <i style={{ background: 'var(--warn)', flexGrow: labX.kutilmoqda }} />}
                  </div>
                </div>
              )}
              <div className="max-h-[70vh] overflow-auto p-3">
                <div className="fz-table-wrap">
                  <table className="fz-table">
                    <thead><tr>
                      <th>{t('№ / sana')}</th><th>{t('Laboratoriya')}</th><th>{t('Sinov')}</th>
                      <th>{t('Konstruksiya · marka')}</th><th className="fz-c-num">{t('Hajm')}</th><th>{t('Natija')}</th>
                      <th className="fz-c-num">{t('Summa')}</th><th>{t('Akt')}</th></tr></thead>
                    <tbody>
                      {protokollar.map((p) => (
                        <tr key={p.id} className="cursor-pointer" onClick={() => setPForma({ ...p, aosr_ids: p.aosr_ids ?? [] })}>
                          <td className="whitespace-nowrap">{p.raqam}<span className="block text-[11px] text-text-mute">{p.sana ?? '—'}</span></td>
                          <td>{p.laboratoriya ?? '—'}</td>
                          <td>{SINOV_TURI_NOM[p.sinov_turi]}</td>
                          <td>{p.konstruksiya ?? '—'}{p.marka ? ' · ' + p.marka : ''}</td>
                          <td className="fz-c-num">{p.hajm == null ? '' : Number(p.hajm).toLocaleString('ru-RU') + ' ' + (p.birlik ?? '')}</td>
                          <td><span className={`fz-stamp ${NATIJA_STAMP[p.natija] ?? ''}`}>{SINOV_NATIJA_NOM[p.natija]}</span></td>
                          <td className="fz-c-num">{p.summa == null ? '—' : pul2(Number(p.summa))}</td>
                          <td>{p.aosr_ids?.length ? p.aosr_ids.map((id) => aktlar.find((a) => a.id === id)?.raqam ?? id).join(', ') : <span className="text-warn">{t('ilova qilinmagan')}</span>}</td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
              </div>
              {labJami.length > 0 && (
                <div className="space-y-1 border-t border-border px-4 py-3 text-[12px]">
                  <div className="font-semibold text-text-dim">{t('Laboratoriyalar bo‘yicha jami')}</div>
                  {labJami.map(([nom, x]) => (
                    <div key={nom} className="flex justify-between gap-2 text-text-dim">
                      <span>{nom} · {t('{n} protokol', { n: x.soni })}{x.mosEmas ? <b className="text-danger"> · {t('{n} mos emas', { n: x.mosEmas })}</b> : null}</span>
                      <span className="tabular-nums">{x.nomalum ? t('{n} ta summasiz', { n: x.nomalum }) + ' · ' : ''}{pul2(x.summa ?? 0)}</span>
                    </div>
                  ))}
                </div>
              )}
            </section>

            <section className="fz-card p-4" aria-label={t('Protokol')}>
              {!pForma ? <p className="text-[13px] text-text-mute">{t('Protokolni tanlang yoki yangisini qo‘shing.')}</p> : (
                <div className="space-y-2.5">
                  <div className="flex items-center justify-between"><div className="text-[14px] font-semibold text-text">{pForma.id ? t('Protokol № {r}', { r: pForma.raqam ?? '' }) : t('Yangi protokol')}</div>
                    <button type="button" onClick={() => setPForma(null)} className="fz-btn fz-btn--ghost fz-btn--icon fz-btn--sm" aria-label={t('Yopish')}><X /></button></div>
                  <div><span className={lbl}>{t('Laboratoriya')}</span>
                    <select className={inp} value={pForma.laboratoriya_id ?? ''} onChange={(e) => setPForma((x) => (x ? { ...x, laboratoriya_id: e.target.value ? Number(e.target.value) : null } : x))}>
                      <option value="">{t('— tanlanmagan —')}</option>{lablar.map((l) => <option key={l.id} value={l.id}>{l.nom}</option>)}</select>
                    <details className="mt-1 text-[12px]" open={lablar.length === 0}><summary className="cursor-pointer text-accent">{t('Yangi laboratoriya qo‘shish')}</summary>
                      <div className="mt-1 flex flex-wrap items-center gap-1"><input aria-label={t('Laboratoriya nomi')} className="h-8 min-w-[10rem] flex-1 px-2 text-[13px]" value={yangiLab.nom} onChange={(e) => setYangiLab((y) => ({ ...y, nom: e.target.value }))} placeholder={t('Laboratoriya nomi')} />
                        <input aria-label={t('STIR')} className="h-8 w-28 px-2 text-[13px]" inputMode="numeric" value={yangiLab.inn} onChange={(e) => setYangiLab((y) => ({ ...y, inn: e.target.value }))} placeholder={t('STIR')} />
                        <button type="button" className="fz-btn fz-btn--sm" onClick={() => void labQosh()}><Plus /> {t('Qo‘shish')}</button></div>
                      {boshqaKontragent.length > 0 && <div className="mt-1 flex flex-wrap items-center gap-1"><select aria-label={t('Mavjud kontragent')} className="h-8 min-w-[10rem] flex-1 px-2 text-[13px]" value={tanlanganKontragent} onChange={(e) => setTanlanganKontragent(e.target.value)}><option value="">{t('— mavjud kontragentdan —')}</option>{boshqaKontragent.map((k) => <option key={k.id} value={k.id}>{k.nom}</option>)}</select>
                        <button type="button" className="fz-btn fz-btn--sm" disabled={!tanlanganKontragent} onClick={() => void kontragentniLabQil()}>{t('Laboratoriya qilish')}</button></div>}</details></div>
                  <div className="grid grid-cols-2 gap-2">
                    <div><span className={lbl}>{t('Protokol № *')}</span><input className={inp} value={pForma.raqam ?? ''} onChange={pf('raqam')} /></div>
                    <div><span className={lbl}>{t('Sana')}</span><input type="date" className={inp} value={pForma.sana ?? ''} onChange={pf('sana')} /></div>
                    <div><span className={lbl}>{t('Sinov turi')}</span><select className={inp} value={pForma.sinov_turi ?? 'beton'} onChange={(e) => setPForma((x) => (x ? { ...x, sinov_turi: e.target.value as SinovTuri } : x))}>{Object.entries(SINOV_TURI_NOM).map(([k, v]) => <option key={k} value={k}>{v}</option>)}</select></div>
                    <div><span className={lbl}>{t('Natija')}</span><select className={inp} value={pForma.natija ?? 'kutilmoqda'} onChange={(e) => setPForma((x) => (x ? { ...x, natija: e.target.value as SinovNatija } : x))}>{Object.entries(SINOV_NATIJA_NOM).map(([k, v]) => <option key={k} value={k}>{v}</option>)}</select></div>
                    <div><span className={lbl}>{t('Konstruksiya')}</span><input className={inp} value={pForma.konstruksiya ?? ''} onChange={pf('konstruksiya')} placeholder={t('Фундамент Фм-1')} /></div>
                    <div><span className={lbl}>{t('Marka / klass')}</span><input className={inp} value={pForma.marka ?? ''} onChange={pf('marka')} placeholder="B25" /></div>
                    <div><span className={lbl}>{t('Hajm')}</span><input className={inp} inputMode="decimal" value={pForma.hajm ?? ''} onChange={(e) => setPForma((x) => (x ? { ...x, hajm: e.target.value === '' ? null : (e.target.value.replace(',', '.') as unknown as number) } : x))} /></div>
                    <div><span className={lbl}>{t('Birlik')}</span><input className={inp} value={pForma.birlik ?? ''} onChange={pf('birlik')} placeholder={t('м3')} /></div>
                    <div><span className={lbl}>{t('Invoys №')}</span><input className={inp} value={pForma.invoys_raqam ?? ''} onChange={pf('invoys_raqam')} /></div>
                    <div><span className={lbl}>{t('Invoys sanasi')}</span><input type="date" className={inp} value={pForma.invoys_sana ?? ''} onChange={pf('invoys_sana')} /></div>
                    <div className="col-span-2"><span className={lbl}>{t('Summa (bo‘sh — noma’lum)')}</span><MoneyInput className={inp} inputMode="decimal" value={pForma.summa ?? ''} onValueChange={(moneyValue) => setPForma((x) => (x ? { ...x, summa: moneyValue === '' ? null : (moneyValue.replace(/\s/g, '').replace(',', '.') as unknown as number) } : x))} /></div>
                  </div>
                  <div><span className={lbl}>{t('Izoh')}</span><input className={inp} value={pForma.izoh ?? ''} onChange={pf('izoh')} /></div>
                  <div><span className={lbl}>{t('Qaysi aktlarga ilova')}</span>
                    <div className="max-h-32 space-y-0.5 overflow-y-auto rounded border border-border p-1.5">
                      {faolAktlar.length === 0 && <div className="text-[11.5px] text-text-mute">{t('Akt yo‘q')}</div>}
                      {faolAktlar.map((a) => (
                        <label key={a.id} className="flex items-center gap-1.5 text-[12px] text-text">
                          <input type="checkbox" checked={pForma.aosr_ids?.includes(a.id) ?? false}
                            onChange={(e) => { setPForma((x) => (x ? { ...x, aosr_ids: e.target.checked ? [...(x.aosr_ids ?? []), a.id] : (x.aosr_ids ?? []).filter((y) => y !== a.id) } : x)); if (e.target.checked && !pForma.id) aktdanToldir(a); }} />
                          № {a.raqam ?? '—'} · {a.ish_nomi ?? ''}
                        </label>
                      ))}
                    </div></div>
                  <div className="flex justify-between pt-1">
                    {pForma.id ? <button type="button" onClick={() => { const p = protokollar.find((x) => x.id === pForma.id); if (p) void pBekor(p); }} className="fz-btn fz-btn--sm fz-btn--ghost">{t('Bekor qilish')}</button> : <span />}
                    <button type="button" onClick={() => void pSaqla()} disabled={saqlanmoqda} className="fz-btn fz-btn--primary"><Save /> {t('Saqlash')}</button>
                  </div>
                </div>
              )}
            </section>
          </div>
        )}
        <p className="flex items-center gap-1.5 text-[11.5px] text-text-mute"><ShieldCheck size={13} />{t('Qiymat yo‘q bo‘lsa — bo‘sh qoladi (o‘ylab topilmaydi); Excel blankida to‘ldirish chizig‘i chiqadi.')}</p>
      </div>
    </Sahifa>
  );
}
