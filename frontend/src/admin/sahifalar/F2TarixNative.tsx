import { ObyektOptionlari } from '../../umumiy/ui/ObyektOptionlari';
import { useSahifaKontekst } from '../../lib/jarvis/useSahifaKontekst';
import { sahifaHolati } from '../../lib/jarvis/sahifa-kontekst';
import { AiSon } from '../../umumiy/ui/AiKorsatkich';
import { topshirilganPaketOgohi } from '../../lib/f2-oylik-paket/ogoh';
import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { Ban, CheckCircle2, Download, Eye, FileText, Pencil, Calculator, RefreshCw, RotateCcw, ShieldAlert, Upload, PackageCheck, Link2 } from 'lucide-react';
import { TaminotZanjirTortma } from '../../components/zanjir/TaminotZanjirTortma';
import { Link, useNavigate, useSearchParams } from 'react-router-dom';
import { ArxivTugma } from '../../components/arxiv/ArxivTugma';
import { F2HujjatKorinish } from '../../components/f2-hujjat/F2HujjatKorinish';
import { davrNomi, katGuruh } from '../../lib/f2-hujjat-korinish';
import { Sahifa } from '../../umumiy/ui/Sahifa';
import { ZanjirChizigi } from '../components/ZanjirChizigi';
import { toast } from '../../umumiy/ui/Toast';
import { havolaBandlari, nusxaBandi, useKontekstMenyu, type Band } from '../../umumiy/ui/KontekstMenyu';
import { FmtN } from '../../lib/format';
import { useKompaniya } from '../../test02/KompaniyaTanlov';
import { FaqatKorish } from '../../umumiy/ui/FaqatKorish';
import { rolF2YozishYopiq } from '../../lib/nav/menyuRolYopiq';
import { usePTOWorkspace } from '../../umumiy/kontekst/PTOWorkspaceContext';
import {
  sbT2AktReestrOl, sbT2ObyektlarOlKomp, sbT2DaraxtOl,
  yangiOperationId, sbOqi, type T2AktReestr, type T2Obyekt,
} from '../../api/supabase';
import { sbT2F2TafsilotOl, type F2Tafsilot } from '../../api/t2-narx';
import { t2AktLifecycleTransition, type PtoLifecycleStatus } from '../../api/t2-akt-lifecycle';
import { avtoNarxsizSoni, f2HolatYorligi, f2KeyingiQadam, f2LifecyclePlan, f2LifecycleError, f2QadamTugmasi, f2RadRejasi, f2TasdiqRejimi, type F2TasdiqRejimi } from '../../lib/f2-lifecycle-workflow';
import { f2Ierarxiya, type F2IerSmeta } from '../../lib/f2-ierarxiya';
import { T2_DARAXT_USTUNLARI } from '../../api/t2-daraxt-ustunlar';
import type { T2Qator } from '../../api/supabase';
import { bekorQatorlari } from '../../lib/f2-bekor-qator';
import { aktPodvallariniOl } from '../../api/t2-akt-podval';
import { aktPodvalXaritasi, type AktPodvalQator } from '../../lib/akt-podval';
import { bahoMoliya, f2AktBaho, f2AktTayyorla } from '../../lib/f2-akt-eksport';
import type { AktMoliya } from '../../lib/f2-oylik-paket/oylik';
import { aktQatorlariOl, smetaTarixBilan, type AktQatorXom } from '../../api/f2-oylik-paket';
import { QiymatUchlik } from '../../umumiy/ui/QiymatUchlik';
import { serverUchligi } from '../../lib/ustamali-summa';
import { f2HujjatKonteksti, type F2HujjatKonteksti } from '../../api/f2-hujjat-kontekst';
import { hujjatYarat as hujjatYaratYuklab } from '../../api/hujjat-yarat';
import { hujjatKorinishOl, hujjatNarxOl } from '../../api/hujjat-yarat';
import { BepulKorish } from '../../components/f2-hujjat/BepulKorish';
import type { KorinishVaraq } from '../../lib/hujjat-yozuvchi/korinish';
import { TokenNarx } from '../../umumiy/ui/TokenNarx';
import { useYordamchiSahifaAmallari } from '../../lib/yordamchi/sahifa-amal-store';
import { diskHolatiniKorsat } from '../../lib/disk-saqla';

import { F2TayyorBelgi } from './F2TayyorBelgi';
import { F2Hujjatlar } from './F2Hujjatlar';
import { RaqamAktQatori } from '../nazorat/RaqamNazorat';
import { downloadBlob } from '../../lib/construction-document-control/export/download-helper';
import { t, tilLocale } from '../../i18n/til';
import { ZakazchigaYuborish } from '../zakazchik/ZakazchigaYuborish';
import { OyniTopshirish } from './OyniTopshirish';
import { f2ImportAktlari, f2ImportQilinganmi } from '../../lib/f2-manba';
import { f2BekorMumkin } from '../../lib/f2-bekor';
import { F2Ogohlar } from '../../components/korrektirovka/F2Ogohlar';
import { f2OgohTez, useF2Ogoh } from '../../lib/korrektirovka/useF2Ogoh';
import { ogohMatni } from '../../lib/korrektirovka/matn';
import { F2BekorOyna, type F2BekorOynaAkt } from './F2BekorOyna';
import { F2StornoOyna, type F2StornoAkt } from './F2StornoOyna';
import { stornoQilinadiAkt } from '../../lib/f2-storno';
import { F2PodvalBackfillOyna } from './F2PodvalBackfillOyna';
import { PereraschetOyna } from './PereraschetOyna';
import { useIxtiyoriyQueryClient } from '../../api/t2-obyektlar-kesh';
import { daraxtKaliti } from '../../umumiy/daraxt/useT2Daraxt';
import { tasdiqSora } from '../../umumiy/ui/Tasdiq';
import { summaFarqlari, summaFarqMatni } from '../../lib/f2-summa-farq';
import { tasdiqBloklari, tasdiqOgohMatnlari, tasdiqRadMatni, tasdiqSabablari, type TasdiqHolat } from '../../lib/f2-tasdiq-sabab';

type F2Detail = F2Tafsilot;

const holatMatni: Record<string, string> = {
  qoralama: 'Qoralama',
  tasdiqlangan: 'Tasdiqlangan',
  bekor: 'Bekor qilingan',
};

const pul = (line: F2Detail) => line.gorunish_summa ?? line.certified_amount ?? line.summa;

function xavfsizXato() {
  return 'F2 reestri yoki tafsiloti o‘qilmadi. Birozdan so‘ng qayta urinib ko‘ring.';
}
/** Saqlangan akt → Ф-2 kirishi (yagona `f2AktTayyorla`; F2 portfeli bilan bir xil). */
function aktTayyor(akt: T2AktReestr, smeta: readonly T2Qator[], lines: readonly F2Detail[], aq: readonly AktQatorXom[],
  podvallar: ReadonlyMap<string, Pick<AktPodvalQator, 'nk'>>, ctx: F2HujjatKonteksti, raqamlar: ReadonlyMap<number, string | null>, obyektNom = '') {
  return f2AktTayyorla({ smeta, lines, aktQatorlar: aq, podvallar, kontekst: ctx, akt: { id: akt.id, oy: akt.oy, raqam: akt.raqam, holat: akt.holat }, obyektNom, raqamlar });
}
/** Foydalanuvchiga aynan ko'rsatiladigan yuklash xatosi (audit C M2/B5: smeta yoki F2 qatorlari to'liq o'qilmadi). */
class YuklashXato extends Error {}

/**
 * F2 ning kundalik ko‘rib chiqish va tasdiqlash oynasi.
 *
 * Qoralama alohida ko‘rinadi, lekin LRV/Nakopitelniyga faqat tasdiqlangan
 * hujjat ta’sir qiladi. Qator summasi `gorunish_*` orqali read-modeldan
 * olinadi; bu komponentda qty*price hisoblanmaydi.
 */
export function F2TarixNative() {
  const { joriy, superadmin } = useKompaniya();
  /* Egasi (JQA-10): buxgalter F2 ni faqat o'qiydi — yozish tugmalari unga umuman ko'rinmaydi (lib/nav/menyuRolYopiq). */
  /* Hech bir F2 yozish huquqi yo‘q foydalanuvchi (kuzatuvchi va h.k.) — xuddi shu qoida: faqat o‘qiydi. */
  const f2Huquqsiz=!!joriy?.permissions&&!['f2.prepare','f2.import','f2.approve','f2.cancel','f2.correct'].some((k)=>joriy.permissions!.includes(k));
  const f2YozishYopiq=!superadmin&&(rolF2YozishYopiq(joriy?.rol)||f2Huquqsiz);
  const mayApprove=!f2YozishYopiq&&(superadmin||!!joriy?.permissions?.includes('f2.approve'));
  const mayCancel=!f2YozishYopiq&&(superadmin||!!joriy?.permissions?.includes('f2.cancel'));
  const mayPrepare=!f2YozishYopiq&&(superadmin||!!joriy?.permissions?.includes('f2.prepare'));
  const workspace = usePTOWorkspace();
  /* Tasdiqlash rejimi (ADR-2): shaxsiy — «Yakunlash (shaxsiy)»; korporativ — har bosqich alohida, SoD bazada. */
  const [rejim, setRejim] = useState<F2TasdiqRejimi>('shaxsiy');
  const rejimKompaniya = workspace.companyId ?? joriy?.id ?? null;
  /* Ta'minot zanjiri faqat material va jihoz qatorlarida (kirim, faktura, to'lov ular uchun); kategoriyasi noma'lum qator ham ochiladi. */
  const [zanjirQator, setZanjirQator] = useState<number | null>(null);
  const zanjirKerakmi = (kat: string | null | undefined) => ['mat', 'ob', 'nomalum'].includes(katGuruh(kat));
  useEffect(() => {
    let faol = true;
    if (!rejimKompaniya) return;
    void (async () => {
      const r = await sbOqi<{ id: number; f2_tasdiq_rejimi?: string }>({ jadval: 't2_kompaniya', filtr: `id=eq.${rejimKompaniya}`, ustunlar: 'id,f2_tasdiq_rejimi', limit: 1 });
      if (faol) setRejim(f2TasdiqRejimi(r.ok ? r.qatorlar?.[0]?.f2_tasdiq_rejimi : null));
    })();
    return () => { faol = false; };
  }, [rejimKompaniya]);
  const [params, setParams] = useSearchParams();
  const navigate = useNavigate();
  const { bog, menyu } = useKontekstMenyu();
  const [obyektlar, setObyektlar] = useState<T2Obyekt[]>([]);
  const [reestr, setReestr] = useState<T2AktReestr[]>([]);
  const [tafsilot, setTafsilot] = useState<F2Detail[]>([]);
  // Tanlangan akt F2 importdan (o'tgan davr fayli) kelganmi — unda «Zakazchikka yuborish» bo'lmaydi.
  // m5: o'qib bo'lmasa — 'xato' (yuborish tugmasi ko'rsatilmaydi; import aktni zakazchikka yuborish xavfi yo'q).
  const [importAkt, setImportAkt] = useState<{ id: number; import: boolean | 'xato' } | null>(null);
  /** Akt id → `t2_akt_qator` (noyob tartib, to'liq; audit C M1) — storno bloklari, avto-narxsiz belgisi, bekor akt ko'rinishi. */
  const [aktQatorlar, setAktQatorlar] = useState<ReadonlyMap<number, AktQatorXom[]>>(new Map());
  /** Ro'yxat summalari (m3): har akt yadro bahosi — QQS bilan, ustamali, ustamasiz (o'z podvali bilan). */
  const [moliya, setMoliya] = useState<ReadonlyMap<number, AktMoliya>>(new Map());
  /** m6: bitta o'tish (akt, bosqich, versiya) uchun BIR operation_id — javob yo'qolib qayta bosilsa server takrorni taniydi. */
  const opIdlar = useRef(new Map<string, string>());
  /** Smeta daraxti — F2 qatorlari ierarxiyada (bo'lim → ish → resurs) ko'rsatiladi. */
  const [smeta, setSmeta] = useState<F2IerSmeta[]>([]);
  /** To'liq smeta qatorlari (norma, kat) — Ф-2 hujjatini qayta chiqarish uchun. */
  const [smetaRows, setSmetaRows] = useState<T2Qator[]>([]);
  const [chiqarilmoqda, setChiqarilmoqda] = useState(false);
  /** Yuklashdan oldingi narx tasdig'i: server aytgan aniq token (null — aniqlanmadi). */
  const [narxTasdiq, setNarxTasdiq] = useState<{ akt: T2AktReestr; token: number | null } | null>(null);
  const [bepulNusxa, setBepulNusxa] = useState<{ varaqlar: KorinishVaraq[]; sarlavha: string } | null>(null);
  /** Bepul ko'rish holati: xabar null - tayyorlanmoqda; matn - ochilmadi (qayta urinish bilan). */
  const [korish, setKorish] = useState<{ aktId: number; xabar: string | null; tayyorlanmoqda?: boolean } | null>(null);
  const korishNav = useRef<AbortController | null>(null);

  const [selectedAktId, setSelectedAktId] = useState<number | null>(null);
  const [loading, setLoading] = useState(false);
  const [savingId, setSavingId] = useState<number | null>(null);
  const [actionReason, setActionReason] = useState('');
  const [error, setError] = useState('');
  /** Bekor qilish uchun belgilangan aktlar (bitta obyekt) va ochiq tasdiq oynasi. */
  const [tanlangan, setTanlangan] = useState<ReadonlySet<number>>(new Set());
  const [bekorOyna, setBekorOyna] = useState<F2BekorOynaAkt[] | null>(null);
  /** Storno (minus) F2 yaratish oynasi: bitta manba akt. */
  const [stornoOyna, setStornoOyna] = useState<F2StornoAkt | null>(null);
  /** Bir tugmali pereraschet (podval → storno qoralama «fakt o'zgartirma» → F2 tayyorlash). */
  const [pereraschetOyna, setPereraschetOyna] = useState<F2StornoAkt | null>(null);
  /** F2 podvalini asl fayldan tiklash (backfill) oynasi. */
  const [podvalOyna, setPodvalOyna] = useState(false);
  /** «Oyni topshirish» paneli (tayyorlash sahifasidan ?topshirish=1 bilan ochiq keladi). */
  const [topshirish, setTopshirish] = useState(() => params.get('topshirish') === '1');
  const qc = useIxtiyoriyQueryClient();

  const obyektId = Number(params.get('obyekt'));
  const validId = Number.isSafeInteger(obyektId) && obyektId > 0;
  const requestedAkt = params.get('akt');
  const requestedAktId = requestedAkt != null && /^[1-9]\d*$/.test(requestedAkt) && Number.isSafeInteger(Number(requestedAkt)) ? Number(requestedAkt) : null;
  // Obyekt almashsa — belgilar va oyna tozalanadi (bir amal faqat bitta obyekt aktlari).
  useEffect(() => { setTanlangan(new Set()); setBekorOyna(null); setStornoOyna(null); }, [obyektId]);
  const f2Reestr = useMemo(() => reestr.filter((a) => a.tur === 'f2' && a.obyekt_id === obyektId), [reestr, obyektId]);
  const selectedAkt = f2Reestr.find((a) => a.id === (requestedAkt != null ? requestedAktId : selectedAktId)) ?? (requestedAkt != null ? null : f2Reestr[0] ?? null);
  const aktTanla = (id: number | null) => {
    setSelectedAktId(id);
    setParams(old => { const next = new URLSearchParams(old); if (id != null) next.set('akt', String(id)); else next.delete('akt'); return next; }, { replace: true });
  };
  useEffect(() => {
    const id = selectedAkt?.id;
    if (id == null) return;
    let faol = true;
    void f2ImportQilinganmi(id).then((v) => { if (faol) setImportAkt({ id, import: v }); }).catch(() => { if (faol) setImportAkt({ id, import: 'xato' }); });
    return () => { faol = false; };
  }, [selectedAkt?.id]);
  /** Qoralama aktlardan qaysilari import orqali yaratilgan: bitta so'rov (null - hali o'qilmagan; xato - eski xulq: import sahifasi). */
  const [importSet, setImportSet] = useState<ReadonlySet<number> | 'xato' | null>(null);
  const qoralamaIdlar = useMemo(() => f2Reestr.filter((a) => a.holat === 'qoralama').map((a) => a.id), [f2Reestr]);
  useEffect(() => {
    if (!qoralamaIdlar.length) { setImportSet(new Set()); return; }
    let faol = true;
    setImportSet(null);
    void f2ImportAktlari(qoralamaIdlar).then((s) => { if (faol) setImportSet(s); }).catch(() => { if (faol) setImportSet('xato'); });
    return () => { faol = false; };
  }, [qoralamaIdlar]);
  const smetaById = useMemo(() => new Map(smetaRows.map((r) => [r.id, r] as const)), [smetaRows]);
  const selectedLines = useMemo(() => {
    if (!selectedAkt) return [];
    if (selectedAkt.holat === 'bekor') return bekorQatorlari(selectedAkt, aktQatorlar.get(selectedAkt.id) ?? [], smetaById);
    return tafsilot.filter((line) => line.akt_id === selectedAkt.id);
  }, [selectedAkt, tafsilot, aktQatorlar, smetaById]);
  /** NARXSIZ_QATOR_BOR: avtomatik narxsiz qoralama qatorlari — server tasdiqni rad etadi, oldindan sababi va yo'li ko'rsatiladi. */
  const avtoNarxsiz = useMemo(() => (selectedAkt?.holat === 'qoralama' ? avtoNarxsizSoni(aktQatorlar.get(selectedAkt.id) ?? []) : 0), [selectedAkt, aktQatorlar]);
  /* WP-04: tasdiqlashdan OLDIN serverning limit/fakt qoidasi ko'rinadi (qoida o'zgarmagan; `lib/f2-tasdiq-sabab`). */
  const [tasdiqHolat, setTasdiqHolat] = useState<{ aktId: number; qatorlar: TasdiqHolat[] | null } | null>(null);
  const tasdiqAktId = selectedAkt?.holat === 'qoralama' ? selectedAkt.id : null;
  const tasdiqAktQatorlar = useMemo(() => (tasdiqAktId != null ? aktQatorlar.get(tasdiqAktId) ?? [] : []), [tasdiqAktId, aktQatorlar]);
  useEffect(() => {
    if (tasdiqAktId == null || !validId) { setTasdiqHolat(null); return; }
    const ids = [...new Set(tasdiqAktQatorlar.map((q) => q.qator_id).filter((x): x is number => Number.isSafeInteger(x) && x > 0))];
    if (!ids.length) { setTasdiqHolat({ aktId: tasdiqAktId, qatorlar: [] }); return; }
    let faol = true;
    void (async () => {
      const out: TasdiqHolat[] = [];
      for (let i = 0; i < ids.length; i += 200) {
        const r = await sbOqi<TasdiqHolat>({ jadval: 't2_qator_holat', filtr: `obyekt_id=eq.${obyektId}&qator_id=in.(${ids.slice(i, i + 200).join(',')})`, ustunlar: 'qator_id,nom,f2_hajm,fakt_hajm,smeta_hajm,fakt_manbasi', limit: 1000 });
        if (!r.ok) { if (faol) setTasdiqHolat({ aktId: tasdiqAktId, qatorlar: null }); return; }
        out.push(...(r.qatorlar ?? []));
      }
      if (faol) setTasdiqHolat({ aktId: tasdiqAktId, qatorlar: out });
    })().catch(() => { if (faol) setTasdiqHolat({ aktId: tasdiqAktId, qatorlar: null }); });
    return () => { faol = false; };
  }, [tasdiqAktId, tasdiqAktQatorlar, obyektId, validId]);
  const tasdiqSabablar = useMemo(() => {
    if (tasdiqAktId == null || tasdiqHolat?.aktId !== tasdiqAktId) return [];
    const akt = selectedAkt as (T2AktReestr & { correction_of_akt_id?: number | null }) | null;
    const avtoIdlar = tasdiqAktQatorlar.filter((q) => (q.raw_snapshot as { narxsizSabab?: unknown } | null | undefined)?.narxsizSabab === 'avto_qoralama').map((q) => q.qator_id);
    return tasdiqSabablari({ aktQatorlar: tasdiqAktQatorlar, holat: tasdiqHolat.qatorlar, avtoNarxsizIdlar: avtoIdlar, tuzatish: akt?.correction_of_akt_id != null, nom: (id) => smetaById.get(id)?.nom });
  }, [tasdiqAktId, tasdiqHolat, tasdiqAktQatorlar, selectedAkt, smetaById]);
  const tasdiqBlok = tasdiqBloklari(tasdiqSabablar);
  /* Shartnoma summasi, ekspertiza bo'limi, ustama, kelishuvsiz ish: tasdiqdan oldin ko'rinadi, to'smaydi. */
  const f2Ogoh = useF2Ogoh(workspace.companyId ?? joriy?.id ?? null, obyektId, tasdiqAktId, selectedAkt?.versiya);
  const ierarxiya = useMemo(() => f2Ierarxiya(selectedLines, smeta, pul), [selectedLines, smeta]);
  /** Summa ≠ hajm × narx (yaxlitlashdan katta): tasdiq oynasida va hujjat ostida ikkala raqami bilan, tasdiq to'xtamaydi (egasi 2026-12-31). */
  const summaFarqi = (aktId: number): string => {
    const f = summaFarqlari(aktQatorlar.get(aktId) ?? []);
    return f.length ? summaFarqMatni(f, (id) => smetaById.get(id)?.nom) : '';
  };

  useEffect(() => {
    if (!joriy?.id) { setObyektlar([]); return; }
    void sbT2ObyektlarOlKomp(joriy.id).then((r) => {
      setObyektlar((r.ok ? r.qatorlar : []) as T2Obyekt[]);
    });
  }, [joriy?.id]);

  /** Each load is numbered; a response for an object the user already left is discarded, never shown under the new one. */
  const sorov = useRef(0);
  const yuklash = useCallback(async () => {
    const raqam = ++sorov.current;
    if (!validId) { setReestr([]); setTafsilot([]); setSmeta([]); setSmetaRows([]); setAktQatorlar(new Map()); setMoliya(new Map()); setSelectedAktId(null); return; }
    setLoading(true); setError('');
    const kompaniyaId = workspace.companyId ?? joriy?.id ?? null;
    try {
      const [r, d, tr] = await Promise.all([
        sbT2AktReestrOl(obyektId, 'f2'),
        sbT2F2TafsilotOl({ obyektId, tur: 'f2' }),
        sbT2DaraxtOl(obyektId, T2_DARAXT_USTUNLARI),
      ]);
      if (raqam !== sorov.current) return;
      if (!r.ok) throw new Error(xavfsizXato());
      // B5: F2 qatorlari to'liq bo'lmasa (eski 20000 chegarasi) — ko'rinadigan xato, yarim ro'yxat emas.
      if (!d.ok) throw new YuklashXato(t('F2 qatorlari to‘liq o‘qilmadi — hujjat va summalar ko‘rsatilmaydi. Qayta yangilang.'));
      // M2: smeta daraxti o'qilmasa — jim bo'sh daraxt emas (hujjat/ierarxiya noto'g'ri chiqardi).
      if (!tr.ok || tr.toliq === false) throw new YuklashXato(t('Smeta daraxti o‘qilmadi — F2 ierarxiyasi va hujjati tuzilmaydi. Qayta yangilang.'));
      const akts = ((r.qatorlar || []) as T2AktReestr[]).filter((a) => a.tur === 'f2')
        // Korzinkaga yuborilgan qoralama (holat bekor, hayot sikli hali draft) tarixda ko'rinmaydi — faqat Korzinkada; storno/bekor qilingan F2 ko'rinadi.
        .filter((a) => !(a.holat === 'bekor' && (a.lifecycle_status ?? 'draft') === 'draft'));
      const lines = (d.qatorlar || []) as F2Detail[];
      // M1: barcha F2 akt qatorlari — noyob tartib, to'liq (storno bloki, avto-narxsiz, bekor akt ko'rinishi).
      const aq = await aktQatorlariOl(obyektId, akts.map((a) => a.id)).catch(() => { throw new YuklashXato(t('F2 akt qatorlari to‘liq o‘qilmadi. Qayta yangilang.')); });
      // B2: eski smeta versiyasidagi qatorlar tarixdan (t2_daraxt faqat faol).
      const ids = [...lines.map((l) => l.qator_id), ...[...aq.values()].flat().map((q) => q.qator_id)];
      const smetaT = await smetaTarixBilan(obyektId, (tr.qatorlar || []) as unknown as T2Qator[], ids).catch(() => { throw new YuklashXato(t('Eski smeta versiyasi qatorlari o‘qilmadi — F2 hujjati tuzilmaydi. Qayta yangilang.')); });
      if (raqam !== sorov.current) return;
      setSmeta(smetaT as unknown as F2IerSmeta[]);
      setSmetaRows(smetaT);
      setReestr(akts);
      setTafsilot(lines);
      setAktQatorlar(aq);
      setSelectedAktId((old) => (old && akts.some((a) => a.id === old) ? old : (akts[0]?.id ?? null)));
      // m3: ro'yxat summalari (QQS bilan → ustamali → ustamasiz) — yadro, o'z podvali bilan. O'qilmasa — faqat ustamasiz (reestr).
      setMoliya(new Map());
      if (kompaniyaId) {
        void (async () => {
          const [ctx, pv] = await Promise.all([f2HujjatKonteksti(kompaniyaId, obyektId), aktPodvallariniOl(obyektId)]);
          if (raqam !== sorov.current || ctx.xato || !pv.ok) return;
          const podvallar = aktPodvalXaritasi(pv.podvallar);
          const raqamlar = new Map(akts.map((a) => [a.id, a.raqam ?? null] as const));
          const m = new Map<number, AktMoliya>();
          for (const a of akts) {
            if (a.holat === 'bekor') continue;
            const k = aktTayyor(a, smetaT, lines.filter((l) => l.akt_id === a.id), aq.get(a.id) ?? [], podvallar, ctx, raqamlar);
            if (k && !k.topilmagan) m.set(a.id, bahoMoliya(f2AktBaho(k, ctx), a.hujjat_jami));
          }
          if (raqam === sorov.current) setMoliya(m);
        })().catch(() => { /* ro'yxatda faqat ustamasiz qoladi */ });
      }
    } catch (e) {
      if (raqam !== sorov.current) return;
      setReestr([]); setTafsilot([]); setAktQatorlar(new Map()); setMoliya(new Map()); setSelectedAktId(null);
      setError(e instanceof YuklashXato ? e.message : xavfsizXato());
    } finally { if (raqam === sorov.current) setLoading(false); }
  }, [obyektId, validId, workspace.companyId, joriy?.id]);

  useEffect(() => { void yuklash(); }, [yuklash]);

  async function holatniOzgartir(akt: T2AktReestr, statuses: readonly ('submitted' | 'checked' | 'approved' | 'rejected' | 'cancelled')[], reason?: string, birQadam = false) {
    if (akt.holat !== 'qoralama' || savingId != null) return;
    if ((statuses.includes('cancelled')&&!mayCancel)||(statuses.some(s=>s==='checked'||s==='approved'||s==='rejected')&&!mayApprove)) {toast('Bu amal uchun individual ruxsatingiz yo‘q.','danger');return;}
    const sabab = reason?.trim() || null;
    if (statuses.includes('rejected') || statuses.includes('cancelled')) {
      if (!sabab) { toast('Rad etish/bekor qilish sababi majburiy.', 'danger'); return; }
    }
    setSavingId(akt.id); setError('');
    let bajarildi = false;
    try {
      const kompaniyaId = workspace.companyId ?? joriy?.id;
      if (!kompaniyaId) { toast('Faol kompaniya tanlanmagan.', 'danger'); return; }
      const live = await sbOqi<{ id: number; versiya: number; lifecycle_status: PtoLifecycleStatus }>({
        jadval: 't2_akt', filtr: `id=eq.${akt.id}&kompaniya_id=eq.${kompaniyaId}&obyekt_id=eq.${obyektId}`,
        ustunlar: 'id,versiya,lifecycle_status', limit: 1,
      });
      const current = live.ok ? live.qatorlar?.[0] : null;
      if (!current) { toast('Hujjatning joriy holatini tekshirib bo‘lmadi. Sahifani yangilang.', 'danger'); return; }
      const target = statuses.at(-1);
      if (target === 'approved') await topshirilganPaketOgohi(obyektId, String((akt as { oy?: string | null }).oy ?? '')); // tasdiqlash topshirilgan paketga kirmaydi - ogohlantirish
      /* Korporativ rejim: faqat keyingi BITTA bosqich (yuborish / tekshirish / tasdiqlash) — har birini boshqa xodim bajaradi. */
      const plan = birQadam
        ? (target != null && f2KeyingiQadam(current.lifecycle_status) === target ? [target] : null)
        : target === 'rejected' ? f2RadRejasi(rejim, current.lifecycle_status)
        : (target === 'approved' || target === 'cancelled' ? f2LifecyclePlan(current.lifecycle_status, target) : null);
      if (plan === null) { toast('Bu hujjatning joriy holatida ushbu amal bajarilmaydi.', 'danger'); return; }
      let expectedVersion = current.versiya;
      const aytilgan = new Set<string>(); // bir necha bosqichda bir xil ogohlantirish bir marta
      for (const toStatus of plan) {
        // m6: shu (akt, bosqich, versiya) uchun avvalgi urinish operation_id si qayta ishlatiladi (javob yo'qolgan bo'lsa — idempotent).
        const opKalit = `${akt.id}:${toStatus}:${expectedVersion}`;
        const operationId = opIdlar.current.get(opKalit) ?? yangiOperationId();
        opIdlar.current.set(opKalit, operationId);
        const result = await t2AktLifecycleTransition({
          kompaniyaId,
          aktId: akt.id,
          toStatus,
          expectedVersion,
          operationId,
          reason: sabab,
        });
        if (!result.ok) {
          if (result.code !== 'NETWORK' && result.code !== 'TIMEOUT') opIdlar.current.delete(opKalit);
          // Server sababi (invariant/buzilish) bo'lsa — qatorlari bilan aynan shu matn; aks holda kod bo'yicha oddiy matn.
          const limitRad = result.sabab === 'invariant' || (Array.isArray(result.buzilish) && result.buzilish.length > 0);
          toast((limitRad ? tasdiqRadMatni(result as Parameters<typeof tasdiqRadMatni>[0]) : null) ?? f2LifecycleError(result.code), 'danger', undefined, 12000);
          return;
        }
        for (const m of tasdiqOgohMatnlari(result as Parameters<typeof tasdiqOgohMatnlari>[0])) if (!aytilgan.has(m)) { aytilgan.add(m); toast(m, 'warn', undefined, 12000); }
        opIdlar.current.delete(opKalit);
        bajarildi = true;
        expectedVersion = result.version ?? expectedVersion + 1;
      }
      toast(statuses.at(-1) === 'approved'
        ? (rejim === 'shaxsiy' ? t('F2 yakunlandi (shaxsiy); LRV va Nakopitelniy yangilanadi.') : t('F2 tasdiqlandi; LRV va Nakopitelniy yangilanadi.'))
        : t('F2 holati saqlandi.'), 'ok');
      setActionReason('');
    } catch {
      toast('F2 tasdiqlash javobi olinmadi. Shu hujjatni qayta yubormang; avval yangilang.', 'danger', undefined, 9000);
    } finally {
      // M6: holat o'zgardi — daraxt (f2_hajm/qoldiq) keshi eskirdi; F2 tayyorlash eski qoldiqdan ikkinchi F2 taklif qilmasin.
      if (bajarildi) { qc?.removeQueries({ queryKey: daraxtKaliti(obyektId) }); void qc?.invalidateQueries({ queryKey: ['t2-obyektlar'] }); }
      await yuklash(); setSavingId(null);
    }
  }

  /* Egasi (2026-10-02): tasdiqlangan F2 ham yangi Ф-2 shablonida chiqadi. Sertifikatlangan raqamlar aynan
   * (lib/f2-akt-hujjat). Token: bitta F2 (obyekt + oy + raqam) uchun bir marta — qayta chiqarish bepul. */
  /* Jarvis (registry hook): tanlangan F2 ni Excel ga yuklash — shu sahifaning o'z yo'li (tokenBilan, xesh bo'yicha qayta yuklash bepul). */
  useYordamchiSahifaAmallari(selectedAkt ? [{ id: 'f2.eksport', nom: t('F2 ni Excel ga yuklash (tanlangan akt)'), kalitlar: ['f2 excel', 'f2 eksport', 'f2 yuklab ber', 'ф2 excel', 'f2 xlsx'], tasdiq: true, pul: true, izoh: t('Token yechiladi (hujjat hajmiga qarab; aniq summa yuklashdan oldin ko‘rsatiladi); shu hujjatni qayta yuklash — bepul.'), run: () => { void narxBilanChiqar(selectedAkt); } }] : []);
  /* Yagona hujjat dvigateli (egasi 2026-11-16): Ф-2 ni SERVER yasaydi (`POST /api/hujjat-yarat`, quruvchi — `f2Hujjat`, ma'lumot
   * yuklovchilari va o'z podvali/bekor akt qoidalari server tomonda, mobil ilova bilan bir xil); token ham serverda
   * (obyekt + oy + raqam kaliti — qayta yuklash bepul). Bu yerda faqat so'rov, ko'rsatish va R2 arxiv. */
  /** Avval aniq narx (token yechilmaydi): oldin to'langan bo'lsa — darhol; aks holda narxni ko'rsatib tasdiq so'raladi. */
  async function narxBilanChiqar(akt: T2AktReestr) {
    const kompaniyaId = workspace.companyId ?? joriy?.id;
    if (!kompaniyaId || chiqarilmoqda) return;
    setChiqarilmoqda(true);
    let n: Awaited<ReturnType<typeof hujjatNarxOl>>;
    try { n = await hujjatNarxOl({ kompaniyaId, obyektId, tur: 'f2', parametrlar: { akt_id: akt.id } }); }
    finally { setChiqarilmoqda(false); }
    if (n.ok && (n.bepul === true || n.narxToken === 0)) { void hujjatChiqar(akt); return; }
    setNarxTasdiq({ akt, token: n.ok ? n.narxToken : null });
  }
  /** Ekranda ko'rish BEPUL (egasi 2026-12-25): token yechilmaydi, fayl berilmaydi — faqat ko'rinish nusxasi. */
  async function ekrandaKor(akt: T2AktReestr) {
    const kompaniyaId = workspace.companyId ?? joriy?.id;
    if (!kompaniyaId || korishNav.current) return;
    const nav = new AbortController();
    korishNav.current = nav;
    setKorish({ aktId: akt.id, xabar: null });
    const r = await hujjatKorinishOl({ kompaniyaId, obyektId, tur: 'f2', parametrlar: { akt_id: akt.id }, signal: nav.signal, onTayyorlanmoqda: () => { if (!nav.signal.aborted) setKorish({ aktId: akt.id, xabar: null, tayyorlanmoqda: true }); } });
    if (nav.signal.aborted) return; // boshqa akt tanlandi yoki sahifadan chiqildi
    korishNav.current = null;
    if (!r.ok) { setKorish({ aktId: akt.id, xabar: r.xabar }); return; }
    setKorish(null);
    setBepulNusxa({ varaqlar: r.varaqlar, sarlavha: `Ф-2 № ${akt.raqam || '—'} · ${(akt.oy || '').slice(0, 7)}` });
  }
  /* Boshqa akt/obyekt tanlansa yoki sahifa yopilsa - kutilayotgan ko'rinish so'rovi uziladi. */
  useEffect(() => () => { korishNav.current?.abort(); korishNav.current = null; setKorish(null); }, [selectedAkt?.id, obyektId]);
  async function hujjatChiqar(akt: T2AktReestr) {
    const kompaniyaId = workspace.companyId ?? joriy?.id;
    if (!kompaniyaId || chiqarilmoqda) return;
    setChiqarilmoqda(true);
    try {
      const r = await hujjatYaratYuklab({ kompaniyaId, obyektId, tur: 'f2', parametrlar: { akt_id: akt.id, disk_afzal: 1 } });
      if (!r.ok) { toast(r.code === 'F2_QATOR_TOPILMADI' ? t('Ф-2 hujjati tuzilmadi: {x}', { x: r.xabar }) : r.xabar, 'danger', undefined, 9000); return; }
      downloadBlob(r.bytes, r.faylNomi, undefined, { turi: 'f2', obyektId, aktId: akt.id });
      if (r.bepulTakror) toast('Bu hujjat avval to‘langan — qayta yuklash bepul', 'ok');
      else if (r.sarflandi) toast(`${r.sarflandi} token`, 'ok');
      // Disk: tasdiqlangan F-2 serverda (/api/hujjat-yarat) avtomatik saqlanadi (f2:<akt_id>; qayta chiqarilsa - yangi versiya); xato bo'lsa shu yerda aytiladi.
      diskHolatiniKorsat(r.diskHolat);
    } catch { toast('Ф-2 hujjatini yaratib bo‘lmadi.', 'danger'); }
    finally { setChiqarilmoqda(false); }
  }
  /** Shaxsiy: bitta bosishda yakunlash. Korporativ: faqat keyingi bosqich (SoD bazada tekshiriladi). */
  /** Yakuniy tasdiq — bitta bosishda qaytarib bo'lmaydigan qadam, shuning uchun oldin so'raladi. */
  const yakuniyTasdiqSora = async (akt: T2AktReestr) => {
    const kompaniyaId = workspace.companyId ?? joriy?.id;
    let ogohlar = f2Ogoh?.aktId === akt.id ? f2Ogoh.natija?.ogohlar : undefined;
    if (!ogohlar && kompaniyaId) { const r = await f2OgohTez(kompaniyaId, obyektId, akt.id); if (r?.ok) ogohlar = r.natija.ogohlar; }
    return tasdiqSora({
    sarlavha: t('F-2 ni tasdiqlash'), tasdiqMatni: t('Tasdiqlash'),
    matn: t('F-2 № {r} tasdiqlansinmi? Keyin uni faqat storno yoki bekor qilish orqali o‘zgartirish mumkin.', { r: akt.raqam ?? String(akt.id) })
      + (rejim === 'shaxsiy' ? ' ' + t('Bu pudratchining yakunlashi, buyurtmachi tasdig‘i emas.') : '')
      + (akt.narxsiz_qator ? ' ' + t('Diqqat: {n} ta qator narxsiz — ularning summasi aktga kirmaydi.', { n: akt.narxsiz_qator }) : '')
      + (summaFarqi(akt.id) ? ' ' + t('Diqqat:') + ' ' + summaFarqi(akt.id) : '')
      + (ogohlar?.length ? ' ' + t('Tekshirib ko‘ring: {x}.', { x: ogohlar.map((o) => ogohMatni(o).sarlavha).join('; ') }) : ''),
    });
  };
  async function tasdiqlash(akt: T2AktReestr) {
    if (rejim === 'shaxsiy') { if (!(await yakuniyTasdiqSora(akt))) return; await holatniOzgartir(akt, ['submitted', 'checked', 'approved']); return; }
    const q = akt.lifecycle_status ? f2KeyingiQadam(akt.lifecycle_status) : null;
    if (q === 'approved' && !(await yakuniyTasdiqSora(akt))) return;
    if (q) await holatniOzgartir(akt, [q], undefined, true);
  }
  /** Ro'yxatdagi tugma: rejim va joriy bosqichga qarab (yo'q bo'lsa — ko'rsatilmaydi). */
  const tugmaMatni = (akt: T2AktReestr) => f2QadamTugmasi(rejim, akt.lifecycle_status ?? 'draft');
  const tugmaRuxsat = (akt: T2AktReestr) => rejim === 'korporativ' && f2KeyingiQadam(akt.lifecycle_status ?? 'draft') === 'submitted' ? true
    : rejim === 'shaxsiy' && ['draft', 'rejected'].includes(akt.lifecycle_status ?? 'draft') ? mayApprove && mayPrepare : mayApprove; // qoralama yo'li yuborishdan (f2.prepare) boshlanadi
  const holatYorligi = (akt: T2AktReestr) => (akt.lifecycle_status ? f2HolatYorligi(akt.lifecycle_status, rejim) : holatMatni[akt.holat]) || 'Noma’lum holat';

  const obyektNom = obyektlar.find((o) => o.id === obyektId)?.nom || '';
  const smetaHajm = useMemo(() => new Map(smetaRows.map((r) => [r.id, r.hajm == null ? null : Number(r.hajm)] as const)), [smetaRows]);
  const statusOf = (akt: T2AktReestr): PtoLifecycleStatus => akt.lifecycle_status ?? (akt.holat === 'tasdiqlangan' ? 'approved' : akt.holat === 'bekor' ? 'cancelled' : 'draft');
  /** Bekor qilish ruxsati: f2.cancel; tasdiqlangan F2 uchun qo'shimcha f2.approve (server ham tekshiradi). */
  const bekorMumkin = (akt: T2AktReestr) => !f2YozishYopiq && f2BekorMumkin(statusOf(akt), { mayCancel, mayApprove });
  const bekorAkt = (akt: T2AktReestr): F2BekorOynaAkt => ({ id: akt.id, versiya: akt.versiya, lifecycle_status: statusOf(akt),
    raqam: akt.raqam, oy: akt.oy, hujjat_jami: akt.hujjat_jami, qator_soni: akt.qator_soni });
  const tanlanganAktlar = f2Reestr.filter((a) => tanlangan.has(a.id) && bekorMumkin(a));
  const belgila = (id: number, on: boolean) => setTanlangan((s) => { const n = new Set(s); if (on) n.add(id); else n.delete(id); return n; });
  /** Bekor qilingandan keyin: daraxt (LRV/fakt) keshi va obyektlar ro'yxati eskirgan — tashlanadi, reestr qayta o'qiladi. */
  /** Storno yaratilgandan keyin: LRV/qoldiq keshi eskirdi (fakt 0 ga tushdi), reestr qayta o'qiladi, yangi qoralama tanlanadi. */
  async function stornoTugadi(yangiAktId: number) {
    qc?.removeQueries({ queryKey: daraxtKaliti(obyektId) });
    void qc?.invalidateQueries({ queryKey: ['t2-obyektlar'] });
    toast(t('Storno qoralamasi yaratildi. Tasdiqlash — shu sahifada; yangi pozitsiyalarni «F2 tayyorlash»da shu qoralama ostiga qo‘shing.'), 'ok');
    setStornoOyna(null);
    await yuklash();
    aktTanla(yangiAktId);
  }
  async function bekorTugadi(n: { bajarildi: number[]; xato: unknown }) {
    if (n.bajarildi.length) {
      qc?.removeQueries({ queryKey: daraxtKaliti(obyektId) });
      void qc?.invalidateQueries({ queryKey: ['t2-obyektlar'] });
      toast(t('{n} ta F2 bekor qilindi — LRV, qoldiq va Nakopitelniy yangilanadi.', { n: n.bajarildi.length }), 'ok');
      setTanlangan(new Set());
      await yuklash();
    }
    // Xatoda oyna ochiq qoladi (xabar ko'rinadi) — faqat hali bekor qilinmaganlar bilan.
    if (!n.xato) setBekorOyna(null);
    else setBekorOyna((s) => s?.filter((a) => !n.bajarildi.includes(a.id)) ?? null);
  }
  const stampCls = (s: PtoLifecycleStatus) => ({ draft: 'fz-stamp--draft', submitted: 'fz-stamp--info', checked: 'fz-stamp--info', approved: 'fz-stamp--ok', rejected: 'fz-stamp--danger', cancelled: 'fz-stamp--danger', superseded: '' } as const)[s];

  /** Qoralamani tahrirlash havolalari: import orqali yaratilgan — import oynasi; tizimda yaratilgan — F2 tayyorlash. */
  const tahrirHavolalari = (akt: T2AktReestr) => !f2YozishYopiq && akt.holat === 'qoralama' && (akt.lifecycle_status ?? 'draft') === 'draft' && importSet !== null && (importSet === 'xato' || importSet.has(akt.id)
    ? <Link className="fz-btn fz-btn--sm" to={`/admin/f2?obyekt=${obyektId}&akt=${akt.id}`} title={t('Import oynasida qayta ochib, xato joylarini tuzatish')}><Pencil />{t('Tahrirlash')}</Link>
    : <><Link className="fz-btn fz-btn--sm" to={`/admin/f2-tayyorlash?obyekt=${obyektId}&akt=${akt.id}`} title={t('F2 tayyorlashda ochib, hajm va narxni yangilash')}><Pencil />{t('Tizimda tahrirlash')}</Link><Link className="fz-btn fz-btn--sm fz-btn--ghost" to={`/admin/f2?obyekt=${obyektId}&akt=${akt.id}`} title={t('Yangi (tuzatilgan) Excel faylni shu qoralamaga yuklash')}><Upload />{t('Fayldan yangilash')}</Link></>);

  /** O‘ng tugma: tanlangan akt ustidagi tugmalarning shartlari bilan bir xil. */
  const aktBandlari = (akt: T2AktReestr): Band[] => {
    const tahrir = !f2YozishYopiq && akt.holat === 'qoralama' && (akt.lifecycle_status ?? 'draft') === 'draft' && importSet !== null;
    const importdan = tahrir && (importSet === 'xato' || importSet.has(akt.id));
    const storno = mayPrepare && stornoQilinadiAkt(akt) && savingId == null;
    const q = { id: akt.id, raqam: akt.raqam, oy: akt.oy, hujjat_jami: akt.hujjat_jami };
    const imp = `/admin/f2?obyekt=${obyektId}&akt=${akt.id}`;
    return [
      { nom: t('Ochish'), belgi: <Eye size={16} />, bos: () => aktTanla(akt.id) },
      ...havolaBandlari(`/admin/f2-tarix?obyekt=${obyektId}&akt=${akt.id}`),
      ...(akt.raqam ? [nusxaBandi(t('Raqamni nusxalash'), akt.raqam)] : []),
      ...(tahrir ? importdan
        ? [{ nom: t('Tahrirlash'), belgi: <Pencil size={16} />, bos: () => navigate(imp) }]
        : [{ nom: t('Tizimda tahrirlash'), belgi: <Pencil size={16} />, bos: () => navigate(`/admin/f2-tayyorlash?obyekt=${obyektId}&akt=${akt.id}`) },
          { nom: t('Fayldan yangilash'), belgi: <Upload size={16} />, bos: () => navigate(imp) }] : []),
      ...(akt.holat === 'tasdiqlangan' && akt.oy ? [{ nom: t('Forma 3 ga o‘tish'), belgi: <FileText size={16} />, bos: () => navigate(`/admin/nakopitelniy?obyekt=${obyektId}&davr=${encodeURIComponent(akt.oy!)}&f3=1`) }] : []),
      ...(storno ? [{ nom: t('Pereraschet'), belgi: <Calculator size={16} />, bos: () => setPereraschetOyna(q) },
        { nom: t('Storno (minus) F2 yaratish'), belgi: <RotateCcw size={16} />, bos: () => setStornoOyna(q) }] : []),
      ...(bekorMumkin(akt) && savingId == null ? [{ nom: t('Bekor qilish'), belgi: <Ban size={16} />, xavfli: true, bos: () => setBekorOyna([bekorAkt(akt)]) }] : []),
    ];
  };

  /* AI sahifa konteksti: ochiq akt, bekor qilish uchun belgilangan aktlar, reestr belgilari (son yo'q — faqat «bor»). */
  useSahifaKontekst(sahifaHolati({ kalit: 'f2-tarix', kompaniyaId: workspace.companyId ?? joriy?.id,
    hujjat: { tur: 'f2', id: selectedAkt?.id }, davr: selectedAkt?.oy ?? null,
    tanlangan: { tur: 'f2_akt', idlar: tanlangan },
    belgilar: { narxsiz_qator: f2Reestr.some((a) => !!a.narxsiz_qator), qoralama_bor: f2Reestr.some((a) => a.holat === 'qoralama'), jami_farqi: f2Reestr.some((a) => a.reestr_holat === 'farq') } }));
  return (
    <>{bepulNusxa && <BepulKorish varaqlar={bepulNusxa.varaqlar} sarlavha={bepulNusxa.sarlavha} onClose={() => setBepulNusxa(null)} />}
    {menyu}
    {bekorOyna && (workspace.companyId ?? joriy?.id) && <F2BekorOyna kompaniyaId={(workspace.companyId ?? joriy?.id) as number} aktlar={bekorOyna}
      onYop={() => setBekorOyna(null)} onTugadi={(n) => void bekorTugadi(n)} />}
    {podvalOyna && (workspace.companyId ?? joriy?.id) && <F2PodvalBackfillOyna obyektId={obyektId} kompaniyaId={(workspace.companyId ?? joriy?.id) as number} onYop={() => setPodvalOyna(false)} onTugadi={() => void yuklash()} />}
    {zanjirQator != null && rejimKompaniya != null && obyektId > 0 && (
      <TaminotZanjirTortma key={zanjirQator} kompaniyaId={rejimKompaniya} aktQatorId={zanjirQator} obyektId={obyektId} obyektNom={obyektNom} onClose={() => setZanjirQator(null)} />)}
    {pereraschetOyna && <PereraschetOyna obyektId={obyektId} kompaniyaId={workspace.companyId ?? joriy?.id ?? null} akt={pereraschetOyna} reestr={f2Reestr} onYop={() => setPereraschetOyna(null)} />}
      {stornoOyna && <F2StornoOyna obyektId={obyektId} akt={stornoOyna} reestr={f2Reestr} onYop={() => setStornoOyna(null)} onTugadi={(id) => void stornoTugadi(id)} />}
    <Sahifa
      sarlavha="F2 tarixi va tasdiqlash"
      tavsif="Qoralama ko‘rib chiqiladi; faqat tasdiqlangan aniq manba LRV va Nakopitelniyga kiradi"
      amallar={<>{f2YozishYopiq && <FaqatKorish />}<button type="button" onClick={() => void yuklash()} disabled={!validId || loading} className="fz-btn fz-btn--ghost"><RefreshCw className={loading ? 'animate-spin' : ''} /> {t('Yangilash')}</button></>}
    >
      <div className="flex h-full min-h-0 flex-col gap-3">
        {validId && <ZanjirChizigi joriy="f2" obyektId={obyektId} />}
        <section className="fz-card flex flex-wrap items-end gap-3 p-3">
          <label className="min-w-[280px] flex-1 text-[12px] font-medium text-text-dim">{t('Obyekt')}
            <select aria-label="Kanonik obyekt" value={validId ? String(obyektId) : ''} onChange={(e) => { const nextId = Number(e.target.value); const id = Number.isSafeInteger(nextId) && nextId > 0 ? nextId : null; if (workspace.isProvider) workspace.setObjectId(id); else setParams(id ? { obyekt: String(id) } : {}); }} className="mt-1.5 block w-full">
              <option value="">-- obyektni tanlang --</option>
              <ObyektOptionlari obyektlar={obyektlar} />
            </select>
          </label>
          <div className="flex gap-2 text-[12px] text-text-dim"><AiSon kalit="f2_holat" nom="F2 holati" className="fz-chip">{loading || error ? t('F2 soni noma’lum') : t('{n} ta F2', { n: f2Reestr.length })}</AiSon><AiSon kalit="f2_holat" nom="F2 holati" className="fz-chip fz-chip--accent">{loading || error ? '—' : `${t('{n} tasi tasdiqlangan', { n: f2Reestr.filter((a) => a.holat === 'tasdiqlangan').length })}${rejim === 'shaxsiy' ? ` — ${t('pudratchi yakunlagan')}` : ''}`}</AiSon>{rejim === 'shaxsiy' && <span className="self-center text-text-mute">{t('Shaxsiy rejim: bu pudratchining yakunlashi, buyurtmachi tasdig‘i emas')}</span>}</div>
          {validId && mayPrepare && <button type="button" data-testid="podval-backfill-tugma" className="fz-btn fz-btn--ghost" title={t('Tasdiqlangan F2 ning asl faylidan faqat podvalni o‘qib, akt bilan moslaydi')} onClick={() => setPodvalOyna(true)}><Upload />{t('F2 podvalini fayldan tiklash')}</button>}
          {tanlanganAktlar.length > 0 && <button type="button" className="fz-btn fz-btn--danger" onClick={() => setBekorOyna(tanlanganAktlar.map(bekorAkt))}><Ban />{t('Tanlanganlarni bekor qilish ({n})', { n: tanlanganAktlar.length })}</button>}
        </section>

        {!validId && <section className="fz-note fz-note--info"><FileText /> {t('Avval obyektni tanlang — uning barcha F2 hujjatlari shu yerda ko‘rinadi.')}</section>}
        {error && <section role="alert" className="fz-note fz-note--danger"><ShieldAlert /> <span className="min-w-0 flex-1">{error}</span><button type="button" className="fz-btn fz-btn--sm" disabled={loading} onClick={() => void yuklash()}>{t('Qayta urinish')}</button></section>}
        {loading && <div className="skel min-h-[280px] flex-1 rounded-xl" />}

        {validId && !loading && !error && (
          <div className="grid min-h-0 flex-1 gap-3 xl:grid-cols-[320px_minmax(0,1fr)]">
            <section className="fz-card min-h-0 overflow-auto" aria-label={t('F2 hujjatlari')}>
              <div className="fz-list">
                {f2Reestr.map((akt) => {
                  const active = (selectedAkt?.id ?? null) === akt.id;
                  const st = statusOf(akt);
                  return (
                    <div key={akt.id} className="flex items-start" {...bog(() => aktBandlari(akt), { nom: `№ ${akt.raqam || akt.id}`, yol: `/admin/f2-tarix?obyekt=${obyektId}&akt=${akt.id}` })}>
                    {bekorMumkin(akt) && <input type="checkbox" className="ml-2 mt-3 shrink-0" aria-label={t('F2 №{r} ni bekor qilish uchun tanlash', { r: akt.raqam || String(akt.id) })}
                      checked={tanlangan.has(akt.id)} onChange={(e) => belgila(akt.id, e.target.checked)} />}
                    <button type="button" className="fz-list__q min-w-0 flex-1" aria-current={active} onClick={() => aktTanla(akt.id)}>
                      <span className="min-w-0">
                        <span className="fz-list__nom block truncate">{davrNomi(akt.oy, tilLocale()) || t('Davr noma’lum')}</span>
                        <span className="fz-list__sub">№ {akt.raqam || '—'} · {t('{n} qator', { n: akt.qator_soni ?? '—' })}</span>
                      </span>
                      <span className="fz-list__sum">{(() => {
                        // m3: QQS bilan — asosiy, ostida ustamali va ustamasiz (yadro `f2AktBaho`, aktning o'z podvali bilan).
                        const m = moliya.get(akt.id);
                        return m ? <QiymatUchlik q={serverUchligi({ itogo4: m.ustamali, vsego: m.jami }, m.ustamasiz)} kichik tafsilYoq />
                          : <span title={t('ustamasiz, QQS siz — ustamali summa hujjat ichida')}><FmtN val={akt.hujjat_jami} kasr={0} /></span>;
                      })()}</span>
                      <span className="fz-list__sub" style={{ gridColumn: '1 / -1' }}>
                        <span className={`fz-stamp ${stampCls(st)}`}>{t(holatYorligi(akt))}</span>
                        {!!akt.narxsiz_qator && <span className="fz-chip fz-chip--warn">{t('{n} narxsiz', { n: akt.narxsiz_qator })}</span>}
                        {!!akt.manfiy_qator && <span className="fz-chip fz-chip--warn">{t('{n} manfiy hajmli', { n: akt.manfiy_qator })}</span>}
                        {akt.reestr_holat === 'farq' && <span className="fz-chip fz-chip--danger">{t('jami farqi')}</span>}
                        {akt.reestr_holat === 'jami_nomalum' && <span className="fz-chip">{t('jami noma’lum')}</span>}
                      </span>
                    </button>
                    </div>
                  );
                })}
                {f2Reestr.length === 0 && <div className="p-5 text-[13px] text-text-dim">{t('Bu obyektda F2 hujjati hali yo‘q.')}</div>}
              </div>
            </section>

            <section className="min-h-0 overflow-auto">
              {selectedAkt ? (
                <F2HujjatKorinish
                  qatorAmal={rejimKompaniya != null ? (line) => (zanjirKerakmi(line.kat) ? (
                    <button type="button" className="fz-btn fz-btn--ghost ml-1.5 !px-1.5 !py-0.5 text-[11px]" data-testid={`zanjir-ochish-${line.akt_qator_id}`}
                      aria-label={t('Ta’minot zanjirini ochish: {n}', { n: line.nom || t('Nomsiz qator') })} title={t('Ta’minot zanjiri: kirim, faktura, shartnoma, to‘lov')}
                      onClick={() => setZanjirQator(line.akt_qator_id)}><Link2 className="h-3.5 w-3.5" />{t('Zanjir')}</button>
                  ) : null) : undefined}
                  akt={selectedAkt} status={statusOf(selectedAkt)} rejim={rejim} holatYorligi={holatYorligi(selectedAkt)}
                  obyektId={obyektId} obyektNom={obyektNom}
                  lines={selectedLines} barchaQatorlar={tafsilot} aktlar={f2Reestr} ierarxiya={ierarxiya} smetaHajm={smetaHajm}
                  amallar={<>
                    {!f2YozishYopiq && selectedAkt.holat === 'qoralama' && tugmaMatni(selectedAkt) && <button type="button" title={avtoNarxsiz > 0 ? t('{n} ta qator narxsiz (avtomatik) — avval narx kiriting yoki «narxsiz» deb belgilang', { n: avtoNarxsiz }) : tugmaRuxsat(selectedAkt) ? (rejim === 'korporativ' ? t('Har bosqichni boshqa xodim bajaradi (tayyorlovchi ≠ tekshiruvchi ≠ tasdiqlovchi)') : '') : t('F2 tasdiqlash ruxsati berilmagan')} onClick={() => void tasdiqlash(selectedAkt)} disabled={savingId != null || !tugmaRuxsat(selectedAkt) || avtoNarxsiz > 0 || tasdiqBlok.length > 0} className="fz-btn fz-btn--primary"><CheckCircle2 />{savingId === selectedAkt.id ? '…' : t(tugmaMatni(selectedAkt) ?? '')}</button>}
                    {tahrirHavolalari(selectedAkt)}
                    {selectedLines.length > 0 && <>
                      <button type="button" data-testid="f2-ekranda-korish" onClick={() => void ekrandaKor(selectedAkt)} disabled={korish?.aktId === selectedAkt.id && korish.xabar == null} className="fz-btn"><Eye />{korish?.aktId === selectedAkt.id && korish.xabar == null ? t('Ko‘rinish tayyorlanmoqda…') : t('Koʻrish')}</button>
                      {korish?.aktId === selectedAkt.id && korish.tayyorlanmoqda && <span role="status" data-testid="f2-korish-tayyorlanmoqda" className="fz-note fz-note--info w-full">{t('Hujjat birinchi marta tayyorlanmoqda — o‘zi ochiladi, bosish shart emas.')}</span>}
{korish?.aktId === selectedAkt.id && korish.xabar != null && <span role="alert" data-testid="f2-korish-xato" className="fz-note fz-note--danger w-full flex-wrap items-center gap-2">
                        <span className="min-w-0 flex-1">{korish.xabar} {t('«Qayta urinish»ni bosing. Takrorlansa, birozdan so‘ng urinib ko‘ring yoki «Murojaat» orqali xabar bering.')}</span>
                        <button type="button" className="fz-btn fz-btn--sm" onClick={() => void ekrandaKor(selectedAkt)}>{t('Qayta urinish')}</button>
                      </span>}
                      <button type="button" onClick={() => void narxBilanChiqar(selectedAkt)} disabled={chiqarilmoqda} className="fz-btn"><Download />{t('Ф-2 Excel')}<TokenNarx kompaniyaId={workspace.companyId ?? joriy?.id} amal="f2_hujjat" /></button>
                      {narxTasdiq?.akt.id === selectedAkt.id && <span className="flex flex-wrap items-center gap-2 rounded-lg border border-accent/60 px-2 py-1 text-[12px] text-text" role="group" aria-label={t('Ф-2 narxi')} data-testid="f2-narx-tasdiq">
                        {narxTasdiq.token != null ? t('Bu Ф-2: {n} token yechiladi; qayta yuklash bepul.', { n: narxTasdiq.token }) : t('Narxni oldindan aniqlab boʻlmadi; token hujjat hajmiga qarab yechiladi.')}
                        <button type="button" className="fz-btn fz-btn--primary" disabled={chiqarilmoqda} onClick={() => { const q = narxTasdiq; setNarxTasdiq(null); void hujjatChiqar(q.akt); }}>{t('Yuklab olish')}</button>
                        <button type="button" className="fz-btn" onClick={() => setNarxTasdiq(null)}>{t('Bekor')}</button>
                      </span>}
          {(workspace.companyId ?? joriy?.id) != null && <F2TayyorBelgi kompaniyaId={(workspace.companyId ?? joriy?.id) as number} aktId={selectedAkt.id} />}
                  {(workspace.companyId ?? joriy?.id) != null && selectedAkt.holat !== 'qoralama' && <RaqamAktQatori kompaniyaId={(workspace.companyId ?? joriy?.id) as number} obyektId={obyektId} aktId={selectedAkt.id} />}
                    </>}
                    {selectedAkt.holat === 'tasdiqlangan' && selectedAkt.oy && <Link to={`/admin/nakopitelniy?obyekt=${obyektId}&davr=${encodeURIComponent(selectedAkt.oy)}&f3=1`} title={t('Fayl yuklamaydi: Nakopitelniy sahifasida shu davr uchun Forma 3 ochiladi')} className="fz-btn"><FileText />{t('Forma 3 ga o‘tish')}</Link>}
                    {!f2YozishYopiq && selectedAkt.lifecycle_status === 'approved' && importAkt?.id === selectedAkt.id && importAkt.import === false && <ZakazchigaYuborish kompaniyaId={workspace.companyId ?? joriy?.id} aktId={selectedAkt.id} />}
                    {!f2YozishYopiq && selectedAkt.oy && <button type="button" data-testid="oyni-topshirish-tugma" className="fz-btn" aria-pressed={topshirish} onClick={() => setTopshirish((v) => !v)}><PackageCheck />{t('Oyni topshirish')}</button>}
                    {mayPrepare && stornoQilinadiAkt(selectedAkt) && <button type="button" data-testid="pereraschet-tugma" className="fz-btn fz-btn--primary" title={t('Eski F2 minus (tepada) + yangi hajmlar faktdan (pastda) — bitta hujjat; fakt o‘zgarmaydi')} onClick={() => setPereraschetOyna({ id: selectedAkt.id, raqam: selectedAkt.raqam, oy: selectedAkt.oy, hujjat_jami: selectedAkt.hujjat_jami })} disabled={savingId != null}><Calculator />{t('Pereraschet')}</button>}
                    {mayPrepare && stornoQilinadiAkt(selectedAkt) && <button type="button" className="fz-btn" title={t('Shu F2 qatorlaridan minus (storno) qoralama yaratadi; asl F2 o‘zgarmaydi')} onClick={() => setStornoOyna({ id: selectedAkt.id, raqam: selectedAkt.raqam, oy: selectedAkt.oy, hujjat_jami: selectedAkt.hujjat_jami })} disabled={savingId != null}><RotateCcw />{t('Storno (minus) F2 yaratish')}</button>}
                    {bekorMumkin(selectedAkt) && <button type="button" className="fz-btn fz-btn--danger" onClick={() => setBekorOyna([bekorAkt(selectedAkt)])} disabled={savingId != null}><Ban />{t('Bekor qilish')}</button>}
                    {selectedAkt.holat === 'qoralama' && !f2YozishYopiq && <ArxivTugma tur="akt" id={selectedAkt.id} nom={`F2 № ${selectedAkt.raqam ?? selectedAkt.id}`} kichik={false} onDone={() => { aktTanla(null); void yuklash(); }} />}
                  </>}
                  ostida={<>
                    {topshirish && !f2YozishYopiq && selectedAkt.oy && (workspace.companyId ?? joriy?.id) != null && <OyniTopshirish key={selectedAkt.id} kompaniyaId={(workspace.companyId ?? joriy?.id) as number} obyektId={obyektId} obyektNom={obyektNom}
                      akt={{ id: selectedAkt.id, raqam: selectedAkt.raqam, oy: selectedAkt.oy, tasdiqlangan: selectedAkt.lifecycle_status === 'approved' }}
                      shaxsiy={rejim === 'shaxsiy'}
                      yuborishMumkin={selectedAkt.lifecycle_status === 'approved' && importAkt?.id === selectedAkt.id && importAkt.import === false} />}
                    {(workspace.companyId ?? joriy?.id) != null && <F2Hujjatlar kompaniyaId={(workspace.companyId ?? joriy?.id) as number} obyektId={obyektId} obyektNom={obyektNom} akt={selectedAkt} />}
                    {importAkt?.id === selectedAkt.id && importAkt.import === 'xato' && selectedAkt.lifecycle_status === 'approved' && <p className="fz-note fz-note--warn"><ShieldAlert />{t('Hujjat manbasi (import yoki tizim) o‘qilmadi — zakazchikka yuborish yashirildi. Sahifani yangilang.')}</p>}
                    {avtoNarxsiz > 0 && <p className="fz-note fz-note--danger" data-testid="avto-narxsiz-ogoh"><ShieldAlert />{t('{n} ta qator narxsiz (avtomatik qoralama) — bunday F2 tasdiqlanmaydi. «Tizimda tahrirlash» orqali narx kiriting yoki qatorni ongli «narxsiz» deb belgilang.', { n: avtoNarxsiz })}{' '}<Link to={`/admin/f2-tayyorlash?obyekt=${obyektId}&akt=${selectedAkt.id}`}>{t('Narx kiritish / narxsiz belgilash')}</Link></p>}
                    {selectedAkt.holat === 'qoralama' && <F2Ogohlar d={f2Ogoh} obyektId={obyektId} />}
                    {selectedAkt.holat === 'qoralama' && tasdiqSabablar.filter((s) => s.kod !== 'avto_narxsiz').map((s) => (
                      <p key={s.kod} className={`fz-note fz-note--${s.daraja === 'blok' ? 'danger' : 'warn'}`} data-testid={`tasdiq-sabab-${s.kod}`}>
                        <ShieldAlert /><span>{s.matn} {s.qadam}
                        {s.qatorIdlar.length > 0 && <> <Link to={`/admin/f2-tayyorlash?obyekt=${obyektId}&akt=${selectedAkt.id}&qator=${s.qatorIdlar[0]}`} className="font-medium underline">{t('Qatorga o‘tish')}</Link></>}</span>
                      </p>
                    ))}
                    {importAkt?.id === selectedAkt.id && importAkt.import === true && <p className="fz-note fz-note--info"><FileText />{t('F2 importdan kiritilgan (o‘tgan davr) — zakazchikka yuborilmaydi. Yangi F2 ni «F2 tayyorlash»da yarating va o‘sha yerdan yuboring.')}</p>}
                    {selectedAkt.holat === 'tasdiqlangan' && <p className="fz-note fz-note--info"><ShieldAlert />{t('Tasdiqlangan davr · tarix muzlatilgan')}</p>}
                    {selectedAkt.holat !== 'qoralama' && summaFarqi(selectedAkt.id) && <p className="fz-note fz-note--warn" data-testid="summa-farq"><ShieldAlert />{summaFarqi(selectedAkt.id)}</p>}
                    {selectedLines.length === 0 && <p className="fz-note fz-note--warn"><ShieldAlert />{t('Bu hujjatda qator tafsiloti yo‘q. Tasdiqlashdan oldin manba va moslashtirishni tekshiring.')}</p>}
                    {selectedAkt.holat === 'qoralama' && !f2YozishYopiq && <>
                      {/* m1: avvalgi matn «tasdiq hajm chegarasini qayta tekshiradi» yolg'on edi — hajm bloklanmaydi (egasi qoidasi). */}
                      <p className="fz-note fz-note--warn"><ShieldAlert />{t('Qoralama hali LRVning tasdiqlangan F2 tarixiga kirmaydi. Tasdiqlash hujjat holati va versiyasini tekshiradi; hajmning qoldiqdan oshishi bloklanmaydi — oshgan qatorlarni tasdiqlashdan oldin o‘zingiz ko‘rib chiqing.')}</p>
                      <div className="fz-panel" style={{ flexDirection: 'row', flexWrap: 'wrap', alignItems: 'flex-end' }}>
                        <label className="min-w-[260px] flex-1 text-xs text-text-dim">{t('Rad etish yoki bekor qilish sababi')}
                          <input aria-label="F2 lifecycle sababi" value={actionReason} onChange={(event) => setActionReason(event.target.value)} placeholder={t('Sababni yozing')} className="mt-1 block w-full" />
                        </label>
                        {/* M5: korporativda rad etish faqat tekshirilgan hujjatda (bitta qadam) — yarim yo'l o'tish yo'q. */}
                        {f2RadRejasi(rejim, statusOf(selectedAkt)) && <button type="button" onClick={() => void holatniOzgartir(selectedAkt, ['rejected'], actionReason)} disabled={savingId != null || !mayApprove} className="fz-btn fz-btn--danger">{t('Rad etish')}</button>}
                        <button type="button" onClick={() => void holatniOzgartir(selectedAkt, ['cancelled'], actionReason)} disabled={savingId != null || !mayCancel} className="fz-btn fz-btn--ghost">{t('Bekor qilish')}</button>
                      </div>
                    </>}
                  </>}
                />
              ) : <div className="fz-note fz-note--info"><FileText />{t('Tafsilotlarni ko‘rish uchun F2 hujjatini tanlang.')}</div>}
            </section>
          </div>
        )}
      </div>
    </Sahifa></>
  );
}

export default F2TarixNative;
