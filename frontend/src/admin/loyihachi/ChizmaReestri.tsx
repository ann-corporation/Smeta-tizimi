/**
 * ChizmaReestri.tsx — /admin/chizmalar. Chizma reyestri obyekt bo'yicha, revizyalar bilan (loyihachi / mualliflik nazorati va pudratchi/texnadzor
 * uchun BITTA komponent — qarshi tomon ko'rinishi shu sahifaning o'zi, nusxa emas).
 *
 * Loyihachi (design.write / design.issue): varaq ochadi → revizya (fayl R2 ga) → izoh va smeta ta'siri → pudratchi/texnadzorga CHIQARADI.
 * Pudratchi/texnadzor: yangi revizyani qabul qiladi yoki tuzatish so'raydi; smeta qatori / АОСР ni revizyaga bog'laydi (eskirsa ogohlantiriladi);
 * loyihachi taklifini smeta o'zgarishiga aylantiradi (PTO). Ruxsat serverda; bu yerda faqat ko'rinish.
 */
import { matnSora } from '../../umumiy/ui/Tasdiq';
import { lazy, Suspense, useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { Paperclip } from 'lucide-react';
import { Link, useLocation } from 'react-router-dom';
import { KompaniyaKerak } from '../../umumiy/kontekst/KompaniyaKerak';
import { useKompaniya } from '../../umumiy/kontekst/KompaniyaKontekst';
import { Sahifa } from '../../umumiy/ui/Sahifa';
import { toast } from '../../umumiy/ui/Toast';
import { sbLoyihaUmumiy } from '../../api/t2-loyiha';
import { hujjatYukla, hujjatYuklabOlishUrl } from '../../api/t2-hujjat-canonical';
import { KorishHavola } from '../../umumiy/koruvchi/useKoruvchi';
import { sbT2ObyektlarOlKomp, type T2Obyekt } from '../../api/supabase';
import { aloqalarOl, zakazchikObyektlarOl, type Aloqa, type ZakazchikObyekt } from '../../api/t2-tomon';
import {
  chizmaBoglash, chizmaQarori, chizmaTaasiriOl, chizmaTakliflariOl, chizmalarOl, revizyaBekor, revizyaTahrir, revizyaYarat, taklifQarori, taklifYoz, toplamSaqla,
  type Boglanish, type RevizyaKorinishi, type Taklif, type ToplamKorinishi, type YozishFn,
} from '../../api/t2-loyihachi';
import { CHIZMA_MARKALARI } from '../../lib/loyihachi/chizma-revizya';
import { KORINISH_NOMI, TAKLIF_TURI_NOMI, TAQDIM_NOMI, joriyRevizyasi, revizyaHolatlari, type ChizmaBosqich } from '../../lib/loyihachi/chizma-yadro';
import { t } from '../../i18n/til';
import { QatorTanlagich, type TanlanganQator } from './QatorTanlagich';
import { KopFaylYuklash } from './KopFaylYuklash';
import { MaydonXato, RoyxatSkeleti, XatoQayta } from '../laboratoriya/holat';
import { ObyektOptionlari } from '../../umumiy/ui/ObyektOptionlari';
import { Bolim } from '../zakazchik/tomon-ui';
import { almashtirganRevizya } from '../../lib/loyihachi/chizma-davom';
import { JavobsizSavollar, LoyihachiIzohiKorinishi, TaasirRoyxati } from './ChizmaDavom';
import { inp, sana, tugma, tugmaAsosiy } from '../zakazchik/tomon-yordam';
import { DiskdanTanlashTugma } from '../../hujjat-maydoni/DiskdanTanlash';
import { Tanlov } from '../../umumiy/ui/Tanlov';
import { hujjatManba } from '../../lib/tanlov/manba';
import { hujjatKodi } from '../../lib/hujjat-katalog/turlar';

import { ChiqarishPaneli, ZanjirIzoh, ruxsatMatni } from './ChizmaRuxsat';
import { HujjatToplami, KomplektFarqi, NakladnoyTugma, TasirKartasi } from './RevizyaTasir';
import { nakladnoyMumkin } from '../../lib/loyihachi/nakladnoy';
import { solishtiriladigan } from '../../lib/loyihachi/revizya-solishtirish';
import { KutilganRevizyalar } from './KutilganRevizyalar';
import { useKutilganRevizyalar } from './kutilgan';
import { useTomonTuri } from '../../qobiq/tomon/TomonIshingiz';
import { faqatBuyurtmachiYokiNazorat } from '../../qobiq/tomon/asbobProfil';
import { buyurtmachiRolimi } from '../../qobiq/tomon/ulashilgan';
import { amalToplam, amaldami } from '../../lib/loyihachi/chizma-ruxsat';

/** Hajm olish asbobi (pdf.js bilan) faqat ochilganda yuklanadi. */
const ChizmaOlchov = lazy(() => import('./ChizmaOlchov'));
const RevizyaSolishtirish = lazy(() => import('./RevizyaSolishtirish'));

const RANG: Record<string, string> = { joriy: 'fz-stamp--ok', eskirgan: 'fz-stamp--warn', ruxsatsiz: 'fz-stamp--draft', bekor: 'fz-stamp--draft' };

/** Fayl(lar)ni R2 ga yuklaydi (kompaniyaning umumiy loyihasi ostida) va birinchi hujjat ID sini qaytaradi. */
async function faylYukla(kompaniyaId: number, file: File, hujjatTuri = 'chizma'): Promise<number | null> {
  const lr = await sbLoyihaUmumiy(kompaniyaId);
  if (!lr.ok || !lr.id) { toast(lr.error || t('Fayl uchun loyiha topilmadi'), 'danger'); return null; }
  const r = await hujjatYukla({ file, kompaniyaId, loyihaId: lr.id, documentType: hujjatKodi(hujjatTuri) ?? 'chizma' });
  if (!r.ok) { toast(r.xato || t('Fayl yuklanmadi'), 'danger'); return null; }
  return r.data.document_id;
}

/* ───────────── Yangi varaq (loyihachi) ───────────── */
function YangiVaraq({ kompaniyaId, aloqalar, borlar, onTayyor }: { kompaniyaId: number; aloqalar: Aloqa[]; borlar: ToplamKorinishi[]; onTayyor: () => void }) {
  const faol = aloqalar.filter((a) => a.holat === 'faol');
  const [aloqaId, setAloqaId] = useState<number | ''>('');
  const [obyektId, setObyektId] = useState<number | ''>('');
  const [bosqich, setBosqich] = useState<ChizmaBosqich>('RD');
  const [marka, setMarka] = useState('');
  const [varaq, setVaraq] = useState('');
  const [nom, setNom] = useState('');
  const [oz, setOz] = useState<T2Obyekt[]>([]);
  const [ochilgan, setOchilgan] = useState<ZakazchikObyekt[]>([]);
  const [band, setBand] = useState(false);
  useEffect(() => {
    void sbT2ObyektlarOlKomp(kompaniyaId).then((r) => setOz((r.ok ? r.qatorlar ?? [] : []) as T2Obyekt[]));
    void zakazchikObyektlarOl(kompaniyaId).then((r) => setOchilgan(r.ok ? r.natija : []));
  }, [kompaniyaId]);
  useEffect(() => { if (aloqaId === '' && faol.length === 1) setAloqaId(faol[0].id); }, [faol, aloqaId]);
  const obyektlar = useMemo(() => [
    ...oz.map((o) => ({ id: o.id, nom: o.nom })),
    ...ochilgan.filter((o) => aloqaId === '' || o.aloqa_id === aloqaId).map((o) => ({ id: o.obyekt_id, nom: `${o.obyekt_nom} (${o.qarshi_nom})` })),
  ], [oz, ochilgan, aloqaId]);
  // Saqlashdan oldin: shu varaq allaqachon ochilganmi (yangi emas, revizya qo'shiladi).
  const bor = borlar.find((x) => x.egasi && x.obyekt_id === obyektId && x.bosqich === bosqich && x.marka.trim().toLowerCase() === marka.trim().toLowerCase() && x.varaq.trim().toLowerCase() === varaq.trim().toLowerCase());
  const saqla = async () => {
    if (aloqaId === '' || obyektId === '') return;
    setBand(true);
    const r = await toplamSaqla(kompaniyaId, { aloqaId, obyektId, bosqich, marka, varaq, nom });
    setBand(false);
    if (!r.ok) { toast(r.error, 'danger'); return; }
    toast(r.natija.qayta ? t('Bu varaq allaqachon bor — yangilandi') : t('Chizma varag‘i ochildi'), 'ok'); setVaraq(''); setNom(''); onTayyor();
  };
  if (!faol.length) return <p className="text-sm text-text-dim">{t('Chizma chiqarish uchun avval pudratchi bilan faol aloqa kerak (Tomonlar aloqasi).')}</p>;
  return (
    <div className="grid gap-2 md:grid-cols-4">
      <label className="text-xs text-text-dim">{t('Pudratchi')}
        <select className={`${inp} mt-1 block w-full`} value={aloqaId} onChange={(e) => setAloqaId(e.target.value ? Number(e.target.value) : '')}>
          <option value="">{t('— tanlang —')}</option>{faol.map((a) => <option key={a.id} value={a.id}>{a.qarshi_nom} ({a.qarshi_rol})</option>)}</select></label>
      <label className="text-xs text-text-dim">{t('Obyekt')}
        <select className={`${inp} mt-1 block w-full`} value={obyektId} onChange={(e) => setObyektId(e.target.value ? Number(e.target.value) : '')}>
          <option value="">{t('— tanlang —')}</option><ObyektOptionlari obyektlar={obyektlar} /></select></label>
      <label className="text-xs text-text-dim">{t('Bosqich')}
        <select className={`${inp} mt-1 block w-full`} value={bosqich} onChange={(e) => setBosqich(e.target.value as ChizmaBosqich)}>
          <option value="RD">{t('RD — ishchi hujjat')}</option><option value="PD">{t('PD — loyiha hujjati')}</option></select></label>
      <label className="text-xs text-text-dim">{t('Marka (КЖ, АР, ОВ…)')}
        <input list="chizma-markalar" className={`${inp} mt-1 block w-full`} value={marka} onChange={(e) => setMarka(e.target.value)} />
        <datalist id="chizma-markalar">{CHIZMA_MARKALARI.map((m) => <option key={m} value={m} />)}</datalist></label>
      <label className="text-xs text-text-dim">{t('Varaq raqami')}<input className={`${inp} mt-1 block w-full`} value={varaq} onChange={(e) => setVaraq(e.target.value)} placeholder="12" /></label>
      <label className="text-xs text-text-dim md:col-span-2">{t('Nomi')}<input className={`${inp} mt-1 block w-full`} value={nom} onChange={(e) => setNom(e.target.value)} /></label>
      <div className="flex items-end"><button type="button" className={tugmaAsosiy} disabled={band || aloqaId === '' || obyektId === '' || !marka.trim() || !varaq.trim()} onClick={() => void saqla()}>{t('Varaq ochish')}</button></div>
      <KopFaylYuklash key={kompaniyaId} kompaniyaId={kompaniyaId} aloqaId={aloqaId} obyektId={obyektId} bosqich={bosqich} borlar={borlar} onTayyor={onTayyor} />
      {bor && <p role="status" className="text-xs text-warn md:col-span-4">{t('Bu varaq allaqachon bor ({varaq}). Yangi varaq ochmang — uni ochib, yangi revizya qo‘shing.', { varaq: `${bor.marka}-${bor.varaq}` })}</p>}
    </div>
  );
}

/* ───────────── Yangi revizya (loyihachi) ───────────── */
function YangiRevizya({ kompaniyaId, toplam, onTayyor }: { kompaniyaId: number; toplam: ToplamKorinishi; onTayyor: () => void }) {
  const [file, setFile] = useState<File | null>(null);
  const [izoh, setIzoh] = useState('');
  const [taasir, setTaasir] = useState('');
  const [band, setBand] = useState(false);
  const [hujjatTuri, setHujjatTuri] = useState('chizma');
  const [faylXato, setFaylXato] = useState('');
  const [kalit, setKalit] = useState(0);   // yaratilgach fayl maydoni tozalanadi (eski nom turib qolmasin)
  const birinchi = toplam.revizyalar.length === 0;
  const tanla = (f: File | null) => { setFile(f); if (f) setFaylXato(''); };
  const yarat = async () => {
    if (!file) { setFaylXato(t('Revizya uchun chizma faylini biriktiring')); return; }
    setFaylXato('');
    setBand(true);
    const docId = await faylYukla(kompaniyaId, file, hujjatTuri);
    if (docId == null) { setBand(false); return; }
    const r = await revizyaYarat(kompaniyaId, { toplamId: toplam.id, documentId: docId, ozgarishIzohi: izoh, taasirIzoh: taasir });
    setBand(false);
    if (!r.ok) {
      if (r.code === 'FAYL_KERAK') { setFaylXato(t('Revizya uchun chizma faylini biriktiring')); return; }
      toast(r.error, 'danger'); return;
    }
    toast(t('Revizya qoralamasi tayyor — endi chiqaring'), 'ok'); setFile(null); setIzoh(''); setTaasir(''); setKalit((x) => x + 1); onTayyor();
  };
  return (
    <div className="space-y-2 rounded border border-border p-2">
      <div className="text-xs font-semibold">{birinchi ? t('Birinchi chiqarish (rev. 0)') : t('Yangi revizya')}</div>
      <input key={kalit} type="file" className="block max-w-full text-xs" aria-label={t('Chizma fayli')} aria-invalid={!!faylXato} onChange={(e) => tanla(e.target.files?.[0] ?? null)} /><DiskdanTanlashTugma onFayllar={(f) => tanla(f[0] ?? null)} />
      <MaydonXato kalit="fayl" matn={faylXato} />
      {file && toplam.revizyalar.some((r) => r.holat !== 'bekor' && r.fayl === file.name) && (
        <p role="status" className="text-xs text-warn">{t('Shu nomdagi fayl oldingi revizyada bor. Eski faylni qayta yuklamayotganingizni tekshiring.')}</p>)}
      <Tanlov manba={hujjatManba(['loyiha', 'ruxsat'])} xotira="chizma-fayl" yorliq={t('Hujjat turi')} qiymat={hujjatTuri} onTanla={(k) => setHujjatTuri(k)} disabled={band} />
      <textarea className={`${inp} block h-14 w-full`} value={izoh} onChange={(e) => setIzoh(e.target.value)} placeholder={birinchi ? t('Izoh (ixtiyoriy)') : t('Nima o‘zgardi? (majburiy)')} />
      <textarea className={`${inp} block h-12 w-full`} value={taasir} onChange={(e) => setTaasir(e.target.value)} placeholder={t('Smetaga ta’siri (ixtiyoriy): qaysi ish qo‘shiladi, almashadi yoki hajmi o‘zgaradi')} />
      <button type="button" className={tugma} disabled={band || (!birinchi && izoh.trim().length < 3)} onClick={() => void yarat()}>{t('Qoralama yaratish')}</button>
    </div>
  );
}

/** Faylsiz qolgan eski qoralamaga fayl qo'shish (izohlar o'zgarishsiz qaytariladi). */
function QoralamaFayli({ kompaniyaId, r, onTayyor }: { kompaniyaId: number; r: RevizyaKorinishi; onTayyor: () => void }) {
  const [band, setBand] = useState(false);
  const biriktir = async (file: File | undefined) => {
    if (!file) return;
    setBand(true);
    const docId = await faylYukla(kompaniyaId, file);
    if (docId == null) { setBand(false); return; }
    const x = await revizyaTahrir(kompaniyaId, { revizyaId: r.id, documentId: docId, ozgarishIzohi: r.ozgarish_izohi ?? undefined, taasirIzoh: r.taasir_izoh ?? undefined });
    setBand(false);
    if (!x.ok) { toast(x.error, 'danger'); return; }
    toast(t('Fayl biriktirildi'), 'ok'); onTayyor();
  };
  return (
    <label className="block">{band ? t('Yuborilmoqda…') : t('Qoralamada fayl yo‘q — faylni biriktiring')}
      <input type="file" className="mt-1 block max-w-full text-xs" disabled={band} onChange={(e) => void biriktir(e.target.files?.[0])} /></label>
  );
}

/* ───────────── Takliflar (smeta o'zgarish takliflari) ───────────── */
function Takliflar({ kompaniyaId, toplam, r, egasi, yangila }: { kompaniyaId: number; toplam: ToplamKorinishi; r: RevizyaKorinishi; egasi: boolean; yangila: () => void }) {
  const [royxat, setRoyxat] = useState<Taklif[] | null>(null);
  const [tur, setTur] = useState<Taklif['tur']>('qoshimcha');
  const [nom, setNom] = useState('');
  const [birlik, setBirlik] = useState('');
  const [hajm, setHajm] = useState('');
  const [izoh, setIzoh] = useState('');
  const [qatorId, setQatorId] = useState<Record<number, TanlanganQator | null>>({});
  const [band, setBand] = useState(false);
  const ol = useCallback(async () => { const x = await chizmaTakliflariOl(kompaniyaId, r.id); if (x.ok) setRoyxat(x.natija.takliflar); else toast(x.error, 'danger'); }, [kompaniyaId, r.id]);
  useEffect(() => { void ol(); }, [ol]);
  const yoz = async () => {
    setBand(true);
    const x = await taklifYoz(kompaniyaId, { revizyaId: r.id, tur, nom, birlik, hajm: hajm.trim() === '' ? null : Number(hajm.replace(',', '.')), izoh });
    setBand(false);
    if (!x.ok) { toast(x.error, 'danger'); return; }
    setNom(''); setBirlik(''); setHajm(''); setIzoh(''); void ol(); yangila();
  };
  const qaror = async (k: Taklif, q: 'ozgarishga' | 'rad') => {
    let sabab = '';
    if (q === 'rad') { sabab = (await matnSora({ matn: 'Rad etish sababi?', majburiy: true, minUzunlik: 3, tasdiqMatni: 'Rad etish', xavfli: true })) ?? ''; if (sabab.trim().length < 3) return; }
    setBand(true);
    const x = await taklifQarori(kompaniyaId, { taklifId: k.id, qaror: q, obyektId: toplam.obyekt_id, qatorId: qatorId[k.id]?.id ?? null, izoh: sabab });
    setBand(false);
    if (!x.ok) { toast(x.error, 'danger'); return; }
    toast(q === 'rad' ? t('Taklif rad etildi') : t('Smeta o‘zgarishi qoralamasi yaratildi — «Smeta va Fakt» da tasdiqlang'), 'ok'); void ol(); yangila();
  };
  if (!royxat) return <p className="text-xs text-text-dim">{t('Yuklanmoqda…')}</p>;
  return (
    <div className="space-y-2">
      {royxat.length === 0 && <p className="text-xs text-text-dim">{t('Smeta o‘zgarish takliflari yo‘q')}</p>}
      <ul className="space-y-1">{royxat.map((k) => (
        <li key={k.id} className="rounded border border-border px-2 py-1 text-xs">
          <b>{t(TAKLIF_TURI_NOMI[k.tur])}</b>: {k.nom}{k.hajm != null ? ` · ${k.hajm} ${k.birlik ?? ''}` : ''}{k.izoh ? ` — ${k.izoh}` : ''}
          <span className="ml-2 rounded bg-surface-2 px-1.5 py-0.5 text-[10px]">{k.holat === 'yangi' ? t('Kutilmoqda') : k.holat === 'ozgarishga' ? t('Smeta o‘zgarishiga aylandi') : t('Rad etildi')}</span>
          {k.pto_izoh && <span className="text-text-dim"> · {k.pto_izoh}</span>}
          {!egasi && k.holat === 'yangi' && (
            <div className="mt-1 flex flex-wrap items-center gap-2">
              {k.tur !== 'qoshimcha' && <QatorTanlagich obyektId={toplam.obyekt_id} tanlangan={qatorId[k.id] ?? null} onTanla={(q) => setQatorId((s) => ({ ...s, [k.id]: q }))} />}
              <button type="button" className={tugmaAsosiy} disabled={band || (k.tur !== 'qoshimcha' && !qatorId[k.id])} onClick={() => void qaror(k, 'ozgarishga')}>{t('Smeta o‘zgarishiga aylantirish')}</button>
              <button type="button" className={tugma} disabled={band} onClick={() => void qaror(k, 'rad')}>{t('Rad etish')}</button>
            </div>)}
        </li>))}</ul>
      {egasi && r.holat !== 'bekor' && (
        <div className="grid gap-2 md:grid-cols-5">
          <select aria-label={t('Taklif turi')} className={inp} value={tur} onChange={(e) => setTur(e.target.value as Taklif['tur'])}>
            {(Object.keys(TAKLIF_TURI_NOMI) as Taklif['tur'][]).map((k) => <option key={k} value={k}>{t(TAKLIF_TURI_NOMI[k])}</option>)}</select>
          <input className={`${inp} md:col-span-2`} placeholder={t('Ish nomi (narxsiz — narxni PTO qo‘yadi)')} value={nom} onChange={(e) => setNom(e.target.value)} />
          <input className={inp} placeholder={t('Hajm')} inputMode="decimal" value={hajm} onChange={(e) => setHajm(e.target.value)} />
          <input className={inp} placeholder={t('Birlik')} value={birlik} onChange={(e) => setBirlik(e.target.value)} />
          <input className={`${inp} md:col-span-4`} placeholder={t('Izoh')} value={izoh} onChange={(e) => setIzoh(e.target.value)} />
          <button type="button" className={tugma} disabled={band || nom.trim().length < 2} onClick={() => void yoz()}>{t('Taklif qo‘shish')}</button>
        </div>)}
    </div>
  );
}

/* ───────────── Bitta revizya qatori ───────────── */
function RevizyaQator({ kompaniyaId, toplam, r, korinish, aloqalar, taklifOch, koruvchi, yangila }: {
  kompaniyaId: number; toplam: ToplamKorinishi; r: RevizyaKorinishi; korinish: string; aloqalar: Aloqa[]; taklifOch: boolean; koruvchi: boolean; yangila: () => void;
}) {
  const [matn, setMatn] = useState('');
  const [band, setBand] = useState(false);
  const [taklifKorinadi, setTaklifKorinadi] = useState(taklifOch);
  const egasi = toplam.egasi;
  const bajar = async (f: YozishFn, xabar: string) => {
    setBand(true); const x = await f(); setBand(false);
    if (!x.ok) { toast(x.error, 'danger'); return; }
    toast(xabar, 'ok'); setMatn(''); yangila();
  };
  // Tasdiqlanmagan revizya amalda emas: «joriy / eskirgan» hisobida qatnashmaydi.
  const almashtirgan = almashtirganRevizya(amalToplam(toplam)).get(r.id) ?? null;
  const kutmoqda = r.holat === 'ruxsat' && !amaldami(r, egasi);
  const qaytgan = kutmoqda && (egasi ? r.zanjir?.holat : r.taqdim_holat) !== 'yuborilgan' && ['tuzatish', 'rad'].includes(String(egasi ? r.zanjir?.holat : r.taqdim_holat));
  const sorov = !egasi && r.ruxsat_kerak === true;
  const ruxsat = !egasi ? r.ishga_ruxsat ?? null : null;
  const { joriy } = useKompaniya();
  const menNom = (joriy as { nom?: string } | null)?.nom ?? null;
  // Almashtirilgan revizya ko'ruvchida ham belgilanadi: eski varaq bo'yicha ish qilinmasin.
  const belgi = almashtirgan != null ? t('ESKIRGAN — amaldagisi rev. {rev}', { rev: almashtirgan }) : ruxsat ? ruxsatMatni(ruxsat) : null;
  // Pudratchi ochgani «ko'rib chiqilmoqda» deb belgilanadi (loyihachi «ko'rdi» ni ko'radi); ruxsati yetmasa jim o'tadi.
  const korildi = () => { if (ruxsat && r.taqdim_id != null && r.taqdim_holat === 'yuborilgan') void chizmaQarori(kompaniyaId, r.taqdim_id, 'korilmoqda'); };
  const savolAloqa = aloqalar.find((a) => a.holat === 'faol' && a.id === toplam.aloqa_id)?.id;
  const qarorKutmoqda = !egasi && r.taqdim_id != null && (r.taqdim_holat === 'yuborilgan' || r.taqdim_holat === 'ko_rilmoqda');
  return (
    <li className={`space-y-2 rounded border border-border p-2 text-xs ${korinish === 'eskirgan' ? 'opacity-60' : ''}`}>
      <div className="flex flex-wrap items-center gap-2">
        <b>rev. {r.revizya}</b>
        {kutmoqda
          ? <span className={`fz-stamp ${qaytgan ? 'fz-stamp--warn' : 'fz-stamp--draft'}`}>{qaytgan ? t('Buyurtmachi qaytardi') : t('Buyurtmachi tasdig‘i kutilmoqda')}</span>
          : <span className={`fz-stamp ${RANG[korinish] ?? ''}`}>{t(KORINISH_NOMI[korinish as keyof typeof KORINISH_NOMI] ?? korinish)}</span>}
        {almashtirgan != null && <span className="text-text-dim">{t('Almashtirilgan: amaldagisi')} rev. {almashtirgan} ({t('arxivda saqlanadi')})</span>}
        {r.taqdim_holat && !kutmoqda && !r.zanjir && <span className="rounded bg-surface-2 px-1.5 py-0.5 text-[10px]">{t(TAQDIM_NOMI[r.taqdim_holat])}</span>}
        {r.ruxsat_vaqti && <span className="text-text-dim">{sana(r.ruxsat_vaqti)}</span>}
        {r.document_id != null && <KorishHavola className="text-accent underline" url={hujjatYuklabOlishUrl(r.document_id)} nom={r.fayl} kalit={`doc:${r.document_id}`} belgi={belgi} onClick={korildi}><Paperclip size={11} className="mr-1 inline" />{r.fayl ?? `#${r.document_id}`}</KorishHavola>}
        {!koruvchi && <button type="button" className="ml-auto text-accent underline" onClick={() => setTaklifKorinadi((v) => !v)}>
          {t('Smeta takliflari')} ({r.taklif_soni}{r.taklif_yangi ? `, ${r.taklif_yangi} ${t('yangi')}` : ''})</button>}
      </div>
      {ruxsat && <p className="font-semibold text-ok">✓ {ruxsatMatni(ruxsat)}</p>}
      {egasi && r.zanjir && r.holat !== 'bekor' && <ZanjirIzoh z={r.zanjir} />}
      {r.ozgarish_izohi && <p className="whitespace-pre-wrap"><b>{t('Nima o‘zgardi')}:</b> {r.ozgarish_izohi}</p>}
      {r.taasir_izoh && <p className="whitespace-pre-wrap"><b>{t('Smetaga ta’siri')}:</b> {r.taasir_izoh}</p>}
      {r.qaror_izoh && <p className="text-text-dim"><b>{t('Qaror izohi')}:</b> {r.qaror_izoh}</p>}

      {egasi && r.holat === 'qoralama' && r.document_id == null && <QoralamaFayli kompaniyaId={kompaniyaId} r={r} onTayyor={yangila} />}
      {egasi && r.holat === 'qoralama' && <ChiqarishPaneli kompaniyaId={kompaniyaId} toplam={toplam} r={r} aloqalar={aloqalar} matn={matn} setMatn={setMatn} band={band} bajar={bajar} />}
      {egasi && r.holat === 'ruxsat' && (
        <div className="flex flex-wrap items-center gap-2">
          <input className={`${inp} w-64`} value={matn} onChange={(e) => setMatn(e.target.value)} placeholder={t('Bekor qilish sababi')} />
          <button type="button" className={tugma} disabled={band || matn.trim().length < 3} onClick={() => void bajar(() => revizyaBekor(kompaniyaId, r.id, matn), t('Revizya bekor qilindi'))}>{t('Revizyani bekor qilish')}</button>
        </div>)}

      {qarorKutmoqda && sorov && (
        <div className="space-y-2 rounded border border-dashed border-border p-2">
          <textarea className={`${inp} block h-12 w-full`} value={matn} onChange={(e) => setMatn(e.target.value)} placeholder={t('Izoh (tuzatishga qaytarish uchun majburiy)')} />
          <div className="grid gap-2 sm:grid-cols-2">
            <button type="button" className="fz-btn fz-btn--primary min-h-12 justify-center text-base" disabled={band} onClick={() => void bajar(() => chizmaQarori(kompaniyaId, r.taqdim_id!, 'qabul', matn), t('Ishga ruxsat berildi'))}>{t('Ishga ruxsat')}</button>
            <button type="button" className="fz-btn min-h-12 justify-center text-base" disabled={band || matn.trim().length < 3} onClick={() => void bajar(() => chizmaQarori(kompaniyaId, r.taqdim_id!, 'tuzatish', matn), t('Tuzatish so‘ralib yuborildi'))}>{t('Tuzatishga qaytarish')}</button>
          </div>
        </div>)}
      {qarorKutmoqda && !sorov && (
        <div className="space-y-2 rounded border border-dashed border-border p-2">
          <textarea className={`${inp} block h-12 w-full`} value={matn} onChange={(e) => setMatn(e.target.value)} placeholder={t('Izoh (tuzatish yoki rad uchun majburiy)')} />
          <div className="flex flex-wrap gap-2">
            <button type="button" className={tugmaAsosiy} disabled={band} onClick={() => void bajar(() => chizmaQarori(kompaniyaId, r.taqdim_id!, 'qabul', matn), t('Revizya qabul qilindi'))}>{t('Qabul qilish')}</button>
            <button type="button" className={tugma} disabled={band || matn.trim().length < 3} onClick={() => void bajar(() => chizmaQarori(kompaniyaId, r.taqdim_id!, 'tuzatish', matn), t('Tuzatish so‘ralib yuborildi'))}>{t('Tuzatish so‘rash')}</button>
            <button type="button" className={tugma} disabled={band || matn.trim().length < 3} onClick={() => void bajar(() => chizmaQarori(kompaniyaId, r.taqdim_id!, 'rad', matn), t('Revizya rad etildi'))}>{t('Rad etish')}</button>
          </div>
        </div>)}
      {!egasi && !sorov && r.holat === 'ruxsat' && (
        <Link className="fz-btn fz-btn--sm self-start" to={`/admin/murojaatlar?yangi=savol&obyekt=${toplam.obyekt_id}${savolAloqa ? `&aloqa=${savolAloqa}` : ''}&sarlavha=${encodeURIComponent(`${toplam.marka}-${toplam.varaq} rev. ${r.revizya}`)}`}>{t('Loyihachiga savol')}</Link>)}
      {r.holat !== 'bekor' && (nakladnoyMumkin(toplam, r) || egasi || r.revizya > 0) && (
        <div className="flex flex-wrap items-start gap-2">
          {nakladnoyMumkin(toplam, r) && <NakladnoyTugma toplam={toplam} r={r} menNom={menNom} />}
          {(egasi || r.revizya > 0) && <TasirKartasi kompaniyaId={kompaniyaId} toplam={toplam} r={r} koruvchi={koruvchi} />}
        </div>)}
      {taklifKorinadi && !koruvchi && <Takliflar kompaniyaId={kompaniyaId} toplam={toplam} r={r} egasi={egasi} yangila={yangila} />}
    </li>
  );
}

/* ───────────── Pudratchi: bog'lanishlar (smeta qatori / АОСР) ───────────── */
function Boglanishlar({ kompaniyaId, toplam, boglanishlar, yangila }: { kompaniyaId: number; toplam: ToplamKorinishi; boglanishlar: Boglanish[]; yangila: () => void }) {
  const joriy = joriyRevizyasi(amalToplam(toplam).revizyalar);
  const [qator, setQator] = useState<TanlanganQator | null>(null);
  const [band, setBand] = useState(false);
  const mening = boglanishlar.filter((b) => b.toplam_id === toplam.id);
  const bajar = async (p: { qatorId?: number | null; aosrId?: number | null; harakat: 'qosh' | 'ochir'; revizya: number }) => {
    setBand(true); const x = await chizmaBoglash(kompaniyaId, { toplamId: toplam.id, revizya: p.revizya, obyektId: toplam.obyekt_id, qatorId: p.qatorId, aosrId: p.aosrId, harakat: p.harakat }); setBand(false);
    if (!x.ok) { toast(x.error, 'danger'); return; }
    setQator(null); yangila();
  };
  return (
    <div className="space-y-1 text-xs">
      <div className="font-semibold">{t('Bu chizmaga tayangan ishlar')}</div>
      {mening.length === 0 && <p className="text-text-dim">{t('Hali bog‘lanmagan. Smeta qatorini shu yerda, АОСР ni «АОСР» sahifasida bog‘lang.')}</p>}
      <ul className="space-y-1">{mening.map((b) => {
        const eskirgan = b.joriy != null && b.ishlatilgan < b.joriy;
        return (
          <li key={b.id} className="flex flex-wrap items-center gap-2 rounded border border-border px-2 py-1">
            <span>{b.qator_id != null ? `${t('Smeta qatori')} #${b.qator_id} ${b.qator_kod ?? ''} ${b.qator_nom ?? ''}` : `АОСР № ${b.aosr_raqam ?? b.aosr_id}`}</span>
            <span className="text-text-dim">rev. {b.ishlatilgan}</span>
            {eskirgan && <span className="fz-stamp fz-stamp--warn">{t('Eskirgan: joriy')} rev. {b.joriy}</span>}
            <span className="basis-full"><LoyihachiIzohiKorinishi toplam={toplam} revizya={b.ishlatilgan} /></span>
            {eskirgan && <button type="button" className={tugma} disabled={band} onClick={() => void bajar({ qatorId: b.qator_id, aosrId: b.aosr_id, harakat: 'qosh', revizya: b.joriy! })}>{t('Joriy revizyaga yangilash')}</button>}
            <button type="button" className={tugma} disabled={band} onClick={() => void bajar({ qatorId: b.qator_id, aosrId: b.aosr_id, harakat: 'ochir', revizya: b.ishlatilgan })}>{t('Olib tashlash')}</button>
          </li>);
      })}</ul>
      {joriy && (
        <div className="flex flex-wrap items-center gap-2">
          <QatorTanlagich obyektId={toplam.obyekt_id} tanlangan={qator} onTanla={setQator} />
          <button type="button" className={tugma} disabled={band || !qator} onClick={() => void bajar({ qatorId: qator!.id, harakat: 'qosh', revizya: joriy.revizya })}>{t('Joriy revizyaga bog‘lash')}</button>
        </div>)}
    </div>
  );
}

/* ───────────── Sahifa ───────────── */
export default function ChizmaReestri() {
  const { joriy } = useKompaniya();
  const kompaniyaId = joriy?.id ?? null;
  const { search } = useLocation();
  const qidiruv = useMemo(() => new URLSearchParams(search), [search]);
  const [toplamlar, setToplamlar] = useState<ToplamKorinishi[] | null>(null);
  const [boglanishlar, setBoglanishlar] = useState<Boglanish[]>([]);
  const [aloqalar, setAloqalar] = useState<Aloqa[]>([]);
  const [aloqaKeldi, setAloqaKeldi] = useState(false);
  const tur = useTomonTuri();
  const [xato, setXato] = useState('');
  const [obyektFiltr, setObyektFiltr] = useState<number | ''>('');
  const [filtr, setFiltr] = useState<string>(qidiruv.get('holat') ?? (qidiruv.get('taklif') ? 'taklif' : ''));
  const [tanlangan, setTanlangan] = useState<number | null>(null);
  const [olchovOchiq, setOlchovOchiq] = useState<number | null>(null);
  const [solishtir, setSolishtir] = useState<{ toplamId: number; yangiId?: number } | null>(null);
  const perm = (joriy as { permissions?: string[] } | null)?.permissions;
  const yozaOladi = perm ? perm.includes('design.write') : ['loyihachi', 'boss', 'admin', 'superadmin'].includes(joriy?.rol ?? '');
  /* Buyurtmachi ko'rinishi: faqat o'qish va o'z qarori. Kompaniya turi bo'yicha; tur belgilanmagan bo'lsa — barcha faol aloqada o'zi buyurtmachi. */
  const faolAloqa = aloqalar.filter((a) => a.holat === 'faol');
  const buyurtmachi = joriy?.rol !== 'loyihachi' && (tur.profil.length > 0
    ? faqatBuyurtmachiYokiNazorat(tur.profil) && tur.profil.some((p) => p.kod === 'buyurtmachi')
    : faolAloqa.length > 0 && faolAloqa.every((a) => buyurtmachiRolimi(a.men_rol)));
  const loyihachi = yozaOladi && !buyurtmachi && aloqaKeldi && !tur.kutilmoqda;

  const yukla = useCallback(async () => {
    if (!kompaniyaId) return;
    const r = await chizmalarOl(kompaniyaId, obyektFiltr === '' ? null : obyektFiltr);
    if (!r.ok) { setXato(r.error); return; }
    setXato(''); setToplamlar(r.natija.toplamlar);
    const b = await chizmaTaasiriOl(kompaniyaId, obyektFiltr === '' ? null : obyektFiltr);
    if (b.ok) setBoglanishlar(b.natija.boglanishlar);
  }, [kompaniyaId, obyektFiltr]);
  useEffect(() => { void yukla(); }, [yukla]);
  // Savol javobidagi «?varaq=КЖ-12» havolasi shu varaqni ochadi (bir marta).
  const varaqHavolasi = useRef(qidiruv.get('varaq'));
  useEffect(() => {
    const x = varaqHavolasi.current ? toplamlar?.find((q) => `${q.marka}-${q.varaq}` === varaqHavolasi.current) : null;
    if (x) { varaqHavolasi.current = null; setTanlangan(x.id); }
  }, [toplamlar]);
  useEffect(() => { setAloqaKeldi(false); if (kompaniyaId) void aloqalarOl(kompaniyaId).then((r) => { setAloqalar(r.ok ? r.natija : []); setAloqaKeldi(true); }); }, [kompaniyaId]);

  /* Tasdiq kutilayotgan revizyalar: buyurtmachi va loyihachiga kerak emas (ularda zanjir bor). */
  const kutilgan = useKutilganRevizyalar(kompaniyaId, obyektFiltr === '' ? null : obyektFiltr, aloqaKeldi && !tur.kutilmoqda && !buyurtmachi && joriy?.rol !== 'loyihachi');

  /* Esc ochiq varaqni yopadi; ustida oyna yoki menyu ochiq bo'lsa, matn yozilayotgan yoki o'lchash ketayotgan bo'lsa — klavish o'shaniki. */
  useEffect(() => {
    if (tanlangan == null) return;
    const yop = (e: KeyboardEvent) => {
      if (e.key !== 'Escape' || e.defaultPrevented || olchovOchiq != null || document.querySelector('[role=dialog], [role=alertdialog], [role=menu], [role=listbox]')) return;
      if (e.target instanceof Element && e.target.closest('input, textarea, select')) return;
      setTanlangan(null);
    };
    document.addEventListener('keydown', yop);
    return () => document.removeEventListener('keydown', yop);
  }, [tanlangan, olchovOchiq]);

  const holatlar = useMemo(() => revizyaHolatlari((toplamlar ?? []).map((x) => amalToplam(x))), [toplamlar]);
  const obyektlar = useMemo(() => {
    const m = new Map<number, string>();
    for (const x of toplamlar ?? []) m.set(x.obyekt_id, x.obyekt_nom ?? `#${x.obyekt_id}`);
    return [...m].map(([id, nom]) => ({ id, nom }));
  }, [toplamlar]);
  const korinadigan = useMemo(() => (toplamlar ?? []).filter((x) => {
    if (filtr === 'qoralama') return x.revizyalar.some((r) => r.holat === 'qoralama');
    if (filtr === 'kelgan') return !x.egasi && x.revizyalar.some((r) => r.taqdim_holat === 'yuborilgan' || (r.ruxsat_kerak && r.taqdim_holat === 'ko_rilmoqda'));
    if (filtr === 'eskirgan') return boglanishlar.some((b) => b.toplam_id === x.id && b.joriy != null && b.ishlatilgan < b.joriy);
    if (filtr === 'taklif') return x.revizyalar.some((r) => r.taklif_yangi > 0);
    return true;
  }), [toplamlar, filtr, boglanishlar]);

  if (!kompaniyaId) return <KompaniyaKerak nima="Chizmalar" />;
  const FILTRLAR: Array<[string, string]> = buyurtmachi ? [['', 'Hammasi'], ['kelgan', 'Yangi kelgan']]
    : [['', 'Hammasi'], ['qoralama', 'Qoralama'], ['kelgan', 'Yangi kelgan'], ['eskirgan', 'Eskirgan chizmaga tayangan'], ['taklif', 'Smeta takliflari']];
  return (
    <Sahifa sarlavha="Chizmalar" tavsif={buyurtmachi ? 'Obyektlaringiz bo‘yicha sizga yuborilgan chizmalar va revizyalar' : 'Obyekt bo‘yicha chizmalar va revizyalar: loyihachi chiqaradi → pudratchi va texnadzor qabul qiladi → smeta va АОСР joriy revizyaga bog‘lanadi'}>
      <div className="space-y-3">
        {loyihachi && <Bolim sarlavha="Yangi chizma varag‘i"><YangiVaraq kompaniyaId={kompaniyaId} aloqalar={aloqalar} borlar={toplamlar ?? []} onTayyor={() => void yukla()} /></Bolim>}
        {!buyurtmachi && aloqaKeldi && !tur.kutilmoqda && <Bolim sarlavha="Javobsiz savollar"><JavobsizSavollar kompaniyaId={kompaniyaId} /></Bolim>}
        <div className="flex flex-wrap items-center gap-2">
          <select aria-label={t('Obyekt')} className={inp} value={obyektFiltr} onChange={(e) => setObyektFiltr(e.target.value ? Number(e.target.value) : '')}>
            <option value="">{t('Barcha obyektlar')}</option><ObyektOptionlari yordamchi obyektlar={obyektlar} /></select>
          <div className="inline-flex flex-wrap overflow-hidden rounded border text-xs">{FILTRLAR.map(([k, nom]) => (
            <button key={k} type="button" onClick={() => setFiltr(k)} className={'px-3 py-1.5 ' + (filtr === k ? 'bg-accent/15 text-accent' : '')}>{t(nom)}</button>))}</div>
        </div>
        {xato && <XatoQayta matn={xato} qayta={() => { setXato(''); void yukla(); }} />}
        {toplamlar == null && !xato && <RoyxatSkeleti />}
        {toplamlar != null && toplamlar.length > 0 && <HujjatToplami kompaniyaId={kompaniyaId} toplamlar={toplamlar} />}
        {loyihachi && toplamlar != null && <KomplektFarqi toplamlar={toplamlar} onOch={(id) => { setFiltr(''); setTanlangan(id); }} onSolishtir={(toplamId, yangiId) => setSolishtir({ toplamId, yangiId })} />}
        <KutilganRevizyalar holat={kutilgan} />
        {toplamlar != null && korinadigan.length === 0 && !(toplamlar.length === 0 && kutilgan.royxat.length > 0) && <p className="text-sm text-text-dim" data-testid="chizma-bosh">{t(buyurtmachi ? 'Sizga hali chizma yuborilmagan. Chizmani loyihachi (yoki pudratchi) yuklab yuboradi; kelganda shu yerda va «Tomonlar hujjatlari»da ko‘rinadi.' : 'Chizma yo‘q')}</p>}
        <div className="space-y-2">{korinadigan.map((x) => {
          const amal = amalToplam(x);
          const joriy2 = joriyRevizyasi(amal.revizyalar);
          const oxirgiRuxsat = !x.egasi ? x.revizyalar.find((q) => q.revizya === joriy2?.revizya)?.ishga_ruxsat : null;
          const sizdan = !x.egasi && x.revizyalar.some((q) => q.ruxsat_kerak && (q.taqdim_holat === 'yuborilgan' || q.taqdim_holat === 'ko_rilmoqda'));
          const ochiq = tanlangan === x.id;
          const kutmoqda = kutilgan.royxat.filter((k) => k.toplam_id === x.id);
          return (
            <Bolim key={x.id} sarlavha={`${x.marka}-${x.varaq} · ${x.bosqich}${x.nom ? ` · ${x.nom}` : ''}`}
              amal={<button type="button" className="text-xs text-accent underline" onClick={() => setTanlangan(ochiq ? null : x.id)}>{ochiq ? t('Yopish') : t('Ochish')}</button>}>
              <div className="text-xs text-text-dim">{x.obyekt_nom}{!x.egasi && x.egasi_nom ? ` · ${x.egasi_nom}` : ''} · {joriy2 ? `${t('Joriy')}: rev. ${joriy2.revizya}` : sizdan ? t('Ishga ruxsatingiz kutilmoqda') : t('Hali chiqarilmagan')}
                {oxirgiRuxsat && <span className="ml-2 font-semibold text-ok">✓ {ruxsatMatni(oxirgiRuxsat)}</span>}
                {kutmoqda.map((k) => <span key={k.revizya} className="fz-stamp fz-stamp--draft ml-2">rev. {k.revizya}: {t('Buyurtmachi tasdig‘i kutilmoqda')}</span>)}</div>
              {ochiq && (
                <div className="mt-2 space-y-2">
                  {solishtiriladigan(x).length > 1 && <button type="button" className={tugma} onClick={() => setSolishtir({ toplamId: x.id })}>{t('Revizyalarni solishtirish')}</button>}
                  <ul className="space-y-2">{x.revizyalar.map((r) => (
                    <RevizyaQator key={r.id} kompaniyaId={kompaniyaId} toplam={x} r={r} korinish={holatlar.get(r.id) ?? 'ruxsatsiz'} aloqalar={aloqalar} taklifOch={filtr === 'taklif'} koruvchi={buyurtmachi} yangila={() => void yukla()} />))}</ul>
                  {!buyurtmachi && <TaasirRoyxati kompaniyaId={kompaniyaId} toplam={amal} boglanishlar={boglanishlar} />}
                  {!buyurtmachi && x.revizyalar.some((r) => r.holat !== 'bekor') && (olchovOchiq === x.id
                    ? <Suspense fallback={<p className="text-xs text-text-dim">{t('Yuklanmoqda…')}</p>}><ChizmaOlchov kompaniyaId={kompaniyaId} toplam={x} onYop={() => setOlchovOchiq(null)} /></Suspense>
                    : <button type="button" className={tugma} onClick={() => setOlchovOchiq(x.id)}>{t('Hajm olish (o‘lchash)')}</button>)}
                  {x.egasi && loyihachi && <YangiRevizya kompaniyaId={kompaniyaId} toplam={x} onTayyor={() => void yukla()} />}
                  {!buyurtmachi && !x.egasi && !(sizdan && !joriy2) && <Boglanishlar kompaniyaId={kompaniyaId} toplam={x} boglanishlar={boglanishlar} yangila={() => void yukla()} />}
                </div>)}
            </Bolim>);
        })}</div>
        {solishtir && toplamlar?.some((x) => x.id === solishtir.toplamId) && (
          <Suspense fallback={null}><RevizyaSolishtirish toplam={toplamlar.find((x) => x.id === solishtir.toplamId)!} toplamlar={toplamlar} yangiId={solishtir.yangiId} onYop={() => setSolishtir(null)} /></Suspense>)}
      </div>
    </Sahifa>
  );
}
