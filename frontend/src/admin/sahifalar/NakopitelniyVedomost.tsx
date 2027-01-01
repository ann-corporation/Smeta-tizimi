import { ObyektOptionlari } from '../../umumiy/ui/ObyektOptionlari';
import { kodTeng } from '../../i18n/lotin-kirill';
import { BoshHolatYol } from '../../components/modullarim/BoshHolatYol';
import { useEffect, useMemo, useRef, useState, type CSSProperties } from 'react';
import { NakopitelniyGrafik } from '../../components/nakopitelniy/NakopitelniyGrafik';
import { nakFaktJami } from '../../lib/nakopitelniy-korinish';
import { TolovForma } from '../../components/moliya/TolovForma';
import { Search, Download, RefreshCw, AlertTriangle, CreditCard, Eye, Plus, Trash2, ClipboardPaste, FileSpreadsheet, FileText, History, Settings2 } from 'lucide-react';
import { useHujjatKorinish } from '../../umumiy/hujjat/HujjatKorinish';
import { useKompaniya } from '../../umumiy/kontekst/KompaniyaKontekst';
import { usePTOWorkspace } from '../../umumiy/kontekst/PTOWorkspaceContext';
import { ZanjirChizigi } from '../components/ZanjirChizigi';
import { f2Yorliq } from '../../lib/f2-holat-yorliq';
import { useF2Rejim } from '../../lib/useF2Rejim';
import { useSahifaKontekst } from '../../lib/jarvis/useSahifaKontekst';
import { sahifaHolati } from '../../lib/jarvis/sahifa-kontekst';
import { AiSon } from '../../umumiy/ui/AiKorsatkich';
import { sbT2KompaniyalarOl, yangiOperationId, type T2Kompaniya, type T2Obyekt } from '../../api/supabase';
import { obyektlarKeshdan, useIxtiyoriyQueryClient } from '../../api/t2-obyektlar-kesh';
import { sbT2ShartnomaBogOl, sbT2ShartnomalarOl, zakazchikRekvizit, type Shartnoma } from '../../api/t2-shartnoma';
import type { Forma3Rekvizit } from '../../lib/forma3-export';
import { ogohQatori } from '../zakazchik/bugun-yordam';
import type { TolovOgohlantirish } from '../../api/t2-tomon';
import { TolovDublikatEslatma } from '../buxgalteriya/TolovDublikatEslatma';
import { eskirganYorliq, shartnomaSvodOl, sverkaXato, sverkaYozuvYoz, t2NakopitelniyToliq, tolovYoz, type NakopitelniyProgress, type NakopitelniyQator, type NakopitelniyDavr, type NakopitelniyJami, type SverkaYozuvTur } from '../../api/t2-nakopitelniy';
import { shartnomaSvodi, somga, sverkaHisobla, sverkaMatniniOqi, tiyin, type F3Holat, type SvodShartnoma, type SverkaImportNatija, type TolovTur } from '../../lib/nakopitelniy-svod';
import { MoneyInput } from '../../umumiy/ui/MoneyInput';
import { HujjatToliqEmasXato, NDS_SUKUT_FOIZ, shartnomaSvodXlsx, sverkaXlsx } from '../../lib/nakopitelniy-vedomost-export';
import type { SvodYaxlit } from '../../lib/svod-yaxlit';
import { t } from '../../i18n/til';
import PulTahlil from '../../components/boss-decision/PulTahlil';
import { hujjatYarat as hujjatYaratYuklab } from '../../api/hujjat-yarat';
import { forma3Hujjat, type Forma3ExportOptions, type Forma3Shakl } from '../../lib/forma3-export';
import { Forma3ShaklTanlagich } from '../../components/forma3/Forma3ShaklTanlagich';
import { Forma3RejimTanlagich, Forma3ShartnomaPanel, type F3Rejim } from '../../components/forma3/Forma3ShartnomaPanel';
import { f3ShaklOl, f3ShaklSaqla } from '../../lib/forma3-shakl-tanlov';
import { sbT2F2TafsilotOl } from '../../api/t2-narx';
import { aktlarBahosiOl } from '../../lib/oylik-hujjat/akt-baho';
import { ozgarishRoyxatOl } from '../../api/t2-document-control';
import { t2ObyektNakrutka, type NakrutkaKaskad, type NakrutkaKoeffitsientlar } from '../../api/t2-nakrutka';
import type { Podval } from '../../lib/hisob-yadro';
import { nakopitelniyAktlarKOplate, nakopitelniyAktUstunOl, nakopitelniyHujjatQur, nakopitelniyOylarOl, nakopitelniyQatorlarniTayyorla, nakopitelniySmetaNakrutka, nakopitelniyUstamaOl, nakopitelniyUstamaTayyorEmas, nakopitelniyYukla, type NakopitelniyUstama } from '../../lib/oylik-hujjat/nakopitelniy';
import { HujjatTomonlariPanel, useHujjatTomonlari } from '../../umumiy/hujjat/HujjatTomonlari';
import { downloadBlob } from '../../lib/construction-document-control/export/download-helper';
import { davrManbasi } from '../../lib/imzo/nashr';
import { forma3QoralamaManba, obyektHujjatManba, shartnomaHujjatManba } from '../../lib/disk-hujjat';
import { toast } from '../../umumiy/ui/Toast';
import { forma3Tayyorgarlik } from '../../lib/pto-markazi/forma3-tayyorgarlik';
import { hujjatTokenBilan } from '../../lib/token-hujjat';
import { diskJoy } from '../../lib/disk-joy';
type BerDisk = Parameters<typeof hujjatTokenBilan>[0]['disk'];
import type { SmetaModel } from '../../lib/smeta-model';
import { validatePtoHierarchy, type PtoF3LineageInput, type PtoLineageScope } from '../../lib/pto-document-lineage';
import { f3CertifiedHajm, f3CertifiedSources, f2OyKesimi } from '../../lib/pto-document-lineage/f3-sources';
import { Maydon, Sahifa } from '../../umumiy/ui/Sahifa';
import { tasdiqSora } from '../../umumiy/ui/Tasdiq';
import { AmalMenyu } from '../../components/nakopitelniy/AmalMenyu';
import { DavrChiziq } from '../../components/nakopitelniy/DavrChiziq';
import { NakopitelniyKpi } from '../../components/nakopitelniy/NakopitelniyKpi';
import { bajarilmadiRoyxatOl } from '../../api/t2-bajarilmadi';
import { f2AktUstunlari } from '../../lib/nakopitelniy-akt-ustun';
import { NakopitelniyJadval } from '../../components/nakopitelniy/NakopitelniyJadval';
import { ShartnomaQuvur } from '../../components/nakopitelniy/ShartnomaQuvur';
import { PereraschetBolimi } from './PereraschetBolimi';
import { SverkaImportPanel } from '../../components/sverka-import/SverkaImportPanel';
import { raqamTozala } from '../../lib/raqam-belgi';
import { profilToliqNom } from '../../lib/kompaniya-profil-toliq';
import { useRuxsat } from '../../umumiy/kontekst/useRuxsat';

/**
 * T2-PTO-OWNER-CRITICAL-CLOSURE P0-3: the real, line-by-line PTO nakopitelniy
 * vedomost -- ISH / SMETA / FAKT / PREV F2 / CURRENT F2 / CUMULATIVE F2 /
 * REMAINING, off t2_nakopitelniy_v2 (canonical; Fakt 20261011100000, barg
 * jami + sahifalash 20261101090000). Replaces the one-line KPI
 * summary that used to stand in for this. Approved-only cumulative: a draft
 * F2 never appears in oldingi/joriy/jami -- only t2_akt.holat='tasdiqlangan'
 * rows are summed there (t2_nakopitelniy_v1's own join condition).
 */

function Sessiya({ companyId }: { companyId: number }) {
  const [objects, setObjects] = useState<T2Obyekt[]>([]);
  const qc = useIxtiyoriyQueryClient();
  const workspace = usePTOWorkspace();
  const objectId = workspace.scope.objectId ? String(workspace.scope.objectId) : '';
  const setObjectId = (value: string) => workspace.setObjectId(value ? Number(value) : null);
  const requestId = useRef(0);
  /** Yagona smeta modeli (daraxt + zamena bog'lanishi) — to'liq qayta o'qishda ham izohlar uchun. */
  const modelRef = useRef<SmetaModel | null>(null);
  const [davrlar, setDavrlar] = useState<NakopitelniyDavr[]>([]);
  const [davr, setDavr] = useState('');
  const [qatorlar, setQatorlar] = useState<NakopitelniyQator[]>([]);
  const [jami, setJami] = useState<NakopitelniyJami | null>(null);
  const [obyektNom, setObyektNom] = useState('');
  const [loyihaId, setLoyihaId] = useState<number | null>(null);
  const [obyektKompaniyaId, setObyektKompaniyaId] = useState<number | null>(null);
  const [qidiruv, setQidiruv] = useState('');
  const [busy, setBusy] = useState(false);
  /** Katta obyekt: sahifalab yuklash progressi (prod 2026-10-27 — foydalanuvchi kutayotganini ko'rsin). */
  const [progress, setProgress] = useState<NakopitelniyProgress | null>(null);
  /** Kesh fonda hisoblanmoqda (birinchi marta yoki yangilanish): "hisoblanmoqda…" + ko'rinadigan oynada ~30 s da qayta so'rash (ko'pi bilan 10 marta). */
  const [hisoblanmoqda, setHisoblanmoqda] = useState(0);
  /** Eskirgan nusxa ko'rsatilmoqda: ISO vaqt (yoki ''), yangi bo'lsa null. */
  const [eskirganVaqt, setEskirganVaqt] = useState<string | null>(null);
  const [xato, setXato] = useState('');
  /** Egasi 2026-09-30: jadvalda ham har tasdiqlangan F2 oyi alohida ustun (+ ИТОГО). */
  const [oyKesim, setOyKesim] = useState<ReturnType<typeof f2OyKesimi> | null>(null);
  /** Har F-2 — alohida ustun (xlsx bilan bir tuzilma); F2 tafsiloti o'qilmasa — oy ustunlari. */
  const [aktUstun, setAktUstun] = useState<ReturnType<typeof f2AktUstunlari> | null>(null);

  useEffect(() => {
    let active = true;
    // Umumiy kesh (Holat/Fakt/PTO kontekst bilan bitta so'rov).
    void obyektlarKeshdan(qc, companyId).then(r => { if (active && r.ok) setObjects((r.qatorlar || []) as T2Obyekt[]); });
    return () => { active = false; };
  }, [companyId, qc]);

  // Ikki narx (egasi): hujjatda к оплате = прямые × Kf — obyekt/shartnoma nakrutka foizlari.
  const [nakrutka, setNakrutka] = useState<NakrutkaKoeffitsientlar | null>(null);
  const [nakrutkaKaskadi, setNakrutkaKaskadi] = useState<NakrutkaKaskad | null>(null);
  /** Maxsus nakrutka podvali (konstruktor) — null: standart kaskad. */
  const [podval, setPodval] = useState<Podval | null>(null);
  /** Server kesimi (cats / cats_kaskad / svod_yaxlit) — obyekt ustamalisi yagona obyektUstamali orqali. */
  const [nakrutkaJavob, setNakrutkaJavob] = useState<Awaited<ReturnType<typeof t2ObyektNakrutka>> | null>(null);
  /** Podval o'qildi (null — standart kaskad); o'qilmaguncha smeta к оплате hisoblanmaydi (standart bilan «miltillamasin»). */
  const [podvalOqildi, setPodvalOqildi] = useState(false);
  /** Nakrutka o'qish xatosi — jim yutilmaydi, ekranda ko'rsatiladi. */
  const [nakrutkaXato, setNakrutkaXato] = useState<string | null>(null);
  useEffect(() => {
    let active = true;
    setNakrutka(null);
    setNakrutkaKaskadi(null);
    setPodval(null);
    setPodvalOqildi(false);
    setNakrutkaJavob(null);
    setNakrutkaXato(null);
    if (!objectId) return;
    // Yagona yuklagich (lib/oylik-hujjat/nakopitelniy): oylik paket ham aynan shuni chaqiradi.
    void nakopitelniyUstamaOl(companyId, Number(objectId)).then((u) => {
      if (!active) return;
      setNakrutkaXato(u.xato); setNakrutka(u.koeffitsientlar as NakrutkaKoeffitsientlar | null); setNakrutkaKaskadi(u.kaskad); setNakrutkaJavob(u.javob);
      setPodval(u.podval); setPodvalOqildi(u.podvalOqildi);
    });
    return () => { active = false; };
  }, [objectId]);

  /**
   * F3 (СПРАВКА-СЧЕТ-ФАКТУРА) titulidagi TO'LIQ rekvizitlar — egasi
   * (2026-09-28): "har tarafni rekvizitlarini qo'ya oladigan kuchli hujjat".
   * ПОДРЯДЧИК — kompaniyaning o'z profili (t2_kompaniya); ЗАКАЗЧИК —
   * obyektga bog'langan shartnomaning rekviziti. Ikkalasi ham bo'sh bo'lishi
   * mumkin (hali kiritilmagan) — bu holda titulda o'sha qator ko'rinmaydi
   * (`forma3-export.ts` ikkiTomonRekvizit qoidasi), o'ylab to'qilmaydi.
   */
  const [kompaniyalar, setKompaniyalar] = useState<T2Kompaniya[]>([]);
  useEffect(() => {
    let active = true;
    void sbT2KompaniyalarOl().then((r) => { if (active && r.ok) setKompaniyalar((r.qatorlar || []) as T2Kompaniya[]); }).catch(() => undefined);
    return () => { active = false; };
  }, []);
  const pudratchiRek = useMemo<Forma3Rekvizit | null>(() => {
    const k = kompaniyalar.find((x) => x.id === companyId);
    return k ? { toliqNom: profilToliqNom(k), manzil: k.manzil, telefon: k.telefon, hisobRaqam: k.hisob_raqam, bank: k.bank, mfo: k.mfo, inn: k.inn, oked: k.oked, rahbar: k.rahbar, boshHisobchi: k.bosh_hisobchi ?? null } : null;
  }, [kompaniyalar, companyId]);
  const [zakazchikRek, setZakazchikRek] = useState<Forma3Rekvizit | null>(null);
  const [shartnoma, setShartnoma] = useState<{ raqam: string; sana: string | null; summa: number | null } | null>(null);
  const [shartnomaId, setShartnomaId] = useState<number | null>(null);
  useEffect(() => {
    let active = true;
    setZakazchikRek(null); setShartnoma(null); setShartnomaId(null);
    if (!objectId) return;
    void (async () => {
      const bog = await sbT2ShartnomaBogOl(Number(objectId));
      if (!active || !bog.ok) return;
      const shId = (bog.qatorlar || []).find((x) => x.obyekt_id === Number(objectId))?.shartnoma_id;
      if (shId == null) return;
      setShartnomaId(shId);
      const sh = await sbT2ShartnomalarOl(companyId, false);
      if (!active || !sh.ok) return;
      const s = (sh.qatorlar || []).find((x) => x.id === shId);
      if (!s) return;
      // KANONIK yo'l (egasi 2026-09-28): avval `zakazchik_kompaniya_id`
      // bog'lanishidan (rekvizit bir marta kompaniya profilida kiritiladi);
      // bog'lanmagan bo'lsa shartnomaning o'z zaxira matn maydonlaridan.
      setZakazchikRek(zakazchikRekvizit(s, (id) => kompaniyalar.find((x) => x.id === id)));
      // Shartnoma sanasi bazada alohida saqlanmaydi (faqat yaratildi — texnik
      // sana) — shuning uchun F3 titulidagi "от ..." faqat egasi qo'lda
      // kiritsa chiqadi; hozircha raqam + summa yetarli, sana UNKNOWN.
      setShartnoma({ raqam: s.raqam, sana: null, summa: s.jami_nds_bilan ?? s.summa_bez_nds });
    })().catch(() => undefined);
    return () => { active = false; };
  // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [objectId, companyId, kompaniyalar]);

  const yukla = async (objId: number, tanlanganDavr: string) => {
    const currentRequest = ++requestId.current;
    setBusy(true); setXato('');
    try {
      // Yagona smeta modeli (lib/smeta-model): daraxt, zamena bog'lanishi va o'zgarish izohlari bir joydan.
      const y = await nakopitelniyYukla(objId, tanlanganDavr || null, { kompaniyaId: companyId, ruxsatEskirgan: true, onProgress: (p) => { if (currentRequest === requestId.current) setProgress(p); } });
      if (currentRequest !== requestId.current) return;
      if ('xato' in y) {
        if (y.hisoblanmoqda) { setHisoblanmoqda((n) => n + 1); setQatorlar([]); return; }
        setHisoblanmoqda(0); setXato(y.xato); setQatorlar([]); return;
      }
      setHisoblanmoqda(0); setEskirganVaqt(y.r.eskirgan ? (y.r.hisoblangan_vaqt ?? '') : null);
      const { r, model } = y;
      modelRef.current = model;
      // Egasi 2026-09-29: qo'shimcha/zamena qatorlarining tartib raqami smeta oxirida — barcha hujjatlar DARAXT tartibida.
      setQatorlar(y.qatorlar);
      setOyKesim(y.oyKesim);
      setAktUstun(y.aktUstun?.aktlar?.length ? y.aktUstun : null);
      setJami(r.jami); setDavrlar(r.davrlar); setDavr(r.davr); setObyektNom(r.obyekt.nom);
      setLoyihaId(r.obyekt.loyiha_id);
      setObyektKompaniyaId(r.obyekt.kompaniya_id);
      setTruncated(Boolean(r.truncated));
    } catch { if (currentRequest === requestId.current) setXato('Ma’lumotlarni yuklab bo‘lmadi. Yangilab qayta urinib ko‘ring.'); }
    finally { if (currentRequest === requestId.current) { setBusy(false); setProgress(null); } }
  };

  // Hisoblanmoqda: ~30 s dan keyin qayta so'raydi; yashirin oynada kutadi (ko'rinadigan bo'lganda davom etadi); ko'pi bilan 10 urinish.
  useEffect(() => {
    if (hisoblanmoqda <= 0 || hisoblanmoqda > 10 || !objectId) return;
    let tm: ReturnType<typeof setTimeout> | undefined;
    const qayta = () => { if (document.visibilityState === 'visible') void yukla(Number(objectId), workspace.scope.periodId || ''); else document.addEventListener('visibilitychange', qayta, { once: true }); };
    tm = setTimeout(qayta, 30_000);
    return () => { if (tm) clearTimeout(tm); document.removeEventListener('visibilitychange', qayta); };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [hisoblanmoqda, objectId]);

  useEffect(() => {
    ++requestId.current;
    setHisoblanmoqda(0); setEskirganVaqt(null);
    setQatorlar([]); setJami(null); setDavrlar([]); setDavr(''); setXato('');
    if (!objectId) { setBusy(false); return; }
    void yukla(Number(objectId), workspace.scope.periodId || '');
    return () => { ++requestId.current; };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [objectId, workspace.scope.periodId]);

  const filtr = qidiruv.trim().toLowerCase();
  const korinadigan = useMemo(() => {
    if (!filtr) return qatorlar;
    const byId = new Map(qatorlar.map(q => [q.qator_id, q]));
    const keep = new Set<number>();
    for (const q of qatorlar) {
      if (kodTeng(q.kod, filtr) || (q.kod || '').toLowerCase().includes(filtr) || (q.nom || '').toLowerCase().includes(filtr)) {
        let current: NakopitelniyQator | undefined = q;
        while (current) {
          if (keep.has(current.qator_id)) break;
          keep.add(current.qator_id);
          current = current.ota_id == null ? undefined : byId.get(current.ota_id);
        }
      }
    }
    // Eski RPC parent ID bermasa, foydalanuvchi hech bo'lmaganda bo'lim
    // sarlavhasini yo'qotmasin. Yangi canonical oqimda esa faqat haqiqiy
    // ajdodlar ko'rsatiladi.
    if (!qatorlar.some(q => q.ota_id != null)) return qatorlar.filter(q => q.tur === 'rz' || keep.has(q.qator_id));
    return qatorlar.filter(q => keep.has(q.qator_id));
  }, [qatorlar, filtr]);

  // Qator tartibi canonical tartib; ierarxiya esa ota_id/daraja bilan
  // ko'rsatiladi. Keyingi satrga qarab RZ ni o'chirish mumkin emas: ichma-ich
  // RZ bo'limlarida bunday usul bo'limlarni yo'qotadi.
  const gorunumRows = korinadigan;

  const [tomonlar, setTomonlar, imzoTafsilot] = useHujjatTomonlari(companyId, objectId ? Number(objectId) : null);
  const [ndsFoiz, setNdsFoiz] = useState(String(NDS_SUKUT_FOIZ));
  const [truncated, setTruncated] = useState(false);
  /**
   * Smeta «к оплате» — BITTA yadro hisobi (`obyektUstamali`: server kesimi + svod yaxlit + podval/koeffitsientlar), hujjat bilan
   * bir xil. Muqobil manbalar (server kaskadi / jami.smeta_nakrutka) yo'q: kirish yetishmasa — «не определена» va sababi.
   */
  const ustama = useMemo((): NakopitelniyUstama => ({ koeffitsientlar: nakrutka, kaskad: nakrutkaKaskadi, javob: nakrutkaJavob, podval, podvalOqildi, xato: nakrutkaXato }),
    [nakrutka, nakrutkaKaskadi, nakrutkaJavob, podval, podvalOqildi, nakrutkaXato]);
  const smetaNakrutkaHisob = useMemo(() => nakopitelniySmetaNakrutka(ustama, jami), [ustama, jami]);
  /** Eksport darvozasi: ustama/podval o'qilmagan yoki xato — hujjat yasalmaydi (sababi bilan). */
  const ustamaTayyorEmas = (): string | null => nakopitelniyUstamaTayyorEmas(ustama);
  const smetaNakrutka = smetaNakrutkaHisob.qiymat;

  /** Hujjat faqat TO'LIQ ro'yxatdan yasaladi: ekrandagi ro'yxat qisqa bo'lsa
   *  (server sukuti 500 qator) — server sahifalari avtomat oxirigacha o'qiladi
   *  (egasi qarori Q4). Baribir to'liq kelmasa — eksport bloklanadi. */
  const [eksportBusy, setEksportBusy] = useState(false);
  const toliqQatorlar = async (): Promise<NakopitelniyQator[] | null> => {
    if (eskirganVaqt !== null) { setXato("Nakopitelniy yangilanmoqda: hujjat uchun aniq ma'lumot kerak, birozdan so'ng qayta urinib ko'ring."); return null; }
    if (!truncated) return qatorlar;
    setEksportBusy(true);
    try {
      const r = await t2NakopitelniyToliq(Number(objectId), davr || null, false, { onProgress: setProgress });
      if (!r.ok) {
        setXato(r.code === 'NAKOPITELNIY_OZGARDI' ? 'O‘qish paytida smeta qatorlari o‘zgardi — qayta urinib ko‘ring.' : (r.xato || r.code || 'Yuklanmadi'));
        return null;
      }
      if (r.truncated) { setXato('Hujjat yasalmadi: server ro‘yxatni to‘liq bermadi — chala hujjat chiqarilmaydi.'); return null; }
      const bj = await bajarilmadiRoyxatOl(companyId, Number(objectId)).then((x) => (x.ok ? x.qatorlar : null)).catch(() => null);
      return nakopitelniyQatorlarniTayyorla(r.qatorlar, modelRef.current, bj);
    } finally { setEksportBusy(false); setProgress(null); }
  };
  const stavkaOl = (): number | null => {
    const t = ndsFoiz.trim();
    if (t === '') return null;
    const x = Number(t.replace(',', '.'));
    return Number.isFinite(x) && x >= 0 ? x : null;
  };

  /** Barcha rasmiy exportlar uchun bir xil canonical company/project/object/contract gate. */
  const canonicalScopeOl = async (): Promise<{ scope: PtoLineageScope | null; warning?: string } | null> => {
    if (!objectId || obyektKompaniyaId !== companyId) {
      setXato('Hujjat obyekti tanlangan kompaniyaga tegishli ekanligi tasdiqlanmadi.');
      return null;
    }
    if (!loyihaId) return { scope: null, warning: 'Loyiha rekvizitlari bog‘lanmagan; hujjatda ular bo‘sh qoldiriladi.' };
    const bog = await sbT2ShartnomaBogOl(Number(objectId));
    const boglar = bog.ok ? (bog.qatorlar ?? []) : [];
    if (boglar.length !== 1) return { scope: null, warning: 'Shartnoma tanlanmagan yoki bir nechta bog‘lanish bor; shartnoma rekvizitlari bo‘sh qoldiriladi.' };
    const shartnomalar = await sbT2ShartnomalarOl(companyId, false);
    const shartnoma = shartnomalar.ok ? (shartnomalar.qatorlar ?? []).find((x) => x.id === boglar[0].shartnoma_id) : undefined;
    if (!shartnoma) return { scope: null, warning: 'Shartnoma rekvizitlari o‘qilmadi; hujjatda ular bo‘sh qoldiriladi.' };
    const hierarchy = validatePtoHierarchy({
      companyId, projectId: Number(loyihaId), objectId: Number(objectId), contractId: shartnoma.id,
      projectCompanyId: companyId,
      objectCompanyId: obyektKompaniyaId,
      objectProjectId: Number(loyihaId),
      contractCompanyId: shartnoma.kompaniya_id,
      contractProjectId: shartnoma.loyiha_id,
      linkedContractIds: [shartnoma.id],
    });
    if (!hierarchy.ok) { setXato('Shartnoma tanlangan kompaniya, loyiha va obyektga mos kelmayapti. Bog‘lanishni tekshiring.'); return null; }
    return { scope: { companyId, projectId: Number(loyihaId), objectId: Number(objectId), contractId: shartnoma.id, periodId: davr } };
  };

  /** ФОРМА № 3 — СПРАВКА О СТОИМОСТИ ВЫПОЛНЕННЫХ РАБОТ И ЗАТРАТ (счет-фактура
   *  к актам формы № 2). Manba: to‘liq nakopitelniy + TASDIQLANGAN F2 oylik
   *  summalari (t2_f2_tafsilot, akt_holat='tasdiqlangan') + tasdiqlangan
   *  olib_tashlash o‘zgarishlari (СМЕТНАЯ dan chiqadi). Egasi qarori (2026-09-26):
   *  jami — nakrutka kaskadi, «за отчетный период» ВСЕГО К ОПЛАТЕ = shu davr
   *  tasdiqlangan F2 к оплате jamisi (tiyingacha); farq — diqqat, yashirilmaydi. */
  const [forma3Busy, setForma3Busy] = useState(false);
  // Forma-3 shakli (egasi 2026-11-03): to'liq / bir qatorli; tanlov kompaniya bo'yicha eslanadi (faqat qulaylik).
  const [f3Shakl, setF3Shakl] = useState<Forma3Shakl>(() => f3ShaklOl(companyId));
  useEffect(() => { setF3Shakl(f3ShaklOl(companyId)); }, [companyId]);
  const f3ShaklOzgar = (x: Forma3Shakl) => { setF3Shakl(x); f3ShaklSaqla(companyId, x); };
  const [forma3Diqqat, setForma3Diqqat] = useState<Array<{ nom: string; sabab: string }>>([]);
  /** Forma 3 rejimi (egasi 2026-12-11): «Obyekt» — shu obyekt F3 si (eski xulq); «Shartnoma» — bitta F3, shartnomaning barcha obyektlari. */
  const [f3Rejim, setF3Rejim] = useState<F3Rejim>(() => (typeof window !== 'undefined' && new URLSearchParams(window.location.search).get('f3') === 'shartnoma' ? 'shartnoma' : 'obyekt'));
  const forma3EksportQil = async (korish = false) => {
    setXato(''); setForma3Diqqat([]);
    const ux = ustamaTayyorEmas(); if (ux) { setXato(ux); return; }
    if (!objectId || !davr) { setXato('F3 uchun tasdiqlangan F2 davri yo‘q — hujjat yasalmadi.'); return; }
    setForma3Busy(true);
    try {
      const context = await canonicalScopeOl();
      if (!context) return;
      const scope = context.scope;
      const rows = await toliqQatorlar();
      if (!rows) return;
      const taf = await sbT2F2TafsilotOl({ obyektId: Number(objectId), tur: 'f2' });
      if (!taf.ok || taf.toliq === false || !taf.qatorlar) {
        setXato('F2 qatorlari to‘liq o‘qilmadi — F3 chala ma’lumot ustida tuzilmaydi.'); return;
      }
      const f2Oylik = f3CertifiedSources(taf.qatorlar, companyId, Number(objectId), davr.slice(0, 7));
      const sourceRows = new Map<string, Set<number>>();
      for (const line of f2Oylik) {
        const key = `${line.akt_id}:${line.oy}`;
        if (!sourceRows.has(key)) sourceRows.set(key, new Set());
        sourceRows.get(key)!.add(line.qator_id);
      }
      const lineage: PtoF3LineageInput | undefined = scope && f2Oylik.length ? {
        scope,
        sources: [...sourceRows].map(([key, ids]) => {
            const split = key.lastIndexOf(':');
            const akt = key.slice(0, split);
            const oy = key.slice(split + 1);
            return { documentId: `F2-AKT:${akt}`, scope: { ...scope, periodId: oy }, approved: true, qatorIds: [...ids] };
          }),
      } : undefined;
      let ozgarishlar: Forma3ExportOptions['ozgarishlar'] = [];
      try {
        const oz = await ozgarishRoyxatOl(Number(objectId), 500);
        ozgarishlar = ((oz?.ozgarishlar ?? []) as Array<{ holat?: string | null; tur?: string | null; qatorlar?: Array<{ qator_id?: number | null; amal?: string | null }> }>)
          .filter((o) => o.tur === 'olib_tashlash' && o.holat === 'tasdiqlangan')
          .map((o) => ({
            holat: String(o.holat), tur: String(o.tur),
            qatorlar: (o.qatorlar ?? []).filter((z) => z.qator_id != null && !!z.amal)
              .map((z) => ({ qator_id: Number(z.qator_id), amal: String(z.amal) })),
          }));
      } catch { /* ro‘yxat o‘qilmasa СМЕТНАЯ o‘zgarmaydi — davom etamiz */ }
      /* EGASI QARORI (2026-11-06, audit C M12): «за отчетный месяц» — har F2 O'Z podvali bilan (F2 hujjati ВСЕГО lari yig'indisi).
       * Yagona hisob: f2AktTayyorla → f2AktBaho (F2 tarixi / portfel bilan bir xil). O'qilmasa — F3 tuzilmaydi (jim smeta podvali yo'q). */
      /* «С начала» / «с начала года» К ОПЛАТЕ ham shu usulda: oyigacha HAMMA tasdiqlangan F2 (har biri o'z podvali bilan); davrAktlari — shulardan hisobot oyi. */
      let aktlarJami: Forma3ExportOptions['aktlarJami'];
      let davrAktlari: Forma3ExportOptions['davrAktlari'];
      try {
        aktlarJami = await aktlarBahosiOl({ kompaniyaId: companyId, obyektId: Number(objectId), obyektNom, qatorlar: taf.qatorlar, davr });
        davrAktlari = aktlarJami.filter((b) => b.oy === davr.slice(0, 7));
      } catch {
        setXato('F2 hujjatlarining o‘z podvali bo‘yicha summa hisoblanmadi — F3 tuzilmadi. Qayta urinib ko‘ring.'); return;
      }
      /* Avtomatik tayyorgarlik: hujjat raqami (kompaniya bo'yicha yil ketma-ketligi), Заказчик rekviziti kontragentdan; yetishmaganlar eksportdan OLDIN ko'rsatiladi. */
      const tay = await forma3Tayyorgarlik({ kompaniyaId: companyId, yil: Number(davr.slice(0, 4)), pudratchi: pudratchiRek, zakazchik: zakazchikRek, imzo: tomonlar });
      if (tay.yetishmaydi.length && !(await tasdiqSora({ sarlavha: 'Форма № 3: данные не заполнены', matn: 'Не заполнено: ' + tay.yetishmaydi.join('; ') + '. Эти строки останутся пустыми. Продолжить?', tasdiqMatni: 'Всё равно выгрузить' }))) return;
      const h = forma3Hujjat(
        { nakopitelniy: [{ obyekt_id: Number(objectId), obyektNom, qatorlar: rows, svodYaxlit: (nakrutkaJavob?.svod_yaxlit ?? null) as SvodYaxlit | null }], f2Oylik, f2Hajm: f3CertifiedHajm(taf.qatorlar, companyId, Number(objectId), davr.slice(0, 7)) },
        {
          shakl: f3Shakl, obyektNom, davr, asosiyObyektId: Number(objectId), imzo: tomonlar, nakrutka, podval, nkManba: nakrutkaJavob?.nk_manba ?? null, ndsFoiz: stavkaOl(),
          smetaNakrutka, ozgarishlar, lineage, lineageRequired: Boolean(lineage), davrAktlari, aktlarJami,
          pudratchi: pudratchiRek, zakazchik: tay.zakazchik, raqam: tay.raqam,
          shartnomaRaqam: shartnoma?.raqam ?? null, shartnomaSana: shartnoma?.sana ?? null, shartnomaSumma: shartnoma?.summa ?? null, obyektSumma: jami?.smeta_summa ?? null,
        },
      );
      setForma3Diqqat([...h.diqqat, ...(context.warning ? [{ nom: 'Rekvizitlar', sabab: context.warning }] : []), ...(!f2Oylik.length ? [{ nom: 'F2 manbasi', sabab: 'Bu davrgacha tasdiqlangan F2 yo‘q; bajarilgan ish qiymatlari bo‘sh hisobot sifatida beriladi.' }] : [])]);
      const t = await hujjatTokenBilan({ kompaniyaId: companyId, bytes: h.bytes, hujjat: 'F3', sabab: `Форма №3${f3Shakl === 'bir_qatorli' ? ' (одностр.)' : ''} · ${obyektNom} · ${davr.slice(0, 7)}`, obyekt: objectId,
          /* Disk (A2): F-3 shartnoma-oy bo'yicha bitta fayl; qayta yasalsa - yangi versiya (aniq nom; vaqtinchalik kalit haqiqiy forma3 kalitiga ulanadi). Faqat F2 manbasi bor hujjat. */
          ...(f2Oylik.length ? { disk: { turi: 'f3', obyektId: Number(objectId), loyihaId: loyihaId ?? null, faylNomi: h.faylNomi, davr: davr.slice(0, 7), manba: forma3QoralamaManba({ shartnomaId, raqam: tay.raqam ?? null, shartnomaRaqam: shartnoma?.raqam ?? null, davr }) } } : {}) },
        () => { if (korish) korinish.ochish(h.bytes, h.faylNomi); else downloadBlob(h.bytes, h.faylNomi); });
      if (!t.ok) { toast(t.xabar, 'danger'); return; }
      if (t.xabar) toast(t.xabar, 'ok');
    } catch (e) {
      setXato(e instanceof Error && e.message === 'MISSING_CERTIFIED_AMOUNT'
        ? 'Tasdiqlangan F2 manba summasi yetishmaydi. Manba hujjatni tekshiring; qiymat taxminan hisoblanmaydi.'
        : 'F3 fayli tuzilmadi. Hujjat manbalari va bog‘lanishlarini tekshiring.');
    } finally { setForma3Busy(false); }
  };

  /* F2 tarixidan «Форма №3» havolasi (?f3=1&davr=…): barcha manbalar (nakrutka, podval, shartnoma, rekvizit) yuklanib,
   * 1,5 s o'zgarmay turgach F3 ko'rinishi bir marta o'zi ochiladi. Davr mos kelmasa - noto'g'ri oyga hujjat yasalmaydi. */
  const f3Avto = useRef<{ davr: string } | null>((() => {
    const p = new URLSearchParams(typeof window === 'undefined' ? '' : window.location.search);
    return p.get('f3') === '1' ? { davr: (p.get('davr') ?? '').slice(0, 7) } : null;
  })());
  useEffect(() => {
    const a = f3Avto.current;
    if (!a || busy || !objectId || !davr || !qatorlar.length || (!podvalOqildi && !nakrutkaXato)) return;
    if (a.davr && davr.slice(0, 7) !== a.davr) { f3Avto.current = null; toast(t('F3 davri F2 davriga mos kelmadi — kerakli davrni tanlab «Форма № 3» ni bosing.'), 'warn'); return; }
    const timer = window.setTimeout(() => { if (f3Avto.current) { f3Avto.current = null; void forma3EksportQil(true); } }, 1500);
    return () => window.clearTimeout(timer);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [busy, objectId, davr, qatorlar.length, nakrutka, podval, podvalOqildi, nakrutkaXato, shartnoma, zakazchikRek, pudratchiRek, tomonlar]);

  const korinish = useHujjatKorinish();
  const eksportQil = async (korish = false) => {
    setXato('');
    const ux = ustamaTayyorEmas(); if (ux) { setXato(ux); return; }
    try {
      const rows = await toliqQatorlar();
      if (!rows) return;
      // Egasi 2026-09-30: har tasdiqlangan F2 oyi alohida ustun + ИТОГО (manba — F3 bilan bir xil certified F2).
      const oylar = await nakopitelniyOylarOl(Number(objectId), davr);
      // Har F-2 — o'z ustuni va o'z podvali (egasi 2026-11-14); o'qilmasa eski yo'l (oy kesimi + obyekt podvali, замечание bilan).
      const aktUstunH = await nakopitelniyAktUstunOl(companyId, Number(objectId), obyektNom, davr);
      const aktlarKOplate = aktUstunH?.oylar.length ? undefined : await nakopitelniyAktlarKOplate(companyId, Number(objectId), obyektNom, davr);
      const h = nakopitelniyHujjatQur({ qatorlar: rows, jami, obyektNom, davr, ustama, oylar, imzo: tomonlar, ndsFoiz: stavkaOl(), aktlarKOplate, aktUstun: aktUstunH });
      const t = await hujjatTokenBilan({ kompaniyaId: companyId, bytes: h.bytes, hujjat: 'NAKOPITELNIY', sabab: `Накопительная ведомость · ${obyektNom} · ${davr}`, obyekt: objectId,
          disk: { turi: 'nakopitelniy', obyektId: Number(objectId), loyihaId: loyihaId ?? null, faylNomi: h.faylNomi, davr: davr.slice(0, 7), manba: obyektHujjatManba({ tur: 'nakopitelniy', obyektId: Number(objectId), obyekt: obyektNom, oy: davr }) } },
        () => { const qr = { turi: 'nakopitelniy', obyektId: Number(objectId), manba: davrManbasi('hisobot_nakopitelniy', Number(objectId), davr) }; if (korish) korinish.ochish(h.bytes, h.faylNomi, qr); else downloadBlob(h.bytes, h.faylNomi, undefined, qr); });
      if (!t.ok) toast(t.xabar, 'danger'); else if (t.xabar) toast(t.xabar, 'ok');
    } catch (e) { setXato(e instanceof HujjatToliqEmasXato ? 'Hujjat to‘liq emas — eksport bloklandi.' : 'Excel fayli tuzilmadi.'); }
  };

  const davrQator = davrlar.find((d) => d.oy === davr);
  const sertifikat = davrQator?.certified === true;
  const tasdiqlanganSoni = davrlar.filter((d) => d.certified).length;
  /* F-2 holat nomi bitta manbadan: shaxsiy rejimda «tasdiqlangan» emas, «pudratchi yakunlagan». */
  const f2Rejim = useF2Rejim(companyId);
  const davrOzgartir = (oy: string) => { if (objectId) void yukla(Number(objectId), oy); };
  const eksportOchiq = qatorlar.length > 0;

  /* F3 dan keyingi qadam (U4/C-05): to'lov kiritish — umumiy TolovForma; shartnomalar faqat bosilganda o'qiladi. */
  const [tolovShartnomalar, setTolovShartnomalar] = useState<Shartnoma[] | null>(null);
  const [tolovYuklanmoqda, setTolovYuklanmoqda] = useState(false);
  /** To'lov va akt-sverka yozuvi — `financial.write`; ruxsati yo'q odamga ishlamaydigan tugma ko'rsatilmaydi. */
  const moliyaYozadi = useRuxsat('financial.write');
  const tolovOch = async () => {
    if (tolovYuklanmoqda) return;
    setTolovYuklanmoqda(true);
    try {
      const r = await sbT2ShartnomalarOl(companyId, false);
      if (!r.ok || !r.qatorlar) { toast(t('Shartnomalar o‘qilmadi. Qayta urinib ko‘ring.'), 'danger'); return; }
      setTolovShartnomalar(r.qatorlar.filter((x) => x.holat !== 'bekor'));
    } catch { toast(t('Shartnomalar o‘qilmadi. Qayta urinib ko‘ring.'), 'danger'); }
    finally { setTolovYuklanmoqda(false); }
  };

  const amallar = (
    <>
      <button type="button" className="fz-btn fz-btn--ghost" disabled={!objectId || busy} onClick={() => void yukla(Number(objectId), davr)}>
        <RefreshCw className={busy ? 'animate-spin' : ''} /> {t('Yangilash')}
      </button>
      {eksportOchiq && (
        <button type="button" className="fz-btn fz-btn--icon" onClick={() => void eksportQil(true)} disabled={eksportBusy}
          title={t('Накопительная ведомость — saytda hujjatdagiday ko‘rish')} aria-label={t('Nakopitelniy ko‘rish')}><Eye /></button>
      )}
      <Forma3RejimTanlagich qiymat={f3Rejim} onChange={setF3Rejim} disabled={forma3Busy} />
      {f3Rejim === 'obyekt' && eksportOchiq && !!davr && <Forma3ShaklTanlagich qiymat={f3Shakl} onChange={f3ShaklOzgar} disabled={forma3Busy} />}
      {f3Rejim === 'obyekt' && eksportOchiq && !!davr && (
        <AmalMenyu matn={t('Форма № 3')} ikonka={<FileText size={16} />} ochirilgan={eksportBusy || forma3Busy} bandlar={[
          { kalit: 'f3-yuklash', belgi: <Download size={16} />, matn: t('Форма № 3 — Excel yuklab olish'), sarlavha: t('СПРАВКА О СТОИМОСТИ ВЫПОЛНЕННЫХ РАБОТ И ЗАТРАТ (счет-фактура к актам Ф-2)'), onBos: () => void forma3EksportQil(false) },
          { kalit: 'f3-korish', belgi: <Eye size={16} />, matn: t('Форма № 3 — saytda ko‘rish'), aria: t('F3 ko‘rish'), sarlavha: t('Форма № 3 — saytda hujjatdagiday ko‘rish'), onBos: () => void forma3EksportQil(true) },
          ...(objectId ? [{ kalit: 'f2-tarix', belgi: <History size={16} />, matn: t('Ф-2 — F2 tarixida'), sarlavha: t('Ф-2 hujjati yagona shaklda — F2 tarixida (har tasdiqlangan akt uchun)'), href: `/admin/f2-tarix?obyekt=${objectId}`, ajrat: true }] : []),
        ]} />
      )}
      {!!objectId && moliyaYozadi && (
        <button type="button" className="fz-btn" data-testid="f3-tolov-tugma" onClick={() => void tolovOch()} disabled={tolovYuklanmoqda}>
          <CreditCard aria-hidden="true" /> {t('To‘lov kiritish')}
        </button>
      )}
      {!!objectId && f3Rejim !== 'shartnoma' && (
        <button type="button" className="fz-btn fz-btn--ghost" data-testid="f3-sverka-tugma" onClick={() => setF3Rejim('shartnoma')} title={t('Shartnoma bo‘yicha F3, to‘lov va akt-sverka')}>
          {t('Akt-sverka')}
        </button>
      )}
      {eksportOchiq && (
        <button type="button" className="fz-btn fz-btn--primary" onClick={() => void eksportQil(false)} disabled={eksportBusy}>
          <Download /> {t('XLSX eksport')}
        </button>
      )}
    </>
  );

  /* AI sahifa konteksti: tanlangan oy, rejim (obyekt/shartnoma), qidiruv; «tanlangan oy F2 qoralama» belgisi — sahifa ko'rsatgan shtampdan. */
  useSahifaKontekst(sahifaHolati({ kalit: 'nakopitelniy', kompaniyaId: companyId, davr: davr || null,
    filtr: { f3_rejim: f3Rejim, qidiruv }, belgilar: { qoralama_bor: !!davr && !!davrQator && !sertifikat } }));

  return (
    <Sahifa sarlavha={t('Nakopitelniy vedomost')} tavsif={t('Tasdiqlangan F2 aktlarining oyma-oy kumulyativ reestri: smeta, fakt va topshirilgan ish bir joyda.')} amallar={amallar}>
      <div style={{ display: 'flex', flexDirection: 'column', gap: 'var(--space-4)' }}>
        {korinish.oyna}
        <ZanjirChizigi joriy="f3" />
        {tolovShartnomalar && <TolovForma kompaniyaId={companyId} shartnomalar={tolovShartnomalar} yop={() => setTolovShartnomalar(null)} />}
        <div style={{ display: 'flex', flexWrap: 'wrap', alignItems: 'flex-end', gap: 'var(--space-4)' }}>
          <label style={{ display: 'flex', flexDirection: 'column', gap: 4, minWidth: 220 }}>
            <span className="fz-kpi__label">{t('Obyekt')}</span>
            <select aria-label={t('Obyekt')} className="input" style={{ height: 'var(--control-md)', padding: '0 8px' }}
              value={objectId} onChange={e => setObjectId(e.target.value)}>
              <option value="">{t('Tanlang')}</option>
              <ObyektOptionlari obyektlar={objects} />
            </select>
          </label>
          {!!davrlar.length && (
            <label style={{ display: 'flex', flexDirection: 'column', gap: 4 }}>
              <span className="fz-kpi__label">{t('Oy')}</span>
              <select aria-label={t('Oy')} className="input" style={{ height: 'var(--control-md)', padding: '0 8px' }}
                value={davr} onChange={e => void yukla(Number(objectId), e.target.value)}>
                {davrlar.map(d => <option key={d.oy} value={d.oy}>{d.certified ? d.oy : `${d.oy} (${t('qoralama')})`}</option>)}
              </select>
            </label>
          )}
          {!!davr && !!davrQator && (
            <span className={'fz-stamp ' + (sertifikat ? 'fz-stamp--ok' : 'fz-stamp--warn fz-stamp--draft')} style={{ alignSelf: 'flex-end', marginBottom: 6 }}
              title={sertifikat ? f2Yorliq('nom', f2Rejim) + ' — ' + t('jami hisobiga kiradi') : t('Qoralama F2 — jami hisobiga kirmaydi')}>
              {sertifikat ? f2Yorliq('holat', f2Rejim) : t('Qoralama')}
            </span>
          )}
          {!!davrlar.length && <span style={{ alignSelf: 'flex-end', marginBottom: 6, fontSize: 12, color: 'var(--text-mute)' }}><AiSon kalit="nakopitelniy" nom="Nakopitelniy">{f2Rejim === 'shaxsiy' ? t('Pudratchi yakunlagan oylar: {a} / {b}', { a: tasdiqlanganSoni, b: davrlar.length }) : t('Tasdiqlangan oylar: {a} / {b}', { a: tasdiqlanganSoni, b: davrlar.length })}</AiSon></span>}
          {qatorlar.length > 0 && (
            <label style={{ flex: 1, minWidth: 220, display: 'flex', flexDirection: 'column', gap: 4 }}>
              <span className="fz-kpi__label">{t('Qidirish')}</span>
              <div style={{ position: 'relative' }}>
                <Search size={14} style={{ position: 'absolute', left: 9, top: '50%', transform: 'translateY(-50%)', color: 'var(--text-mute)' }} />
                <input aria-label={t("Kod yoki nom bo'yicha qidirish")} className="input" style={{ width: '100%', height: 'var(--control-md)', padding: '0 8px 0 28px' }}
                  placeholder={t("Kod yoki nom bo'yicha qidirish…")} value={qidiruv}
                  onChange={e => setQidiruv(e.target.value)} />
              </div>
            </label>
          )}
        </div>
        {f3Rejim !== 'shartnoma' && <DavrChiziq davrlar={davrlar} davr={davr} onTanla={davrOzgartir} band={busy} />}

        {!!davrQator && !sertifikat && (
          <div className="fz-note fz-note--warn"><AlertTriangle />
            <span>{f2Rejim === 'shaxsiy' ? t('Tanlangan oy — F2 qoralama. U oldingi / joriy / jami summalarga KIRMAGAN: reestrda faqat pudratchi yakunlagan oylar hisoblanadi.') : t('Tanlangan oy — F2 qoralama. U oldingi / joriy / jami summalarga KIRMAGAN: reestrda faqat tasdiqlangan oylar hisoblanadi.')}</span>
          </div>
        )}
        {!objectId && f3Rejim !== 'shartnoma' && <BoshHolatYol testId="nakop-bosh-obyekt" matn="Reestrni ko‘rish uchun yuqoridan obyektni tanlang. Obyekt hali yo‘q bo‘lsa, avval oching va smetasini yuklang." tugma="Obyektlarga o‘tish" yol="/admin/obyektlar" />}

        {!busy && hisoblanmoqda > 0 && <p role="status" data-testid="nak-hisoblanmoqda" style={{ margin: 0 }}>{hisoblanmoqda > 10 ? t('hisoblanmoqda… Sahifani birozdan so\'ng yangilang.') : t('hisoblanmoqda…')}</p>}
      {eskirganVaqt !== null && <p role="status" data-testid="nak-eskirgan" style={{ margin: 0 }}>{eskirganYorliq(eskirganVaqt)}</p>}
      {busy && <p role="status" style={{ margin: 0 }}>{progress?.jami ? t('Yuklanmoqda… {n} / {jami} qator', { n: progress.yuklandi.toLocaleString('ru-RU'), jami: progress.jami.toLocaleString('ru-RU') }) : t('Yuklanmoqda…')}</p>}
        {eksportBusy && <p role="status" style={{ margin: 0 }}>{t('To‘liq ro‘yxat serverdan sahifalab o‘qilmoqda…')}</p>}
        {f3Rejim === 'shartnoma' && (
          <Forma3ShartnomaPanel companyId={companyId} pudratchi={pudratchiRek} kompaniyalar={kompaniyalar} imzo={tomonlar} boshShartnomaId={shartnomaId} />
        )}
        {forma3Busy && <p role="status" style={{ margin: 0 }}>{t('Форма № 3 manbalari yig‘ilmoqda (nakopitelniy + tasdiqlangan F2)…')}</p>}
        {xato && <div role="alert" className="fz-note fz-note--danger"><AlertTriangle /><span>{xato}</span></div>}
        {forma3Diqqat.length > 0 && (
          <details className="fz-note fz-note--warn" style={{ display: 'block' }}>
            <summary style={{ cursor: 'pointer' }}>{t('Форма № 3 diqqatlar: {n} ta (hujjatda ham yozilgan)', { n: forma3Diqqat.length })}</summary>
            <ul style={{ margin: '6px 0 0', paddingLeft: 20, listStyle: 'disc' }}>
              {forma3Diqqat.slice(0, 12).map((d, i) => <li key={i}><b>{d.nom}</b> — {d.sabab}</li>)}
            </ul>
          </details>
        )}

        {f3Rejim !== 'shartnoma' && jami && <NakopitelniyKpi jami={jami} qatorlar={qatorlar} truncated={truncated} obyektId={Number(objectId)} kompaniyaId={companyId}
          smetaNakrutka={smetaNakrutka} smetaNakrutkaSabab={smetaNakrutkaHisob.sabab} kaskadBor={!!nakrutkaKaskadi} davr={davrQator} />}

        {/* Firuza (egasi 2026-10-25): oyma-oy F2 va jamlanma grafigi. */}
        {/* Fakt — sahifadagi yagona jami (KPI/jadval bilan bir xil, F2 narxida). */}
        {f3Rejim !== 'shartnoma' && jami && <NakopitelniyGrafik kesim={oyKesim} smeta={jami.smeta_summa} fakt={nakFaktJami(qatorlar, jami.fakt_summa, truncated).summa} />}

        {f3Rejim !== 'shartnoma' && qatorlar.length > 0 && (
          <NakopitelniyJadval qatorlar={qatorlar} korinadigan={gorunumRows} oyKesim={aktUstun ?? oyKesim} aktlar={aktUstun?.aktlar} davr={davr} jami={jami} truncated={truncated} filtrBor={!!filtr} />
        )}

        {qatorlar.length > 0 && (
          <details className="fz-panel" style={{ padding: 'var(--space-3) var(--space-4)' }}>
            <summary style={{ cursor: 'pointer', display: 'flex', alignItems: 'center', gap: 8, fontWeight: 600 }}>
              <Settings2 size={15} />{t('Hujjat sozlamalari: imzolovchilar va QQS')}
              <span style={{ marginLeft: 'auto', fontWeight: 400, color: 'var(--text-mute)', fontSize: 12 }}>{ndsFoiz.trim() === '' ? t('QQS qo‘shilmaydi') : t('QQS {p}%', { p: ndsFoiz })}</span>
            </summary>
            <div style={{ display: 'flex', flexWrap: 'wrap', alignItems: 'flex-start', gap: 'var(--space-4)', marginTop: 'var(--space-3)' }}>
              <div style={{ minWidth: 280, flex: 1 }}><HujjatTomonlariPanel qiymat={tomonlar} onChange={setTomonlar} tafsilot={imzoTafsilot} /></div>
              <label style={{ display: 'flex', flexDirection: 'column', gap: 4, fontSize: 12, color: 'var(--text-dim)', maxWidth: 260 }} title={t('F2 resurs qatorlari QQS siz; QQS hujjat oxirida bir marta qo‘shiladi')}>
                <span className="fz-kpi__label">{t('QQS (НДС) stavkasi, % — hujjat oxirida bir marta')}</span>
                <input aria-label={t('QQS stavkasi')} value={ndsFoiz} onChange={e => setNdsFoiz(e.target.value)} placeholder={t('bo‘sh — QQS qo‘shilmaydi')}
                  className="input" style={{ width: 120, height: 'var(--control-md)', padding: '0 8px' }} inputMode="decimal" />
              </label>
            </div>
          </details>
        )}

        {objectId && obyektKompaniyaId === companyId && (
          <PereraschetBolimi key={objectId} companyId={companyId} obyektId={Number(objectId)} obyektNom={obyektNom} tomonlar={tomonlar} ndsFoiz={stavkaOl()} />
        )}
        {shartnomaId != null && (
          <ShartnomaSvodBolimi companyId={companyId} shartnomaId={shartnomaId} tashkilot={kompaniyalar.find((x) => x.id === companyId)?.nom ?? null} />
        )}
        {/* Egasi 2026-10-26: 1C akt-sverka importi — kompaniya darajasida (bir faylda bir nechta shartnoma). */}
        {moliyaYozadi && <SverkaImportPanel companyId={companyId} />}
        {objectId && !busy && !xato && !qatorlar.length && (
          <BoshHolatYol testId="nakop-bosh-smeta" matn="Bu obyektda smeta qatori topilmadi. Avval smetani yuklang." tugma="Smetani yuklash" yol={`/admin/holat/${objectId}?panel=smeta`} />
        )}
      </div>
    </Sahifa>
  );
}

/* ═══════════ Shartnoma darajasi (egasi 2026-10-23): DS → F2 → F3 (sotuv summasidan) → to'lov → akt-sverka ═══════════
 * Shu sahifaning bo'limi (alohida sahifa emas). Hisob — lib/nakopitelniy-svod.ts; Excel — nakopitelniy-vedomost-export.ts
 * (svod, akt-sverka) va forma3-export.ts (F3 sotuvdan). Hujjatlar token orqali beriladi. */
type SvodKiritishTur = 'f3' | 'tolov' | 'ds';
type SvodShakl = { tur: SvodKiritishTur; sana: string; raqam: string; summa: string; tolovTur: TolovTur; izoh: string };
const SVOD_BOSH: SvodShakl = { tur: 'f3', sana: '', raqam: '', summa: '', tolovTur: 'tolov', izoh: '' };
const svodPul = (x: number | null | undefined) => (x == null ? '—' : somga(x).toLocaleString('ru-RU', { minimumFractionDigits: 2, maximumFractionDigits: 2 }));
const svodSana = (s: string | null | undefined) => (s ? s.slice(0, 10).split('-').reverse().join('.') : '—');
const svodKirit = 'input w-full h-8 px-2 text-[13px]';

function ShartnomaSvodBolimi({ companyId, shartnomaId, tashkilot }: { companyId: number; shartnomaId: number; tashkilot: string | null }) {
  const moliyaYozadi = useRuxsat('financial.write');
  const [hammasi, setHammasi] = useState<SvodShartnoma[] | null>(null);
  const [xato, setXato] = useState<string | null>(null);
  const [band, setBand] = useState(false);
  const [dan, setDan] = useState('');
  const [gacha, setGacha] = useState('');
  // Oylik paketdan «Forma-3 ni saqlash» (egasi 2026-11-05): ?f3_sana=…&f3_summa=… — F3 kiritish shakli oldindan to'ldiriladi (saqlash — foydalanuvchi).
  const [shakl, setShakl] = useState<SvodShakl>(() => {
    try {
      const p = new URLSearchParams(window.location.search);
      const sana = /^\d{4}-\d{2}-\d{2}$/.test(p.get('f3_sana') ?? '') ? p.get('f3_sana')! : '';
      const summa = /^-?\d+(\.\d+)?$/.test(p.get('f3_summa') ?? '') ? p.get('f3_summa')! : '';
      // Korrektirovkadan «Yangi kelishuvni kiritish»: ?ds=1&ds_summa=…&ds_izoh=… (raqam va sana imzolangan qog'ozdan, foydalanuvchi yozadi).
      if (p.get('ds') === '1') return { ...SVOD_BOSH, tur: 'ds', summa: /^\d+(\.\d+)?$/.test(p.get('ds_summa') ?? '') ? p.get('ds_summa')! : '', izoh: (p.get('ds_izoh') ?? '').slice(0, 200) };
      return sana ? { ...SVOD_BOSH, tur: 'f3', sana, summa } : SVOD_BOSH;
    } catch { return SVOD_BOSH; }
  });
  const [joylash, setJoylash] = useState('');
  const [f3Shakl, setF3Shakl] = useState<Forma3Shakl>(() => f3ShaklOl(companyId));
  useEffect(() => { setF3Shakl(f3ShaklOl(companyId)); }, [companyId]);
  const f3ShaklOzgar = (x: Forma3Shakl) => { setF3Shakl(x); f3ShaklSaqla(companyId, x); };
  const [tahlil, setTahlil] = useState<SverkaImportNatija | null>(null);

  const yukla = async () => {
    const r = await shartnomaSvodOl(companyId);
    if (r.ok) { setHammasi(r.natija.shartnomalar); setXato(null); } else setXato(r.error);
  };
  useEffect(() => { void yukla(); // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [companyId, shartnomaId]);

  const sh = hammasi?.find((x) => x.id === shartnomaId) ?? null;
  const suril = useRef(typeof window !== 'undefined' && window.location.hash === '#shartnoma-svod');
  useEffect(() => { if (sh && suril.current) { suril.current = false; document.getElementById('shartnoma-svod')?.scrollIntoView?.({ block: 'start' }); } }, [sh]);
  const sv = useMemo(() => (sh ? shartnomaSvodi(sh) : null), [sh]);
  const sverka = useMemo(() => (sh ? sverkaHisobla(sh, { dan: dan || null, gacha: gacha || null }) : null), [sh, dan, gacha]);

  async function ber(h: { bytes: Uint8Array; faylNomi: string } | null, hujjat: string, sabab: string, disk?: (x: { bytes: Uint8Array; faylNomi: string }) => BerDisk) {
    if (!h) return;
    const r = await hujjatTokenBilan({ kompaniyaId: companyId, bytes: h.bytes, hujjat, sabab, ...(disk ? { disk: disk(h) } : {}) }, () => downloadBlob(h.bytes, h.faylNomi));
    if (!r.ok) { toast(r.xabar, 'danger'); return; }
    if (r.xabar) toast(r.xabar, 'ok');
  }
  /* Saqlangan Форма № 3: yagona hujjat dvigateli (server `forma3SotuvdanXlsx` bilan yasaydi va tokenni o'zi yechadi). */
  async function f3ServerdanYukla(sh: SvodShartnoma, f3Id: number) {
    const obyektId = sh.obyektlar[0]?.id;
    if (!obyektId) { toast(t('Shartnomaga obyekt bog‘lanmagan — Форма № 3 yasalmadi'), 'danger'); return; }
    const r = await hujjatYaratYuklab({ kompaniyaId: companyId, obyektId, tur: 'forma3', parametrlar: { shartnoma_id: sh.id, f3_id: f3Id, shakl: f3Shakl } });
    if (!r.ok) { toast(r.xabar, 'danger'); return; }
    downloadBlob(r.bytes, r.faylNomi);
    toast(r.bepulTakror ? t('Bu hujjat avval to‘langan — qayta yuklash bepul') : `${r.sarflandi} token`, 'ok');
  }
  async function yoz(tur: SverkaYozuvTur, malumot: Record<string, string | number | null>, yozuvId?: number, versiya?: number) {
    const r = await sverkaYozuvYoz({ kompaniyaId: companyId, shartnomaId, tur, yozuvId, kutilganVersiya: versiya, malumot, operationId: yangiOperationId() });
    if (!r.ok) toast(t(sverkaXato(r)), 'danger');
    return r.ok;
  }
  async function qosh() {
    if (band) return;
    const summa = Number(shakl.summa);
    if (!shakl.sana || !Number.isFinite(summa) || summa === 0) { toast(t('Sana va summani kiriting'), 'danger'); return; }
    setBand(true);
    let ok: boolean;
    if (shakl.tur === 'tolov') {
      const r = await tolovYoz({ kompaniyaId: companyId, shartnomaId, summa: Math.abs(summa), tur: shakl.tolovTur, sana: shakl.sana, izoh: shakl.izoh || null, operationId: yangiOperationId() });
      ok = r.ok; if (!r.ok) toast(t(sverkaXato(r)), 'danger');
      else { const og = ogohQatori((r as { ogohlantirish?: TolovOgohlantirish }).ogohlantirish); if (og) toast(t('Diqqat: {x}', { x: og }), 'warn'); }
    } else if (shakl.tur === 'f3') {
      ok = await yoz('f3_sotuv', { sotuv_sana: shakl.sana, raqam: shakl.raqam || null, sotuv_summa: summa, izoh: shakl.izoh || null });
    } else {
      ok = await yoz('ds', { sana: shakl.sana, raqam: shakl.raqam, jami_nds_bilan: summa, izoh: shakl.izoh || null });
    }
    setBand(false);
    if (ok) { toast(t('Saqlandi'), 'ok'); setShakl({ ...SVOD_BOSH, tur: shakl.tur }); void yukla(); }
  }
  async function joylashniKirit() {
    if (!tahlil || band) return;
    setBand(true);
    let soni = 0, xatoSoni = 0;
    for (const q of tahlil.qatorlar) {
      const r = q.tur === 'sotuv'
        ? await sverkaYozuvYoz({ kompaniyaId: companyId, shartnomaId, tur: 'f3_sotuv', malumot: { sotuv_sana: q.sana, raqam: q.raqam, sotuv_summa: q.summa }, operationId: yangiOperationId() })
        : await tolovYoz({ kompaniyaId: companyId, shartnomaId, summa: q.summa, tur: q.tur, sana: q.sana, izoh: t('Akt-sverkadan'), operationId: yangiOperationId() });
      if (r.ok) soni++; else xatoSoni++;
    }
    setBand(false);
    toast(t('Kiritildi: {soni}; xato yoki takror: {xato}', { soni: String(soni), xato: String(xatoSoni) }), xatoSoni ? 'warn' : 'ok');
    setJoylash(''); setTahlil(null); void yukla();
  }
  async function bekor(tur: SverkaYozuvTur, id: number, versiya: number) {
    if (!(await tasdiqSora({ matn: t('Yozuvni bekor qilasizmi?'), xavfli: true }))) return;
    if (await yoz(tur, { holat: 'bekor' }, id, versiya)) void yukla();
  }

  if (xato) return <div role="alert" className="fz-note fz-note--danger"><AlertTriangle /><span>{t(xato)}</span></div>;
  if (!sh || !sv || !sverka) return null;
  const qoldiqRang = (x: number): CSSProperties | undefined => (x > 0 ? { color: 'var(--ok)' } : x < 0 ? { color: 'var(--danger)' } : undefined);
  const nom0 = t('Boshlang‘ich qoldiq');
  return (
    <section id="shartnoma-svod" className="fz-card" aria-label={t('Shartnoma bo‘yicha: F3, to‘lov va akt-sverka')}>
      <div className="fz-card__head">
        <div>
          <h2 className="fz-card__title">{t('Shartnoma bo‘yicha: F3, to‘lov va akt-sverka')} — № {raqamTozala(sh.raqam)}</h2>
          <p className="fz-card__sub">{t('Shartnoma → F2 → F3 → to‘lov → qoldiq: pul oqimi bir qarashda')}</p>
        </div>
        <div style={{ display: 'flex', flexWrap: 'wrap', gap: 'var(--space-2)' }}>
          {!sh.tolov_yopiq && <button type="button" className="fz-btn" onClick={() => void ber(sverkaXlsx(sh, { tashkilot, dan: dan || null, gacha: gacha || null }), 'AKT_SVERKA', `Акт сверки № ${raqamTozala(sh.raqam)}`, hSv => ({ turi: 'sverka', loyihaId: sh.loyiha_id ?? null, faylNomi: hSv.faylNomi, davr: gacha || null, manba: shartnomaHujjatManba({ tur: 'sverka_shartnoma', shartnomaId: sh.id, shartnomaRaqam: sh.raqam, oy: gacha || null }) }))}>
            <Download />{t('Akt-sverka (Excel)')}
          </button>}
          <button type="button" className="fz-btn" onClick={() => void ber(hammasi ? shartnomaSvodXlsx(hammasi, { tashkilot }) : null, 'NAKOPITELNIY', 'Накопительная по договорам', hS => diskJoy({ tur: 'shartnoma_svod', kompaniyaId: companyId, faylNomi: hS.faylNomi }))}>
            <FileSpreadsheet />{t('Barcha shartnomalar svodi (Excel)')}
          </button>
        </div>
      </div>
      <div className="fz-card__body" style={{ display: 'flex', flexDirection: 'column', gap: 'var(--space-4)' }}>
        <ShartnomaQuvur shartnoma={sv.joriy.summa == null ? null : tiyin(sv.joriy.summa)} f2={sv.f2} f3={sv.f3} tolov={sv.tolov} qoldiq={sv.qoldiq} pul={svodPul} />
        {sh.tolov_yopiq && <p className="fz-note" data-testid="svod-tolov-yopiq">{t('To‘lov va qarz sizga yopiq: ularni rahbar va buxgalter ko‘radi. Shartnoma, F2 va F3 ochiq.')}</p>}
        {sv.ogohlantirishlar.map((g) => <div key={g.kod} className="fz-note fz-note--warn"><AlertTriangle />{t(g.matn)}</div>)}

        <div style={{ display: 'flex', flexWrap: 'wrap', alignItems: 'flex-end', gap: 'var(--space-3)' }}>
          <Maydon nom={t('Dan')}><input type="date" className={svodKirit} value={dan} onChange={(e) => setDan(e.target.value)} /></Maydon>
          <Maydon nom={t('Gacha')}><input type="date" className={svodKirit} value={gacha} onChange={(e) => setGacha(e.target.value)} /></Maydon>
          <Forma3ShaklTanlagich qiymat={f3Shakl} onChange={f3ShaklOzgar} />
        </div>
        <div className="fz-table-wrap" style={{ maxHeight: 420 }}>
          <table className="fz-table">
            <thead><tr>
              <th>{t('Sana')}</th><th>{t('Hujjat')}</th>
              <th className="fz-c-num" style={{ textAlign: 'right' }}>{t('Debet (sotuv)')}</th>{!sh.tolov_yopiq && <><th className="fz-c-num" style={{ textAlign: 'right' }}>{t('Kredit (to‘lov)')}</th><th className="fz-c-num" style={{ textAlign: 'right' }}>{t('Qoldiq')}</th></>}<th />
            </tr></thead>
            <tbody>
              {!sh.tolov_yopiq && <tr className="fz-row-rz"><td /><td>{nom0}</td><td /><td /><td className="fz-c-num" style={qoldiqRang(sverka.boshlangich)}>{svodPul(sverka.boshlangich)}</td><td /></tr>}
              {sverka.qatorlar.map((q) => {
                const f3 = q.tur === 'sotuv' ? sh.f3.find((x) => x.id === q.manbaId) : undefined;
                return (
                  <tr key={`${q.tur}-${q.manbaId}`}>
                    <td className="fz-c-unit">{svodSana(q.sana)}</td><td>{q.hujjat}</td>
                    <td className="fz-c-num">{q.debet ? svodPul(q.debet) : ''}</td>
                    {!sh.tolov_yopiq && <><td className="fz-c-num" style={q.kredit ? { color: 'var(--ok)' } : undefined}>{q.kredit ? svodPul(q.kredit) : ''}</td>
                    <td className="fz-c-num" style={{ fontWeight: 600, ...qoldiqRang(q.qoldiq) }}>{svodPul(q.qoldiq)}</td></>}
                    <td style={{ textAlign: 'right' }}>
                      {f3 && (
                        <span style={{ display: 'inline-flex', alignItems: 'center', gap: 4 }}>
                          <select aria-label={t('F3 holati')} className="input" style={{ height: 28, padding: '0 6px', fontSize: 12 }} value={f3.holat} disabled={!moliyaYozadi}
                            onChange={(e) => void yoz('f3_sotuv', { holat: e.target.value as F3Holat }, f3.id, f3.versiya).then((ok) => { if (ok) void yukla(); })}>
                            <option value="qoralama">{t('tayyorlanmagan')}</option>
                            <option value="tayyor">{t('tayyor (yuborildi)')}</option>
                            <option value="imzolangan">{t('imzolandi')}</option>
                          </select>
                          <button type="button" title={t('F3 (Excel)')} aria-label={t('F3 (Excel)')} className="fz-btn fz-btn--ghost fz-btn--icon fz-btn--sm"
                            onClick={() => void f3ServerdanYukla(sh, f3.id)}><Download /></button>
                          <button data-sorovli="" type="button" hidden={!moliyaYozadi} title={t('Bekor qilish')} aria-label={t('Bekor qilish')} className="fz-btn fz-btn--ghost fz-btn--icon fz-btn--sm" style={{ color: 'var(--danger)', ...(moliyaYozadi ? {} : { display: 'none' }) }} onClick={() => void bekor('f3_sotuv', f3.id, f3.versiya)}><Trash2 /></button>
                        </span>
                      )}
                    </td>
                  </tr>
                );
              })}
              <tr className="fz-row-total"><td /><td>{sh.tolov_yopiq ? t('Jami sotuv (F3)') : t('Aylanma va yakuniy qoldiq')}</td>
                <td className="fz-c-num">{svodPul(sverka.debetJami)}</td>{!sh.tolov_yopiq && <><td className="fz-c-num">{svodPul(sverka.kreditJami)}</td>
                <td className="fz-c-num" style={qoldiqRang(sverka.yakuniy)}>{svodPul(sverka.yakuniy)}</td></>}<td /></tr>
            </tbody>
          </table>
        </div>
        {sh.ds.length !== 0 && (
          <div className="fz-panel">
            <div className="fz-panel__h"><span>{t('Qo‘shimcha kelishuvlar')}</span></div>
            {sh.ds.map((d) => (
              <div key={d.id} style={{ display: 'flex', alignItems: 'center', gap: 8 }}>
                <span>{t('Qo‘shimcha kelishuv')} № {raqamTozala(d.raqam)} · {svodSana(d.sana)}</span><span className="tabular-nums" style={{ marginLeft: 'auto', fontWeight: 600 }}>{svodPul(tiyin(d.jami_nds_bilan))}</span>
                <button data-sorovli="" type="button" hidden={!moliyaYozadi} title={t('Bekor qilish')} aria-label={t('Bekor qilish')} className="fz-btn fz-btn--ghost fz-btn--icon fz-btn--sm" style={{ color: 'var(--danger)', ...(moliyaYozadi ? {} : { display: 'none' }) }} onClick={() => void bekor('ds', d.id, d.versiya)}><Trash2 /></button>
              </div>
            ))}
          </div>
        )}

        {moliyaYozadi && <><div className="fz-panel">
          <div className="fz-panel__h"><span>{t('Yangi yozuv kiritish')}</span></div>
          <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(150px, 1fr))', gap: 'var(--space-3)', alignItems: 'end' }}>
            <Maydon nom={t('Yozuv turi')}>
              <select className={svodKirit} value={shakl.tur} onChange={(e) => setShakl({ ...shakl, tur: e.target.value as SvodKiritishTur })}>
                <option value="f3">{t('Sotuv (F3)')}</option><option value="tolov">{t('To‘lov')}</option><option value="ds">{t('Qo‘shimcha kelishuv')}</option>
              </select></Maydon>
            <Maydon nom={t('Sana')}><input type="date" className={svodKirit} value={shakl.sana} onChange={(e) => setShakl({ ...shakl, sana: e.target.value })} /></Maydon>
            {shakl.tur === 'tolov'
              ? <Maydon nom={t('To‘lov turi')}>
                  <select className={svodKirit} value={shakl.tolovTur} onChange={(e) => setShakl({ ...shakl, tolovTur: e.target.value as TolovTur })}>
                    <option value="tolov">{t('To‘lov')}</option><option value="avans">{t('Avans')}</option><option value="qaytarim">{t('Qaytarim')}</option>
                  </select></Maydon>
              : <Maydon nom={t('Raqam')}><input className={svodKirit} value={shakl.raqam} onChange={(e) => setShakl({ ...shakl, raqam: e.target.value })} /></Maydon>}
            <Maydon nom={shakl.tur === 'ds' ? t('Yangi shartnoma summasi (QQS bilan)') : t('Summa (QQS bilan)')}>
              <MoneyInput aria-label={t('Summa (QQS bilan)')} inputMode="decimal" className={`${svodKirit} tabular-nums`} value={shakl.summa} onValueChange={(v) => setShakl({ ...shakl, summa: v })} /></Maydon>
            <Maydon nom={t('Izoh')}><input className={svodKirit} value={shakl.izoh} onChange={(e) => setShakl({ ...shakl, izoh: e.target.value })} /></Maydon>
            <button type="button" disabled={band} className="fz-btn fz-btn--primary" onClick={() => void qosh()}>
              <Plus />{t('Qo‘shish')}
            </button>
          </div>
          {shakl.tur === 'tolov' && <TolovDublikatEslatma kid={companyId} shartnomaId={shartnomaId || null} summa={Math.abs(Number(shakl.summa))} sana={shakl.sana} tur={shakl.tolovTur} />}
        </div>

        <div className="fz-panel">
          <div className="fz-panel__h"><span>{t('Akt-sverkadan joylash')}</span></div>
          <textarea aria-label={t('Akt-sverkadan joylash (Sana · Hujjat · Debet · Kredit)')} placeholder={t('Akt-sverkadan joylash (Sana · Hujjat · Debet · Kredit)')}
            className={`${svodKirit} font-mono`} style={{ height: 72, padding: 8 }} value={joylash} onChange={(e) => { setJoylash(e.target.value); setTahlil(null); }} />
          <div style={{ display: 'flex', flexWrap: 'wrap', alignItems: 'center', gap: 'var(--space-2)', fontSize: 12 }}>
            <button type="button" className="fz-btn fz-btn--sm" onClick={() => setTahlil(sverkaMatniniOqi(joylash))}><ClipboardPaste />{t('Tekshirish')}</button>
            {tahlil && (
              <>
                <span>{t('Sotuv: {s}, to‘lov: {t}, tushunilmagan: {x}', { s: String(tahlil.qatorlar.filter((q) => q.tur === 'sotuv').length), t: String(tahlil.qatorlar.filter((q) => q.tur !== 'sotuv').length), x: String(tahlil.xatolar.length) })}</span>
                <button type="button" disabled={band || !tahlil.qatorlar.length} className="fz-btn fz-btn--sm fz-btn--primary" onClick={() => void joylashniKirit()}>{t('Kiritish')}</button>
              </>
            )}
          </div>
        </div></>}
        {!sh.tolov_yopiq && <PulTahlil companyId={companyId} shartnomaId={shartnomaId} obyektlar={sh.obyektlar.map((o) => ({ id: o.id, nom: o.nom }))} />}
      </div>
    </section>
  );
}

export default function NakopitelniyVedomost() {
  const { joriy, yuklanmoqda } = useKompaniya();
  if (yuklanmoqda) return <p>Kompaniya yuklanmoqda…</p>;
  if (!joriy?.id) return <p>Kompaniyani tanlang.</p>;
  return <Sessiya key={joriy.id} companyId={joriy.id} />;
}
