import { useState, useEffect, useMemo, useRef } from 'react';
import { Link } from 'react-router-dom';
import { Box, ArrowDownToLine, ArrowUpFromLine, ClipboardCheck, QrCode, Building2, History, Layers, FileSpreadsheet, Plus, Warehouse, Wrench } from 'lucide-react';
import { useKompaniya } from './KompaniyaTanlov';
import { FmtN } from '../lib/format';
import { toast } from '../umumiy/ui/Toast';
import { t } from '../i18n/til';
import { Sahifa } from '../umumiy/ui/Sahifa';
import { sbT2ObyektlarOl, sbSkladQoldiqKompaniyaOl, type T2Obyekt, type T2SkladQoldiq } from '../api/supabase';
import { sbSkladlarOl, sbSkladYarat, type SkladMustaqil } from '../api/t2-resurs';
import { sbSkladKonsolidatsiyaOl, type SkladKonsolidatsiya } from '../api/t2-sklad-konsolidatsiya';
import { obyektUlushlari, skladXulosa } from '../lib/kompaniya-ops-korinish';
import { OpsBoshQator, OpsKpi, OpsKpiQator, OpsQidiruv, OpsTablar } from '../components/kompaniya-ops/OpsUi';
import { PrixodKitobPreview } from '../components/ombor/PrixodKitobPreview';
import { SKLAD_HAMMASI, aniqSklad, boshSkladTanlovi, berdimBoshObyekti, obyektFiltri, obyektlarBoyicha, type SkladTanlovi } from '../lib/ombor-kunlik/sklad-birinchi';
import { KirimKunlikJurnal } from '../components/ombor/KirimKunlikJurnal';
import { OmborTanlov } from '../components/ombor/OmborTanlov';
import { OmborIshJoyi } from '../components/ombor/OmborIshJoyi';
import { MarkaziyBerdimForm } from '../components/ombor/MarkaziyBerdimForm';
import { OmborHisobotPaneli } from '../components/ombor/OmborHisobot';
import { ObyektKochirish } from '../components/ombor/ObyektKochirish';
import { OmborKirimJadval, OmborQoldiqJadval } from '../components/ombor/OmborKirimJadval';
import { OmborAsbob } from '../components/ombor/OmborAsbob';
import { OmborOxirgiHarakat } from '../components/ombor/OmborOxirgiHarakat';
import { kirimRuxsat } from '../lib/ombor-prixod/yozish';
import { asbobYozadi } from '../lib/ombor-asbob/model';
import { ObyektOptionlari } from '../umumiy/ui/ObyektOptionlari';
import { useSahifaKontekst } from '../lib/jarvis/useSahifaKontekst';
import { sahifaHolati } from '../lib/jarvis/sahifa-kontekst';

/** Egasi (KOORDINATSIYA 2026-10-28): «Navoiy park.xlsx» → «Приход» shu omborda ko'rinsin. Avtomatik yaratilmaydi — tugma bilan. */
export const NAVOIY_SKLAD_NOMI = "NEW TIMES BUILDINGS MCHJ — Navoiy bog' skladi";
const NAVOIY_KOMPANIYA_ID = 123;

/** Server vaqt belgisi (ISO) → «18.11.2026 17:15»; bo'sh/yaroqsiz → «—» yoki asl matn. */
function vaqtKorinishi(v: string | null | undefined): string {
  if (!v) return '—';
  const d = new Date(v);
  if (Number.isNaN(d.getTime())) return v;
  const p = (n: number) => String(n).padStart(2, '0');
  return `${p(d.getDate())}.${p(d.getMonth() + 1)}.${d.getFullYear()} ${p(d.getHours())}:${p(d.getMinutes())}`;
}

/**
 * Ombor (sklad) — qoldiq va kirim/chiqim yozuvi (egasi 2026-10-25: Firuza ko'rinishi).
 * Jamlangan ombor: har material bo'yicha jami qoldiq va uning obyektlar orasida taqsimoti (chiziq).
 * Obyekt qoldiqlari: manfiy qoldiq (kirim kiritilmagan chiqim) qizil bilan aniq belgilanadi.
 */
type Tab = 'omborchi' | 'ombor-kirim' | 'ombor-qoldiq' | 'qoldiq' | 'kirim' | 'm29' | 'konsolidatsiya' | 'asbob';
const OBYEKT_RANGLARI = ['var(--kat-chel)', 'var(--kat-mat)', 'var(--kat-mash)', 'var(--kat-ob)', 'var(--accent)', 'var(--info)'];

export default function TestSklad() {
  const { joriy } = useKompaniya();
  const aktKomp = joriy?.id ?? 0;
  const kompaniyaRef = useRef(aktKomp); kompaniyaRef.current = aktKomp;
  const obyektRef = useRef<number | null>(null);

  const [activeTab, setActiveTab] = useState<Tab>('omborchi');
  const ruxsat = kirimRuxsat(joriy?.permissions);
  const [excelOchiq, setExcelOchiq] = useState(false);
  const [berdimOchiq, setBerdimOchiq] = useState(false);
  const [kirimYangilash, setKirimYangilash] = useState(0);
  const [skladYaratilmoqda, setSkladYaratilmoqda] = useState(false);
  const [kirimSorovi, setKirimSorovi] = useState(0);
  const [yangiSkladNomi, setYangiSkladNomi] = useState('');

  const [obyektlar, setObyektlar] = useState<T2Obyekt[]>([]);
  const [obyektId, setObyektId] = useState<number | null>(null);
  obyektRef.current = obyektId;
  const [obyektlarYuklanmoqda, setObyektlarYuklanmoqda] = useState(false);
  const [harakatYangilash, setHarakatYangilash] = useState(0);
  const [skladQoldiq, setSkladQoldiq] = useState<T2SkladQoldiq[]>([]);
  const [yuklanmoqda, setYuklanmoqda] = useState(false);
  const [searchTerm, setSearchTerm] = useState('');

  const [markaziySkladlar, setMarkaziySkladlar] = useState<SkladMustaqil[]>([]);
  const [markaziyId, setMarkaziyId] = useState<number | null>(null);
  /** Omborlar ro'yxati serverdan kelganmi: kelmaguncha «ombor yo'q» / «yaratish» ko'rsatilmaydi (dublikat ombor xavfi). */
  const [skladlarYuklandi, setSkladlarYuklandi] = useState(false);
  const [konsQoldiqlar, setKonsQoldiqlar] = useState<SkladKonsolidatsiya[]>([]);

  useEffect(() => {
    let active = true;
    const kompaniya = aktKomp;
    // Boshqa kompaniyaning obyekti/qoldig'i yangi kompaniyada ko'rinib qolmasin.
    setObyektlar([]); setObyektId(null); setSkladQoldiq([]); setObyektlarYuklanmoqda(kompaniya > 0);
    if (!kompaniya) return () => { active = false; };
    void sbT2ObyektlarOl(kompaniya).then((r) => {
      if (!active || kompaniyaRef.current !== kompaniya) return;
      const qatorlar = r.ok && r.qatorlar ? r.qatorlar.filter((o) => o.kompaniya_id === kompaniya) : [];
      setObyektlar(qatorlar);
      // Jimgina «birinchi obyekt» tanlanmaydi: obyekt filtri faqat «Obyekt qoldiqlari»da, standart — barcha obyektlar.
      setObyektlarYuklanmoqda(false);
    }).catch(() => { if (active && kompaniyaRef.current === kompaniya) setObyektlarYuklanmoqda(false); });
    skladlarniYukla();
    return () => { active = false; };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [aktKomp]);

  const tanlanganObyekt = obyektlar.find((o) => o.id === obyektId && o.kompaniya_id === aktKomp) ?? null;

  function skladlarniYukla(tanla?: string) {
    void sbSkladlarOl(aktKomp).then((r) => {
      if (r.ok && r.qatorlar) {
        setMarkaziySkladlar(r.qatorlar);
        setSkladlarYuklandi(true);
        const nomli = tanla ? r.qatorlar.find((s) => s.nomi === tanla) : undefined;
        if (nomli) setMarkaziyId(nomli.id);
        else {
          // Jimgina «birinchi ombor» yo'q: bitta ombor bo'lsa o'sha, aks holda «Barcha omborlar» (null).
          const t0 = boshSkladTanlovi(r.qatorlar, markaziyId ?? SKLAD_HAMMASI);
          setMarkaziyId(typeof t0 === 'number' ? t0 : null);
        }
      }
    });
  }

  const navoiySkladYoq = skladlarYuklandi && aktKomp === NAVOIY_KOMPANIYA_ID && !markaziySkladlar.some((s) => s.nomi === NAVOIY_SKLAD_NOMI);
  const navoiySkladYarat = async () => {
    setSkladYaratilmoqda(true);
    const r = await sbSkladYarat({ kompaniyaId: aktKomp, nomi: NAVOIY_SKLAD_NOMI });
    setSkladYaratilmoqda(false);
    if (r.ok) { toast(t('Ombor yaratildi.'), 'ok'); skladlarniYukla(NAVOIY_SKLAD_NOMI); }
    else toast(t('Xato yuz berdi: {x}', { x: r.error ?? '' }), 'danger');
  };
  /** Umumiy «Ombor yaratish»: server ruxsatni o'zi tekshiradi (mind-xarita ham shu amalni ishlatadi). */
  const skladYarat = async () => {
    const nomi = yangiSkladNomi.trim();
    if (!nomi || skladYaratilmoqda) return;
    setSkladYaratilmoqda(true);
    const r = await sbSkladYarat({ kompaniyaId: aktKomp, nomi });
    setSkladYaratilmoqda(false);
    if (r.ok) { toast(t('Ombor yaratildi.'), 'ok'); setYangiSkladNomi(''); skladlarniYukla(nomi); }
    else toast(t('Xato yuz berdi: {x}', { x: r.error ?? '' }), 'danger');
  };
  const skladTanlovi: SkladTanlovi =markaziyId ?? SKLAD_HAMMASI;
  const tanlanganSklad = aniqSklad(markaziySkladlar, skladTanlovi);

  useEffect(() => {
    if (activeTab === 'konsolidatsiya' && markaziyId) {
      setYuklanmoqda(true);
      void sbSkladKonsolidatsiyaOl(markaziyId).then((r) => {
        if (r.ok && r.qatorlar) setKonsQoldiqlar(r.qatorlar as SkladKonsolidatsiya[]);
        setYuklanmoqda(false);
      });
    }
  }, [activeTab, markaziyId]);

  useEffect(() => {
    let active = true;
    const company = aktKomp;
    setSkladQoldiq([]);
    if (company <= 0) { setYuklanmoqda(false); return () => { active = false; }; }
    setYuklanmoqda(true);
    // Obyektlarga berilgan pozitsiyalar — butun kompaniya bo'yicha; obyekt filtri pastda (standart: barcha obyektlar).
    void sbSkladQoldiqKompaniyaOl(company).then((r) => {
      if (!active || kompaniyaRef.current !== company) return;
      setYuklanmoqda(false);
      setSkladQoldiq(r.ok && r.qatorlar ? r.qatorlar.filter((q) => q.kompaniya_id === company) : []);
    });
    return () => { active = false; };
  }, [aktKomp, harakatYangilash]);

  const obyektNomlari = useMemo(() => new Map(obyektlar.map((o) => [o.id, o.nom] as const)), [obyektlar]);
  const korinadiganQoldiq = useMemo(() => obyektFiltri(skladQoldiq, obyektId), [skladQoldiq, obyektId]);
  const sarfObyektlar = useMemo(() => obyektlarBoyicha(skladQoldiq, obyektNomlari), [skladQoldiq, obyektNomlari]);
  const filteredQoldiq = korinadiganQoldiq.filter((item) => item.nomi.toLowerCase().includes(searchTerm.toLowerCase()));
  const xulosa = useMemo(() => skladXulosa(korinadiganQoldiq), [korinadiganQoldiq]);
  const obyektSelect = <label className="inline-flex items-center gap-1.5 text-[12px] text-text-dim">
    <Building2 size={15} className="text-text-mute" aria-hidden="true" />
    <select aria-label={t('Obyekt')} value={obyektId ?? ''} disabled={!aktKomp || obyektlarYuklanmoqda} onChange={(e) => setObyektId(e.target.value ? Number(e.target.value) : null)} className="min-h-[48px]">
      <option value="">{t('Barcha obyektlar')}</option>
      <ObyektOptionlari yordamchi obyektlar={obyektlar} kompaniyaId={aktKomp || null} />
    </select>
  </label>;
  const obyektRangi = useMemo(() => {
    const m = new Map<number, string>();
    for (const k of konsQoldiqlar) for (const o of k.obyektlar_boyicha ?? []) if (!m.has(o.obyekt_id)) m.set(o.obyekt_id, OBYEKT_RANGLARI[m.size % OBYEKT_RANGLARI.length]);
    return m;
  }, [konsQoldiqlar]);
  /** KELDI: kirim har doim omborga (obyektga emas) — omborchi bo'limi tanlangan omborda ochiladi. */
  const kirimOch = () => { if (tanlanganSklad) { setActiveTab('omborchi'); setExcelOchiq(false); setKirimSorovi((x) => x + 1); } };
  /** BERDIM: ombordan obyektga — obyekt formada majburiy, oldindan tanlanmaydi. */
  const chiqimOch = () => { if (tanlanganSklad) { setActiveTab('omborchi'); setBerdimOchiq(true); } };
  /* AI sahifa konteksti (Ta'minot va sklad -> sklad): bo'lim, ombor va obyekt filtri; «manfiy / tugagan qoldiq bor» belgilari. */
  useSahifaKontekst(sahifaHolati({ kalit: 'logistika', kompaniyaId: aktKomp,
    tanlangan: obyektId != null ? { tur: 'obyekt', idlar: [obyektId] } : null,
    filtr: { bolim: 'sklad', tab: activeTab, ombor_tanlangan: tanlanganSklad != null, qidiruv: searchTerm },
    belgilar: { manfiy_qoldiq: xulosa.manfiy > 0, kam_qoldiq: xulosa.nol > 0 } }));

  return (
    <Sahifa
      sarlavha="Ombor (sklad): qoldiq va harakatlar"
      telefondaYaxlit
      tavsif="Kirim — omborga keldi, chiqim — obyektga sarflandi. Qoldiq = kirim − chiqim; manfiy qoldiq — kirim kiritilmagan."
      amallar={<>
        <label className="inline-flex items-center gap-1.5 text-[12px] text-text-dim">
          <Warehouse size={15} className="text-text-mute" aria-hidden="true" />
          <OmborTanlov label={t('Ombor')} value={markaziyId ? String(markaziyId) : SKLAD_HAMMASI}
            options={[{ value: SKLAD_HAMMASI, label: t('Barcha omborlar') }, ...markaziySkladlar.map((s) => ({ value: String(s.id), label: s.nomi }))]}
            onChange={(v) => { setMarkaziyId(v === SKLAD_HAMMASI ? null : Number(v)); setExcelOchiq(false); }} />
        </label>
        <button type="button" disabled={!tanlanganSklad || !ruxsat.yozish} title={tanlanganSklad ? undefined : t('Avval omborni tanlang.')} onClick={chiqimOch} className="fz-btn min-h-[48px] disabled:opacity-50"><ArrowUpFromLine /> {t('BERDIM — ombordan obyektga')}</button>
        <button type="button" disabled={!tanlanganSklad || !ruxsat.yozish} title={tanlanganSklad ? undefined : t('Avval omborni tanlang.')} onClick={kirimOch} className="fz-btn fz-btn--primary min-h-[48px] disabled:opacity-50"><ArrowDownToLine /> {t('KELDI — omborga kirim')}</button>
      </>}
    >
      <div className="flex flex-col gap-3">
        <OpsKpiQator yorliq={t('Ombor ko‘rsatkichlari')}>
          <OpsKpi nom={t('Obyektlarga berilgan pozitsiyalar')} qiymat={xulosa.pozitsiya} />
          <OpsKpi nom={t('Manfiy qoldiq')} rang="var(--danger)" qiymat={<span className={xulosa.manfiy ? 'text-danger' : ''}>{xulosa.manfiy}</span>} ost={t('chiqim bor, kirim yo‘q — tekshiring')} />
          <OpsKpi nom={t('Tugagan (0)')} rang="var(--warn)" qiymat={xulosa.nol} />
          <OpsKpi nom={t('Obyektlarda oxirgi harakat')} qiymat={<span className="text-[15px]">{vaqtKorinishi(xulosa.oxirgi)}</span>} ost={t('ombor kirim-chiqimi bunga kirmaydi')} />
          {tanlanganSklad && ruxsat.korish && <OmborOxirgiHarakat key={aktKomp + ':' + tanlanganSklad.id} kompaniyaId={aktKomp} skladId={tanlanganSklad.id} yangilash={kirimYangilash} />}
        </OpsKpiQator>

        <OpsTablar<Tab> yorliq={t('Ombor bo‘limlari')} joriy={activeTab} onTanla={setActiveTab} tablar={[
          { id: 'omborchi', nom: t('Omborchi'), ikon: <Warehouse /> },
          { id: 'ombor-kirim', nom: t('Kirim'), ikon: <ArrowDownToLine /> },
          { id: 'ombor-qoldiq', nom: t('Hujjat/Excel qoldig‘i'), ikon: <Warehouse /> },
          { id: 'konsolidatsiya', nom: t('Jamlangan ombor'), ikon: <Layers /> },
          { id: 'qoldiq', nom: t('Obyekt qoldiqlari'), ikon: <Box />, soni: skladQoldiq.length },
          { id: 'kirim', nom: t('Harakatlar tarixi'), ikon: <History /> },
          { id: 'asbob', nom: t('Asboblar'), ikon: <Wrench /> },
          { id: 'm29', nom: t('M-29 hisobot'), ikon: <ClipboardCheck /> },
        ]} />

        {(activeTab === 'omborchi' || activeTab === 'ombor-kirim' || activeTab === 'ombor-qoldiq') && (
          <div className="flex flex-col gap-3">
            <div className="flex flex-col gap-2 sm:flex-row sm:items-end">
              {navoiySkladYoq && ruxsat.yozish && <button type="button" className="fz-btn min-h-[48px] justify-center" disabled={skladYaratilmoqda} onClick={() => void navoiySkladYarat()}>
                <Plus size={16} aria-hidden="true" />{t('«{nom}» omborini yaratish', { nom: NAVOIY_SKLAD_NOMI })}</button>}
              {activeTab === 'ombor-kirim' && tanlanganSklad && ruxsat.yozish && <button type="button" className={`fz-btn ${excelOchiq ? '' : 'fz-btn--primary'} min-h-[56px] justify-center text-[15px] font-semibold`}
                aria-expanded={excelOchiq} onClick={() => setExcelOchiq((v) => !v)}>
                <FileSpreadsheet size={18} aria-hidden="true" />{excelOchiq ? t('Yuklashni yopish') : t('Excel’dan yuklash')}</button>}
              {tanlanganSklad && ruxsat.yozish && <button type="button" className="fz-btn min-h-[56px] justify-center text-[15px] font-semibold" disabled={obyektlar.length === 0}
                onClick={() => setBerdimOchiq(true)}><ArrowUpFromLine size={18} aria-hidden="true" />{t('Berdim → obyekt')}</button>}
            </div>
            {!ruxsat.korish && <p className="m-0 text-[12px] text-warn">{t('Omborni ko‘rish uchun «Hujjatlarni ko‘rish» huquqi kerak.')}</p>}
            {!tanlanganSklad && <div className="rounded-md border border-dashed border-[var(--border-strong)] px-4 py-8 text-center text-[13px] text-text-mute">
              {!skladlarYuklandi ? t('Yuklanmoqda...') : markaziySkladlar.length ? t('Yuqoridan omborni tanlang — kirim va chiqim aniq omborda yoziladi.') : t('Bu kompaniyada hali ombor yo‘q.')}</div>}
            {skladlarYuklandi && ruxsat.yozish && <details className="text-[13px]" data-testid="obyekt-ombori">
              <summary className="min-h-[40px] cursor-pointer py-2 text-text-dim">{t('Obyektga ombor kerakmi? Yangi ombor')}</summary>
              <p className="m-0 text-text-dim">{t('Alohida obyekt ombori shart emas: materialni kompaniya omboriga «Kirim» qiling, keyin «Berdim → obyekt» bilan obyektga bering.')}{' '}
                {t('Omborni obyektga bog‘lash mind-xaritada: ombordan obyektga chiziq torting.')}{' '}
                <Link to="/admin/mindmap" className="font-semibold underline">{t('Mind-xaritani ochish')}</Link></p>
              <form className="mt-2 flex flex-col gap-2 sm:flex-row" onSubmit={(e) => { e.preventDefault(); void skladYarat(); }}>
                <input aria-label={t('Yangi ombor nomi')} placeholder={t('Yangi ombor nomi')} maxLength={200} value={yangiSkladNomi} onChange={(e) => setYangiSkladNomi(e.target.value)}
                  className="min-h-[48px] min-w-0 flex-1 rounded-md border border-[var(--border-strong)] bg-bg px-3 text-[14px] text-text" />
                <button type="submit" className="fz-btn min-h-[48px] justify-center" disabled={!yangiSkladNomi.trim() || skladYaratilmoqda}><Plus size={16} aria-hidden="true" />{t('Ombor yaratish')}</button>
              </form>
            </details>}
            {tanlanganSklad && activeTab === 'ombor-kirim' && excelOchiq&& ruxsat.yozish && <PrixodKitobPreview kompaniyaId={aktKomp} skladId={tanlanganSklad.id}
              skladNomi={tanlanganSklad.nomi} yozishMumkin={ruxsat.yozish} onYozildi={() => setKirimYangilash((n) => n + 1)} />}
            {tanlanganSklad && ruxsat.korish && activeTab === 'omborchi' && <OmborIshJoyi key={aktKomp + ':' + tanlanganSklad.id} kompaniyaId={aktKomp} skladId={tanlanganSklad.id} skladNomi={tanlanganSklad.nomi} yozishMumkin={ruxsat.yozish} kirimSorovi={kirimSorovi} onOzgardi={() => setKirimYangilash((n) => n + 1)} />}
            {tanlanganSklad && ruxsat.korish && activeTab === 'ombor-kirim' && <OmborKirimJadval kompaniyaId={aktKomp} skladId={tanlanganSklad.id} yozishMumkin={ruxsat.yozish} yangilash={kirimYangilash} />}
            {tanlanganSklad && berdimOchiq && ruxsat.yozish && <MarkaziyBerdimForm key={`${aktKomp}:${tanlanganSklad.id}`} kompaniyaId={aktKomp} skladId={tanlanganSklad.id}
              skladNomi={tanlanganSklad.nomi} obyektlar={obyektlar} boshObyektId={berdimBoshObyekti()} onYop={() => setBerdimOchiq(false)}
              onYozildi={() => { setBerdimOchiq(false); setKirimYangilash((n) => n + 1); setHarakatYangilash((n) => n + 1); toast(t('Obyektga berildi — obyekt qoldigʻiga tushdi.'), 'ok'); }} />}
            {tanlanganSklad && ruxsat.korish && activeTab === 'ombor-qoldiq' && <OmborQoldiqJadval kompaniyaId={aktKomp} skladId={tanlanganSklad.id} yangilash={kirimYangilash} />}
          </div>
        )}

        {activeTab === 'asbob' && !ruxsat.korish && <p className="m-0 text-[12px] text-warn">{t('Omborni ko‘rish uchun «Hujjatlarni ko‘rish» huquqi kerak.')}</p>}
        {activeTab === 'asbob' && ruxsat.korish && !tanlanganSklad && <p className="m-0 text-[13px] text-text-mute">{skladlarYuklandi ? t('Yuqoridan omborni tanlang.') : t('Yuklanmoqda...')}</p>}
        {activeTab === 'asbob' && ruxsat.korish && tanlanganSklad && <OmborAsbob key={aktKomp + ':' + tanlanganSklad.id} kompaniyaId={aktKomp} kompaniyaNomi={joriy?.nom} skladId={tanlanganSklad.id} skladNomi={tanlanganSklad.nomi}
          skladlar={markaziySkladlar.map((s) => ({ id: s.id, nom: s.nomi }))} obyektlar={obyektlar} yozishMumkin={asbobYozadi(joriy?.permissions)} />}

        {activeTab === 'konsolidatsiya' && (
          <div className="flex flex-col gap-3">
            {!markaziyId && <p className="m-0 text-[13px] text-text-mute">{t('Yuqoridan omborni tanlang.')}</p>}
            {!markaziyId ? null : yuklanmoqda ?<div className="skel h-40 rounded-xl" /> : (
              <div className="fz-table-wrap">
                <table className="fz-table">
                  <thead>
                    <tr>
                      <th>{t('Material')}</th>
                      <th className="fz-c-num">{t('Jami qoldiq')}</th>
                      <th style={{ width: '45%' }}>{t('Obyektlar bo‘yicha taqsimot')}</th>
                    </tr>
                  </thead>
                  <tbody>
                    {konsQoldiqlar.length === 0 && <OpsBoshQator ustun={3} matn={t('Ushbu markaziy sklad va unga bog‘langan obyektlarda qoldiq yo‘q.')} />}
                    {konsQoldiqlar.map((kq, i) => {
                      const ul = obyektUlushlari(kq.obyektlar_boyicha ?? []);
                      return (
                        <tr key={i}>
                          <td className="font-medium text-text">{kq.material_nomi}</td>
                          <td className={`fz-c-num font-semibold ${kq.jami_qoldiq < 0 ? 'text-danger' : ''}`} data-ai-korsatkich="qoldiq" data-ai-nom="Markaziy ombor qoldig‘i"><FmtN val={kq.jami_qoldiq} /> <span className="text-[11px] font-normal text-text-mute">{kq.birligi}</span></td>
                          <td>
                            <div className="fz-split mb-1.5" role="img" aria-label={ul.map((o) => `${o.obyekt_nom}: ${o.qoldiq}`).join(', ')}>
                              {ul.filter((o) => o.ulush > 0).map((o) => <i key={o.obyekt_id} style={{ background: obyektRangi.get(o.obyekt_id), flexGrow: o.ulush }} title={`${o.obyekt_nom}: ${o.qoldiq}`} />)}
                            </div>
                            <div className="flex flex-wrap gap-x-3 gap-y-0.5 text-[11.5px]">
                              {ul.map((o) => (
                                <span key={o.obyekt_id} className="inline-flex items-center gap-1">
                                  <i className="inline-block h-2 w-2 rounded-sm" style={{ background: obyektRangi.get(o.obyekt_id) }} />
                                  <span className="max-w-[140px] truncate text-text-dim">{o.obyekt_nom}</span>
                                  <b className={`tabular-nums ${o.manfiy ? 'text-danger' : 'text-text'}`}><FmtN val={o.qoldiq} /></b>
                                </span>
                              ))}
                            </div>
                          </td>
                        </tr>
                      );
                    })}
                  </tbody>
                </table>
              </div>
            )}
          </div>
        )}

        {activeTab === 'qoldiq' && (
          <div className="flex flex-col gap-2">
            <p className="m-0 text-[12px] text-text-dim">{t('Bu yerda omborda emas — obyektlarga berilgan (sarflangan) materiallar. Standart: barcha obyektlar.')}</p>
            {sarfObyektlar.length > 0 && <p className="m-0 text-[12px] text-text-mute">{sarfObyektlar.map((o) => `${o.nom}: ${o.pozitsiya}`).join(' · ')}</p>}
            {aktKomp > 0 && ruxsat.korish && <ObyektKochirish kompaniyaId={aktKomp} obyektlar={obyektlar} qoldiqlar={skladQoldiq} boshObyektId={obyektId} yozish={ruxsat.yozish} onOzgardi={() => setHarakatYangilash((n) => n + 1)} />}
            <div className="flex flex-wrap items-center gap-2">{obyektSelect}</div>
            <OpsQidiruv qiymat={searchTerm} onChange={setSearchTerm} placeholder={t('Material nomi bo‘yicha…')} />
            {yuklanmoqda ? <div className="skel h-40 rounded-xl" /> : (
              <div className="fz-table-wrap">
                <table className="fz-table">
                  <thead>
                    <tr><th>{t('ID')}</th><th>{t('Material')}</th><th className="fz-c-num">{t('Qoldiq')}</th><th>{t('Holat')}</th><th>{t('Oxirgi harakat')}</th><th className="text-center">{t('QR pasport')}</th></tr>
                  </thead>
                  <tbody>
                    {filteredQoldiq.map((item) => (
                      <tr key={item.id}>
                        <td className="fz-c-shifr">#{item.id.toString().padStart(4, '0')}</td>
                        <td className="font-medium text-text"><span className="inline-flex items-center gap-2"><Box size={14} className="text-text-mute" />{item.nomi}</span></td>
                        <td className={`fz-c-num font-semibold ${item.qoldiq < 0 ? 'text-danger' : ''}`}><FmtN val={item.qoldiq} /> <span className="text-[11px] font-normal text-text-mute">{item.birligi}</span></td>
                        <td>
                          {item.qoldiq < 0 ? <span className="fz-stamp fz-stamp--danger">{t('manfiy')}</span>
                            : item.qoldiq === 0 ? <span className="fz-stamp fz-stamp--warn">{t('tugagan')}</span>
                              : <span className="fz-stamp fz-stamp--ok">{t('bor')}</span>}
                        </td>
                        <td className="text-[12px] text-text-mute">{vaqtKorinishi(item.oxirgi_harakat)}</td>
                        <td className="text-center">
                          <button type="button" className="fz-btn fz-btn--ghost fz-btn--icon fz-btn--sm" aria-label={t('QR pasport')} title={t('QR pasport')}><QrCode /></button>
                        </td>
                      </tr>
                    ))}
                    {filteredQoldiq.length === 0 && <OpsBoshQator ustun={6} matn={t('Omborda qoldiq mavjud emas yoki topilmadi.')} izoh={t('Kirim tugmasi bilan omborga material kiriting.')} />}
                  </tbody>
                </table>
              </div>
            )}
          </div>
        )}

        {activeTab === 'm29' && (
          <section className="fz-note fz-note--info">
            <ClipboardCheck />
            <span>
              <b>{t('M-29: norma ↔ fakt sarf hisoboti')}</b>{' — '}{t('tasdiqlangan F2 normasi va ombor chiqimi alohida sahifada solishtiriladi.')}{' '}
              <Link to="/admin/m29" className="font-semibold underline">{t('M-29 sahifasini ochish')}</Link>
            </span>
          </section>
        )}

        {activeTab === 'kirim' && <div className="flex flex-col gap-2">
          <div className="flex flex-wrap items-center gap-2">{obyektSelect}</div>
          {!tanlanganObyekt && <p className="m-0 text-[13px] text-text-mute">{t('Obyekt jurnali uchun obyektni tanlang. Tanlanmaganda — tanlangan omborning kirim-chiqimlari.')}</p>}
          {!tanlanganObyekt && tanlanganSklad && ruxsat.korish && <OmborHisobotPaneli key={`${aktKomp}:${tanlanganSklad.id}`} kompaniyaId={aktKomp} skladId={tanlanganSklad.id} yangilash={harakatYangilash} />}
          {!tanlanganObyekt && !tanlanganSklad && <p className="m-0 text-[13px] text-text-mute">{t('Yuqoridan omborni tanlang.')}</p>}
          <KirimKunlikJurnal kompaniyaId={aktKomp} obyektId={tanlanganObyekt?.id ?? null} obyektNomi={tanlanganObyekt?.nom} yangilashKaliti={harakatYangilash} />
        </div>}
      </div>
    </Sahifa>
  );
}
