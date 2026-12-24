import { lazy, Suspense, useCallback, useEffect, useRef, useState } from 'react';
import { useQueryClient } from '@tanstack/react-query';
import { Link, useNavigate, useSearchParams } from 'react-router-dom';
import { AlertTriangle, MapPin, Plus, FolderKanban, FolderPlus, Building2 } from 'lucide-react';
import { ModalOyna } from '../components/pto-workspace/ModalOyna';
import { arxivlashJarayoni } from '../api/t2-arxiv';
import { ProjectNavigator } from '../components/pto-workspace/ProjectNavigator';
import { t } from '../i18n/til';
import { Sahifa, BoshHolat } from '../umumiy/ui/Sahifa';
import { sbT2ObyektlarOlKomp, sbObyektTahrirlash, sbObyektLokatsiyaBelgila, sbT2ObyektYarat, type T2Obyekt } from '../api/supabase';
import { sbT2LoyihalarOl, sbT2LoyihaYoz, type T2Loyiha } from '../api/t2-loyiha';
import { toast } from '../umumiy/ui/Toast';
import { useKompaniya } from './KompaniyaTanlov';
import { useRuxsat } from '../umumiy/kontekst/useRuxsat';
import { FaqatKorish } from '../umumiy/ui/FaqatKorish';
import { KompaniyaKerak } from '../umumiy/kontekst/KompaniyaKerak';
import { useCompanyLineage } from '../components/pto-workspace/useLineage';
import { t2NakrutkaOldindan } from '../api/t2-nakrutka-paket';
import { usePTOWorkspace } from '../umumiy/kontekst/PTOWorkspaceContext';
import { ObyektUlash } from '../components/ulash/ObyektUlash';
import { ObyektSinonimlar } from '../admin/nazorat/ObyektSinonimlar';
import { KeyingiQadamPanel } from '../components/qollanma/KeyingiQadamPanel';
import { YangiObyektMaydonlari, YANGI_LOYIHA } from '../components/pto-workspace/YangiObyektMaydonlari';

const ObjectLocationMap = lazy(() => import('../components/pto-workspace/ObjectLocationMap'));
const ObyektlarXaritasi = lazy(() => import('../components/pto-workspace/ObyektlarXaritasi'));

type Qator = T2Obyekt;

export default function TestObyektlar() {
  const navigate = useNavigate();
  const { joriy } = useKompaniya();
  const kompYuklanmoqda = joriy === undefined;
  /* Faqat ko'rish huquqi: yozish tugmalari ko'rsatilmaydi (server baribir rad etadi). */
  const obyektYozadi = useRuxsat('object.write');
  const loyihaYozadi = useRuxsat('project.write');
  const qc = useQueryClient();
  const workspace = usePTOWorkspace();
  /* Tezlik: ProjectNavigator qatorlar kelgach ochiladi — zanjir va rahbar paneli so'rovlari shu paytgacha kutardi.
     Bir xil kalit bilan hozirdan parallel boshlanadi (keshdan olinadi). */
  useCompanyLineage(joriy?.id ?? null);

  const [yuklanmoqda, setYuklanmoqda] = useState(false);
  const [qatorlar, setQatorlar] = useState<Qator[] | null>(null);
  const [xato, setXato] = useState('');
  const generation = useRef(0);
  const [loadedCompany, setLoadedCompany] = useState<number | null>(null);
  const currentRows = loadedCompany === joriy?.id ? qatorlar : null;
  /* Tezlik: og'ir rahbar paketi (rahbar_panel_v1, ~14 s) sahifa ochilganda so'ralmaydi — ProjectNavigator uni faqat
     foydalanuvchi «QQS bilan hisoblash» ni bossa so'raydi. */
  /* Tezlik: barcha obyektlar ustamasi BITTA paket so'rovida (har qator alohida so'rov berardi). */
  useEffect(() => { if (joriy?.id && currentRows && currentRows.length > 1) t2NakrutkaOldindan(joriy.id, currentRows.map((o) => ({ obyektId: o.id }))); }, [joriy?.id, currentRows]);

  // Edit State
  const [editObj, setEditObj] = useState<Qator | null>(null);
  const [ulashObj, setUlashObj] = useState<Qator | null>(null);
  const [nomi, setNomi] = useState('');
  const [tur, setTur] = useState('');
  const [position, setPosition] = useState<[number, number] | null>(null);

  // T2-PTO-OWNER-CRITICAL-CLOSURE P0-1: production obyekt yaratish.
  const [loyihalar, setLoyihalar] = useState<T2Loyiha[]>([]);
  const [yaratishOchiq, setYaratishOchiq] = useState(false);
  const [yangiNom, setYangiNom] = useState('');
  const [yangiLoyihaId, setYangiLoyihaId] = useState('');
  const [yangiLoyihaNom, setYangiLoyihaNom] = useState('');
  const [yaratilmoqda, setYaratilmoqda] = useState(false);
  const [yangiJoy, setYangiJoy] = useState<[number, number] | null>(null);
  const [yangiJoyOchiq, setYangiJoyOchiq] = useState(false);
  const [xaritaKorinadi, setXaritaKorinadi] = useState(false);

  useEffect(() => {
    if (!joriy?.id) { setLoyihalar([]); return; }
    let active = true;
    void sbT2LoyihalarOl(joriy.id).then(r => { if (active && r.ok) setLoyihalar(r.qatorlar || []); });
    return () => { active = false; };
  }, [joriy?.id]);

  /* Loyiha tanlovi hozirgi tanlangan loyihadan boshlanadi (egasi tanlagan ish doirasi). */
  /* Qobiq «+» / «Tez amallar» → `?yangi=1`: «Yangi obyekt» oynasi to'g'ridan-to'g'ri ochiladi (bir marta; parametr olib tashlanadi). */
  /* Parametr darhol olib tashlanadi, oyna esa kompaniya obyektlari yuklangach ochiladi: yuklash effekti
     (kompaniya almashganda oynani yopadi) uni qayta yopib qo'ymasin. */
  const [qParams, setQParams] = useSearchParams();
  const yangiKutilmoqda = useRef(qParams.get('yangi') === '1');
  useEffect(() => {
    if (qParams.get('yangi') !== '1') return;
    yangiKutilmoqda.current = true;
    setQParams((p) => { const n = new URLSearchParams(p); n.delete('yangi'); return n; }, { replace: true });
  }, [qParams]); // eslint-disable-line react-hooks/exhaustive-deps
  const yaratishniOch = () => { setYangiLoyihaId(workspace.scope.projectId != null ? String(workspace.scope.projectId) : ''); setYangiLoyihaNom(''); setYaratishOchiq(true); };

  const obyektYarat = async () => {
    if (!joriy?.id || !yangiNom.trim()) return;
    if (yangiLoyihaId === YANGI_LOYIHA && !yangiLoyihaNom.trim()) { toast(t('Yangi loyiha nomini kiriting yoki “Loyihasiz” tanlang.'), 'danger'); return; }
    setYaratilmoqda(true);
    try {
      let loyihaId: number | null = yangiLoyihaId && yangiLoyihaId !== YANGI_LOYIHA ? Number(yangiLoyihaId) : null;
      if (yangiLoyihaId === YANGI_LOYIHA) {
        const lr = await sbT2LoyihaYoz(joriy.id, { nom: yangiLoyihaNom.trim() }) as { ok: boolean; id?: number; error?: string };
        if (!lr.ok || !lr.id) { toast(lr.error || t('Loyiha yaratilmadi'), 'danger'); return; }
        loyihaId = Number(lr.id);
        void sbT2LoyihalarOl(joriy.id).then(x => { if (x.ok) setLoyihalar(x.qatorlar || []); });
      }
      const r = await sbT2ObyektYarat({ kompaniyaId: joriy.id, loyihaId, nom: yangiNom.trim() });
      if (!r.ok) { toast(r.xato || r.error || t('Obyekt yaratilmadi'), 'danger'); return; }
      let joyXabari = '';
      if (yangiJoy && r.obyekt_id) {
        /* Yaratish RPC'si lat/lng olmaydi: yangi qatorning versiyasini o'qib, lokatsiyani alohida yozamiz. */
        try {
          const yangilar = await sbT2ObyektlarOlKomp(joriy.id, { majburiy: true });
          const q = (yangilar.qatorlar as Qator[] | undefined)?.find((x) => x.id === r.obyekt_id);
          const lr = await sbObyektLokatsiyaBelgila(r.obyekt_id, yangiJoy[0], yangiJoy[1], q?.versiya || 1);
          if (!lr?.ok) joyXabari = ' ' + t('Lokatsiya saqlanmadi - tahrirlashda qayta belgilang.');
        } catch { joyXabari = ' ' + t('Lokatsiya saqlanmadi - tahrirlashda qayta belgilang.'); }
      }
      toast(t('Obyekt yaratildi. Endi smetani yuklang.') + joyXabari, joyXabari ? 'danger' : 'ok');
      setYaratishOchiq(false); setYangiNom(''); setYangiLoyihaId(''); setYangiLoyihaNom(''); setYangiJoy(null); setYangiJoyOchiq(false);
      sinxronla();
      /* Sotuvga tayyorlash (2026-12-14): yangi obyekt ro'yxatda «Loyihasiz» ogohida yo'qolib qolmasin —
         to'g'ridan-to'g'ri keyingi qadamga (shu obyektning «Smeta yuklash» bo'limi) o'tamiz. */
      if (r.obyekt_id) { workspace.setObjectId(r.obyekt_id); navigate(`/admin/holat/${r.obyekt_id}?panel=smeta`); }
    } catch {
      toast(t('Obyekt yaratilmadi. Internet aloqasini tekshirib, qayta urinib ko‘ring.'), 'danger');
    } finally { setYaratilmoqda(false); }
  };

  const handleOchirish = async (e: any, o: Qator) => {
    e.stopPropagation();
    // Tasdiq + server bloki (tasdiqlangan F2/АОСР bor bo'lsa — aniq sabab) bitta umumiy oqimda.
    try {
      if (await arxivlashJarayoni('obyekt', o.id, o.nom)) sinxronla();
    } catch (err: any) {
      console.error(err);
      toast(t('Saqlab bo‘lmadi. Qayta urinib ko‘ring.'), 'danger');
    }
  };

  const handleTahrir = (e: any, o: Qator) => {
    e.stopPropagation();
    setEditObj(o);
    setNomi(o.nom);
    setTur(o.tur || '');
    if (o.lat != null && o.lng != null) {
      setPosition([o.lat, o.lng]);
    } else {
      setPosition(null);
    }
  };

  const saqlashTahrir = async () => {
    if(!editObj) return;
    try {
      setYuklanmoqda(true);
      
      const nomTurOzgardi = nomi !== editObj.nom || tur !== (editObj.tur || '');
      const joyOzgardi = !!position && (editObj.lat == null || editObj.lng == null
        || Math.abs(Number(editObj.lat) - position[0]) > 1e-7 || Math.abs(Number(editObj.lng) - position[1]) > 1e-7);
      let versiya = editObj.versiya || 0;

      // Agar nom yoki tur o'zgargan bo'lsa
      if (nomTurOzgardi) {
        const r1 = await sbObyektTahrirlash(editObj.id, nomi, tur);
        if (r1 && r1.ok === false) throw new Error(r1.error || r1.xato || 'Nom/tur saqlanmadi');
        /* Birinchi yozuv versiyani oshiradi - lokatsiya uchun yangisini o'qiymiz. */
        if (joyOzgardi && joriy?.id) {
          const yangilar = await sbT2ObyektlarOlKomp(joriy.id, { majburiy: true });
          const q = (yangilar.qatorlar as Qator[] | undefined)?.find((x) => x.id === editObj.id);
          if (q?.versiya != null) versiya = q.versiya;
        }
      }

      // Agar lokatsiya o'zgargan bo'lsa (faqat o'zgargandagina yoziladi)
      if (joyOzgardi && position) {
        const r2 = await sbObyektLokatsiyaBelgila(editObj.id, position[0], position[1], versiya);
        if (r2 && r2.ok === false) throw new Error(r2.error || r2.xato || 'Lokatsiya saqlanmadi');
      }

      toast(t('Obyekt saqlandi'), 'ok');
      setEditObj(null);
      sinxronla();
    } catch(err: any) {
      console.error(err);
      toast(t('Saqlab bo‘lmadi. Qayta urinib ko‘ring.'), 'danger');
      setYuklanmoqda(false);
    }
  };

  const yukla = useCallback(async (majburiy = false) => {
    if (kompYuklanmoqda) return;
    const request = ++generation.current;
    if (!joriy?.id) { setQatorlar([]); setLoadedCompany(null); return; }
    setYuklanmoqda(true); setXato('');
    try {
      const r = await sbT2ObyektlarOlKomp(joriy.id, majburiy ? { majburiy: true } : undefined);
      if (request !== generation.current) return;
      setLoadedCompany(joriy.id);
      if (!r.ok) { setXato(r.error || t('Obyektlar o‘qilmadi')); setQatorlar(null); }
      else setQatorlar((r.qatorlar as Qator[]) || []);
    } catch (e) { if (request === generation.current) setXato(e instanceof Error ? e.message : t('Obyektlar o‘qilmadi')); }
    finally { if (request === generation.current) setYuklanmoqda(false); }
  }, [kompYuklanmoqda, joriy?.id]);
  const invalidateLoad = useCallback(() => { ++generation.current; }, []);
  useEffect(() => {
    invalidateLoad(); setEditObj(null); setYaratishOchiq(false); setQatorlar(null);
    void yukla();
    return invalidateLoad;
  }, [yukla, invalidateLoad]);
  useEffect(() => {
    if (!yangiKutilmoqda.current || !joriy?.id || loadedCompany !== joriy.id) return;
    yangiKutilmoqda.current = false;
    if (obyektYozadi) yaratishniOch();
  }, [qParams, loadedCompany, joriy?.id]); // eslint-disable-line react-hooks/exhaustive-deps

  /* Obyekt yaratish/o'chirish/tahrirlashdan keyin FAQAT shu sahifaning
   * lokal ro'yxatini emas, tizimdagi BARCHA obyekt keshini yangilash kerak.
   * Aks holda egasi ko'rgan xato takrorlanadi: obyekt bazada o'chgan
   * (holat='bekor'), lekin yon panel / PTO scope tanlagichi eski keshdan
   * (`useObyektlar` staleTime = 10 daq) uni hali ko'rsatib turadi; yangi
   * yaratilgan obyekt esa o'sha joylarda paydo bo'lmaydi. Uch mustaqil
   * kesh bor — React Query (`['obyektlar']`), bu sahifa (`yukla`) va PTO
   * workspace (`refresh`) — uchalasini ham qo'zg'atamiz. */
  const sinxronla = async () => {
    await yukla(true);
    qc.invalidateQueries({ queryKey: ['obyektlar'] });
    qc.invalidateQueries({ queryKey: ['pto-company-lineage', joriy?.id] });
    qc.invalidateQueries({ queryKey: ['pto-markup', joriy?.id] });
    qc.invalidateQueries({ queryKey: ['pto-markup-podvals', joriy?.id] });
    workspace.refresh();
  };

  // Kompaniya yo'q (yangi hisob) — bo'sh sahifa o'rniga aniq keyingi qadam.
  if (joriy === null) return <KompaniyaKerak nima="Obyektlar" />;

  return (
    <Sahifa
      sarlavha="Loyihalar va obyektlar"
      tavsif="Loyiha → shartnoma → obyekt → smeta va bajarilgan ishlar"
      onYangila={() => void sinxronla()}
      yangilanmoqda={yuklanmoqda}
      amallar={
        <>
          <button type="button" onClick={() => setXaritaKorinadi((v) => !v)} aria-pressed={xaritaKorinadi} className="fz-btn"
            style={xaritaKorinadi ? { borderColor: 'var(--accent)', color: 'var(--accent-text)', background: 'var(--accent-soft)' } : undefined}>
            <MapPin aria-hidden="true" />
            {t('Xaritada')}
          </button>
          {!obyektYozadi && !loyihaYozadi && <FaqatKorish />}
          {obyektYozadi && <button type="button" onClick={yaratishniOch} className="fz-btn fz-btn--primary">
            <Plus aria-hidden="true" />
            {t('Yangi obyekt')}
          </button>}
        </>
      }
    >
      <div className="space-y-3">
        {xaritaKorinadi && currentRows && (
          <div className="fz-card p-3">
            <Suspense fallback={<div className="skel h-[360px] rounded-xl" />}>
              <ObyektlarXaritasi obyektlar={currentRows}
                loyihaNomi={(id) => loyihalar.find((l) => l.id === id)?.nom}
                onOpen={(o) => { workspace.setObjectId(o.id); navigate(`/admin/holat/${o.id}`); }}
                onBelgila={obyektYozadi ? (o) => { const q = currentRows.find((x) => x.id === o.id); if (q) handleTahrir({ stopPropagation() {} }, q); } : undefined} />
            </Suspense>
          </div>
        )}
        {yaratishOchiq && (
          <ModalOyna sarlavha="Yangi obyekt" ikon={<FolderKanban className="text-accent" size={18} aria-hidden="true" />}
            yop={() => { setYaratishOchiq(false); setYangiNom(''); setYangiLoyihaId(''); setYangiLoyihaNom(''); setYangiJoy(null); setYangiJoyOchiq(false); }}>
            <YangiObyektMaydonlari kompaniyaId={joriy?.id ?? 0} mavjud={currentRows ?? []} loyihalar={loyihalar}
              nom={yangiNom} onNom={setYangiNom} loyihaId={yangiLoyihaId} onLoyiha={setYangiLoyihaId}
              yangiLoyihaNom={yangiLoyihaNom} onYangiLoyihaNom={setYangiLoyihaNom}
              onEnter={() => { if (!yaratilmoqda) void obyektYarat(); }} />
            <div className="mb-4">
              <button type="button" onClick={() => setYangiJoyOchiq((v) => !v)}
                className="inline-flex items-center gap-1 text-[12px] text-[var(--accent-text)] underline">
                <MapPin size={13} aria-hidden="true" /> {yangiJoyOchiq ? t('Lokatsiyani yashirish') : t('Lokatsiyani xaritadan belgilash (ixtiyoriy)')}
              </button>
              {yangiJoy && <span className="ml-2 font-mono text-[11px] text-text-mute">{yangiJoy[0].toFixed(5)}, {yangiJoy[1].toFixed(5)}</span>}
              {yangiJoyOchiq && (
                <div className="mt-2 h-[380px] overflow-hidden rounded-md border border-border">
                  <Suspense fallback={<div className="skel h-full" />}><ObjectLocationMap position={yangiJoy} onChange={setYangiJoy} /></Suspense>
                </div>
              )}
            </div>
            <div className="flex justify-end gap-2">
              <button type="button" className="fz-btn fz-btn--ghost" onClick={() => { setYaratishOchiq(false); setYangiNom(''); setYangiLoyihaId(''); setYangiLoyihaNom(''); setYangiJoy(null); setYangiJoyOchiq(false); }}>
                {t('Bekor qilish')}
              </button>
              <button type="button" className="fz-btn fz-btn--primary" onClick={() => void obyektYarat()} disabled={!yangiNom.trim() || yaratilmoqda}>
                {yaratilmoqda ? t('Yaratilmoqda…') : t('Yaratish')}
              </button>
            </div>
          </ModalOyna>
        )}
        {editObj && editObj.kompaniya_id === joriy?.id && (
          <ModalOyna sarlavha={t('Obyekt nomi va joylashuvi')} kenglik={640} ikon={<MapPin className="text-accent" size={18} aria-hidden="true" />} yop={() => setEditObj(null)}>
            <div className="mb-3 flex gap-3">
              <input value={nomi} onChange={e=>setNomi(e.target.value)} aria-label={t('Obyekt nomi')} className="h-9 flex-1 rounded-md border border-[var(--border-strong)] bg-bg px-3 text-sm text-text" placeholder={t('Yangi nomi…')} />
              <input value={tur} onChange={e=>setTur(e.target.value)} aria-label={t('Obyekt turi')} className="h-9 w-1/3 rounded-md border border-[var(--border-strong)] bg-bg px-3 text-sm text-text" placeholder={t('Turi…')} />
            </div>
            <div className="mb-3"><ObyektSinonimlar kompaniyaId={editObj.kompaniya_id} obyektId={editObj.id} /></div>
            <div className="relative z-0 mb-4 h-[420px] overflow-hidden rounded-md border border-border">
              <Suspense fallback={<div className="skel h-full" />}><ObjectLocationMap position={position} onChange={setPosition} /></Suspense>
            </div>
            <div className="flex justify-end gap-2">
              <button type="button" className="fz-btn fz-btn--ghost" onClick={() => setEditObj(null)}>{t('Bekor qilish')}</button>
              <button type="button" className="fz-btn fz-btn--primary" onClick={saqlashTahrir}>{t('Saqlash')}</button>
            </div>
          </ModalOyna>
        )}

        {xato && (
          <div role="alert" className="fz-note fz-note--danger"><AlertTriangle aria-hidden="true" /><span>{xato}</span></div>
        )}

        {yuklanmoqda && !currentRows && <div className="skel h-40 rounded-xl" />}

        {currentRows && !currentRows.length && !xato && (
          <BoshHolat matn="Hali birorta obyekt yo‘q" izoh="Obyekt — smeta, bajarilgan ishlar va hujjatlar bir joyda turadigan ish joyi. Boshlash uchun quyidagi qadamlardan birini tanlang."
            amal={!obyektYozadi && !loyihaYozadi ? undefined : <div className="flex flex-col items-center gap-4">
              <ol className="flex flex-col gap-2 text-left text-[13px] text-text-dim" style={{ listStyle: 'none', padding: 0, margin: 0 }}>
                {[['1', 'Loyiha yarating (ixtiyoriy) — obyektlar shu loyiha ostida guruhlanadi.'], ['2', 'Obyekt qo‘shing va nomini yozing.'], ['3', 'Obyekt ichida smeta XLSX faylini yuklang — smeta, fakt va F2 shu yerdan boshlanadi.']].map(([n, matn]) => (
                  <li key={n} className="flex items-start gap-2.5"><span className="fz-chip fz-chip--accent" style={{ minWidth: 20, justifyContent: 'center' }}>{n}</span><span>{t(matn)}</span></li>
                ))}
              </ol>
              <div className="flex flex-wrap justify-center gap-2">
                {loyihaYozadi && <Link className="fz-btn" to="/admin/loyiha"><FolderPlus aria-hidden="true" />{t('Loyiha yaratish')}</Link>}
                {obyektYozadi && <button type="button" className="fz-btn fz-btn--primary" onClick={yaratishniOch}><Building2 aria-hidden="true" />{t('Yangi obyekt')}</button>}
              </div>
            </div>} />
        )}

        {/* Egasi (2026-11-05): oxirgi ochilgan obyekt uchun «Keyingi qadam» — PTO bosh sahifasi shu ro'yxat. */}
        {(() => {
          const o = currentRows?.find((x) => x.id === workspace.scope.objectId);
          return o ? <KeyingiQadamPanel obyektId={o.id} obyektNom={o.nom} smetaBor={o.qator_soni == null ? null : o.qator_soni > 0} /> : null;
        })()}

        {/* ProjectNavigator sums narxsiz at every level and marks incomplete financial totals. */}
        {joriy?.id && currentRows && currentRows.length > 0 && <ProjectNavigator key={joriy.id} companyId={joriy.id} objects={currentRows}
          onOpen={(o, contractId) => {
            workspace.setObjectId(o.id);
            const params = new URLSearchParams();
            if (o.loyiha_id != null) params.set('loyiha', String(o.loyiha_id));
            if (contractId != null) params.set('shartnoma', String(contractId));
            navigate(`/admin/holat/${o.id}?${params}`);
          }}
          onEdit={o => handleTahrir({ stopPropagation() {} }, o)}
          onArchive={o => void handleOchirish({ stopPropagation() {} }, o)}
          onShare={o => setUlashObj(o)} onChanged={() => void sinxronla()} />}
        {ulashObj && joriy?.id && <ObyektUlash kompaniyaId={joriy.id} obyekt={ulashObj} yopish={() => setUlashObj(null)} />}

      </div>
    </Sahifa>
  );
}
