import { ObyektOptionlari } from '../../umumiy/ui/ObyektOptionlari';
import { BoshHolatYol } from '../../components/modullarim/BoshHolatYol';
import { lazy, Suspense, useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { AlertTriangle, RefreshCw, Target } from 'lucide-react';
import { useNavigate, useSearchParams } from 'react-router-dom';
import { usePTOWorkspace } from '../../umumiy/kontekst/PTOWorkspaceContext';
import { ZanjirChizigi } from '../components/ZanjirChizigi';
import { Sahifa } from '../../umumiy/ui/Sahifa';
import { SmetaTree } from '../../umumiy/daraxt/SmetaTree';
import { useT2Daraxt } from '../../umumiy/daraxt/useT2Daraxt';
import { YuklanishHolati } from '../../umumiy/ui/YuklanishHolati';
import { useKompaniya } from '../../test02/KompaniyaTanlov';
import { useRuxsat } from '../../umumiy/kontekst/useRuxsat';
import { useYolOchiq } from '../../umumiy/kontekst/yolOchiq';
import { FaqatKorish } from '../../umumiy/ui/FaqatKorish';
import { yangiOperationId } from '../../api/supabase';
import { useT2ObyektlarRoyxati } from '../../api/t2-obyektlar-kesh';
import { sbFaktBelgilaV2, sbFaktYoz } from '../../api/t2-fakt';
import type { TreeNode } from '../../api/types';
import { faktQoldaKiritiladimi } from '../../lib/fakt-input-policy';
import { toast } from '../../umumiy/ui/Toast';
import { t } from '../../i18n/til';
import { FaktJurnal, type SaqlashFn } from './FaktJurnal';
import { XotiradanFakt } from './XotiradanFakt';
import { FaktHajm } from './FaktHajm';
import { UstaKutilmoqda } from './UstaKutilmoqda';
import { FaktManbaPanel } from './fakt-manba/FaktManbaPanel';
import { FaktQamrov } from './FaktQamrov';
import { jurnalQur, type JurnalHolat, type JurnalIsh } from '../../lib/fakt-jurnal';
import { bajarilmaydiXarita, faktQamrovBekor, holatXarita, markirovkaIshlari } from '../../lib/fakt-qamrov';
import { bugunToshkent } from '../../lib/aosr-sana';
import { useSahifaKontekst } from '../../lib/jarvis/useSahifaKontekst';
import { sahifaHolati } from '../../lib/jarvis/sahifa-kontekst';
import { bugunEkrani } from '../../lib/reestr/tomonProfil';

const UstaBugun = lazy(() => import('./UstaBugun'));


const QAYTA_URINISH_MS = 4000;
export function FaktNative() {
  const { joriy, superadmin } = useKompaniya(); const navigate = useNavigate(); const [params, setParams] = useSearchParams(); const workspace = usePTOWorkspace();
  const jurnalSaqlash = useRef<SaqlashFn | null>(null); const [otmoqda, setOtmoqda] = useState(false);
  const [marker, setMarker] = useState(''); const [saving, setSaving] = useState(false);
  /** Egasi 2026-10-01: tezkor jadval (ko'p qatorni bir yo'la saqlash) asosiy ko'rinish; daraxt — ixtiyoriy. */
  const [tanlanganKorinish, setKorinish] = useState<'tezkor' | 'daraxt' | 'xotira'>('tezkor');
  /* Faqat ko‘rish huquqi: kiritish ko‘rinishlari yashiriladi, faqat daraxt qoladi (server baribir rad etadi). */
  const faktYozadi = useRuxsat('fakt.write'); const f2Tayyorlaydi = useRuxsat('f2.prepare'); const yolOchiq = useYolOchiq(); const obyektOcha = useRuxsat('object.write');
  const korinish = faktYozadi ? tanlanganKorinish : 'daraxt';
  const obyektId = Number(params.get('obyekt')); const valid = Number.isSafeInteger(obyektId) && obyektId > 0;
  /** Pereraschet ekranidan havola: `?filtr=faktsiz_f2&bolim=<id>` (fakti yo'q, F2 olingan qatorlar). */
  const boshFaktsizF2 = params.get('filtr') === 'faktsiz_f2';
  const boshBolimRaw = Number(params.get('bolim')); const boshBolimId = Number.isSafeInteger(boshBolimRaw) && boshBolimRaw > 0 ? boshBolimRaw : null;
  const { rows, states, tree, price, loading, yangilanmoqda, error, yuklash, holatniYangila, qatorniYangila } = useT2Daraxt(valid ? obyektId : null);
  const markers = useMemo(() => Array.from(new Set(rows.filter(r => faktQoldaKiritiladimi(r.tur || '') && r.kat?.trim()).map(r => r.kat!.trim()))).sort(), [rows]);
  const smetaJami = states.reduce((s, r) => s + (r.smeta_hajm || 0), 0); const faktJami = states.reduce((s, r) => s + (r.fakt_hajm || 0), 0);
  // Obyektlar ro'yxati umumiy keshdan (Holat/Nakopitelniy bilan bitta so'rov).
  const { obyektlar } = useT2ObyektlarRoyxati(joriy?.id ?? null);
  const faktSaqlash = useCallback(async (node: TreeNode, mode: 'qoshish' | 'jami', value: number) => {
    if (!valid || node.id == null) return { ok: false, message: 'Qator topilmadi. Sahifani yangilang.' };
    if (!faktQoldaKiritiladimi(node.type)) return { ok: false, message: 'Bu qatorga Fakt qo‘lda kiritilmaydi.' };
    const sana = bugunToshkent(); const operationId = yangiOperationId();
    if (mode === 'qoshish') { const r = await sbFaktYoz({ obyektId, sana, operationId, qatorlar: [{ qator_id: node.id, hajm: value }], izoh: 'Fakt daraxtidan kanonik qo‘shish' }); if (!r.ok) return { ok: false, message: r.error || r.xabar || 'Fakt qo‘shilmadi.' }; }
    else { const r = await sbFaktBelgilaV2({ obyektId, qatorId: node.id, expectedFaktHajm: Number(node.fakt || 0), yangiFaktHajm: value, sana, operationId, izoh: 'Fakt daraxtidan kanonik jami tahriri' }); if (!r.ok) return { ok: false, conflict: r.code === 'FAKT_CONFLICT', message: r.code === 'FAKT_CONFLICT' ? 'Qator serverda o‘zgargan. Yangilang.' : (r.error || r.xabar || 'Fakt saqlanmadi.') }; }
    // Faqat shu qator, ota-bobolari va bolalari qayta o'qiladi; daraxt ekranda qoladi.
    await holatniYangila(node.id); return { ok: true };
  }, [obyektId, valid, holatniYangila]);
  /**
   * «Markirovka bo‘yicha 100%» (JQA-03): endi qatorma-qator `fakt_belgila_v2` («= smeta») EMAS — Qamrov % oynasi (100%):
   * oldindan ko‘rish, bitta fakt_yoz_v2 tranzaksiyasi (urinish/receipt), faqat OSHIRADI. Smetadan oshgan qator (masalan
   * 120 / 100) o‘zgarmaydi va «allaqachon ≥100%» deb ko‘rsatiladi; kamaytirish — oynadagi alohida «Tuzatish» (preview bilan).
   */
  const [markirovkaQamrov, setMarkirovkaQamrov] = useState<{ sarlavha: string; ishlar: JurnalIsh[] } | null>(null);
  const holatMap = useMemo(() => holatXarita(states as readonly JurnalHolat[]), [states]);
  const narxOl = useCallback((id: number): number | null => { const h = holatMap.get(id); const r = rows.find((x) => x.id === id); return h?.smeta_narx != null ? Number(h.smeta_narx) : r?.narx != null ? Number(r.narx) : null; }, [holatMap, rows]);
  const yuz = async () => {
    if (!marker || saving || !joriy?.id) return; setSaving(true);
    try {
      const baj = await bajarilmaydiXarita(joriy.id, obyektId);
      const j = jurnalQur(rows, states, null, baj);
      const ishlar = markirovkaIshlari(j.bolimIshlari, marker, j.ildizIshlari);
      if (!ishlar.length) { toast(t('Bu markirovkada qator topilmadi.'), 'warn'); return; }
      setMarkirovkaQamrov({ sarlavha: `${t('Markirovka')} ${marker}`, ishlar });
    } finally { setSaving(false); }
  };
  /** Avval saqlanmagan kiritmalarni saqlaydi, so'ng F2 tayyorlashga o'tadi (yuqori tugma va Fakt Studio paneli uchun umumiy). */
  const f2gaOt = async (avto = false, oy?: string) => { if (otmoqda) return; setOtmoqda(true); try { const ok = jurnalSaqlash.current ? await jurnalSaqlash.current() : true; if (!ok) { toast('Fakt saqlanmadi. Avval saqlang, keyin F2 tayyorlashga o\u2018ting.', 'warn'); return; } navigate(`/admin/f2-tayyorlash?obyekt=${obyektId}${avto ? '&avto=1' : ''}${(oy ?? workspace.scope?.periodId) ? `&oy=${oy ?? workspace.scope?.periodId}` : ''}`); } finally { setOtmoqda(false); } };
  const birinchiYuklash = loading && tree.length === 0;
  /** Qatorlar hali yo'q (yuklanmoqda yoki yuklanmadi): manba kartalari va ko'rinish tugmalari ishlaydigandek turmaydi. */
  const qatorsiz = birinchiYuklash || (!!error && tree.length === 0);
  /* Birinchi yuklash yiqilsa (502/uzilish) — bir marta o'zi qayta urinadi, keyin foydalanuvchi tugmasi. */
  const qaytaUrinildi = useRef<number | null>(null);
  const [qaytaKutilmoqda, setQaytaKutilmoqda] = useState(false);
  useEffect(() => {
    if (!valid || !error || tree.length > 0 || loading || qaytaUrinildi.current === obyektId) return;
    setQaytaKutilmoqda(true);
    const taymer = setTimeout(() => { qaytaUrinildi.current = obyektId; setQaytaKutilmoqda(false); void yuklash(); }, QAYTA_URINISH_MS);
    return () => { clearTimeout(taymer); setQaytaKutilmoqda(false); };
  }, [valid, error, tree.length, loading, obyektId, yuklash]);
  /* AI sahifa konteksti: ko'rinish, markirovka va filtr; «smetadan oshgan fakt bor» belgisi (taqqoslash, hisob yo'q). */
  useSahifaKontekst(sahifaHolati({ kalit: 'fakt', kompaniyaId: joriy?.id, davr: workspace.scope?.periodId ?? null,
    filtr: { korinish, markirovka: marker, faktsiz_f2: boshFaktsizF2 },
    belgilar: { fakt_farqi: states.some((r) => r.fakt_hajm != null && r.smeta_hajm != null && r.fakt_hajm > r.smeta_hajm) } }));
  const korinishlar = [['tezkor', t('Fakt jurnali')], ['xotira', t('Xotiradan')], ['daraxt', t('Daraxt')]] as const;
  const jurnal = valid && joriy?.id && !birinchiYuklash && !error && (korinish === 'tezkor' || (korinish === 'daraxt' && tree.length === 0));
  const amallar = <>
    {valid && yolOchiq('/admin/holat') && <button onClick={() => navigate(`/admin/holat/${obyektId}${workspace.scopeSearch(obyektId)}`)} className="fz-btn">{t('Obyekt holatiga qaytish')}</button>}
    {valid && <button onClick={() => void yuklash()} disabled={loading || yangilanmoqda || saving} className="fz-btn"><RefreshCw size={14} className={yangilanmoqda ? 'animate-spin' : undefined}/> {t('Yangilash')}</button>}
    {valid && f2Tayyorlaydi && <button disabled={otmoqda} onClick={() => void f2gaOt()} className="fz-btn">{otmoqda ? t('Saqlanmoqda…') : t('F2 tayyorlash →')}</button>}
    {valid && f2Tayyorlaydi && <button type="button" data-testid="f2-import-kirish" onClick={() => navigate(`/admin/f2?obyekt=${obyektId}`)} className="fz-btn">{t('F2 import')}</button>}
    {yangilanmoqda && <span role="status" className="text-[11px] text-text-mute">{t('Yangilanmoqda…')}</span>}
    {valid && !faktYozadi && !f2Tayyorlaydi && <FaqatKorish />}
    {valid && faktYozadi && !qatorsiz && <div className="ml-auto flex items-center gap-0.5 rounded-[var(--radius-sm)] border border-border bg-surface-2 p-0.5" role="group" aria-label={t('Fakt ko‘rinishi')}>
      {korinishlar.map(([k, l]) => <button key={k} aria-pressed={korinish === k} onClick={() => setKorinish(k)} className={`fz-btn fz-btn--sm ${korinish === k ? 'border-transparent bg-accent/15 text-text' : 'fz-btn--ghost'}`}>{l}</button>)}
    </div>}
  </>;
  return <Sahifa sarlavha="Bajarilgan ishlar (Fakt)" tavsif="Smeta hajmi va Faktni RZ → BL → RS/MAT/OB daraxtida boshqaring" amallar={workspace.isProvider && valid ? amallar : undefined}>
    <div data-ish-muhiti="1" className={`flex flex-col gap-3 ${qatorsiz || !valid ? 'h-full min-h-0' : 'min-h-full shrink-0'}`}>
      {!valid && <ZanjirChizigi joriy="fakt" obyektId={null} />}
      {/* Ikki ixcham karta yonma-yon: jadvalni pastga surmasin. */}
      <div className="flex flex-wrap items-start gap-2 empty:hidden max-md:contents md:[&>*]:min-w-[280px] md:[&>*]:flex-1">
      {valid && !qatorsiz && joriy?.id && (superadmin || joriy.permissions?.includes('fakt.write')) && <UstaKutilmoqda kompaniyaId={joriy.id} obyektId={obyektId} qatorlar={rows} onTasdiqlandi={() => void holatniYangila()} />}
      {valid && !qatorsiz && joriy?.id && <FaktManbaPanel kompaniyaId={joriy.id} obyektId={obyektId} yozaOladi={!!superadmin || !!joriy.permissions?.includes('fakt.write')} />}
      </div>
      {!workspace.isProvider && <section className="fz-card flex flex-wrap items-end gap-2 p-3">
        <label className="min-w-[260px] flex-1 text-[12px] font-medium text-text-dim">{t('Obyekt')}
          <select aria-label={t('Obyekt')} value={valid ? obyektId : ''} onChange={e => { const o = obyektlar.find(x => x.id === Number(e.target.value)); if (workspace.isProvider) workspace.setObjectId(o?.id ?? null); else setParams(o ? { obyekt: String(o.id) } : {}); }} className="input mt-1.5 block h-9 w-full px-2 text-[13px] text-text">
            <option value="">{t('-- obyektni tanlang --')}</option>
            {valid && !obyektlar.some((item) => item.id === obyektId) && <option value={obyektId}>{t('Obyekt')} {'#'}{obyektId}</option>}
            <ObyektOptionlari obyektlar={obyektlar} />
          </select>
        </label>
        {amallar}
      </section>}
      {valid && faktYozadi && korinish === 'daraxt' && !birinchiYuklash && !error && tree.length > 0 && <section className="fz-card flex flex-wrap items-end gap-3 p-3" aria-label={t('Fakt markirovka boshqaruvi')}>
        <span className="text-[12px] text-text-dim" data-ai-korsatkich="farq" data-ai-nom="Smeta va fakt farqi"><b className="text-text">{t('Smeta')}:</b> {smetaJami.toLocaleString('ru-RU')} · <b className="text-text">{t('Fakt')}:</b> {faktJami.toLocaleString('ru-RU')}</span>
        <label className="min-w-[220px] text-[12px] font-medium text-text-dim">{t('Markirovka bo‘yicha 100%')}
          <select aria-label={t('Fakt markirovkasi')} value={marker} onChange={e => setMarker(e.target.value)} className="input mt-1 block h-9 w-full px-2 text-text"><option value="">{t('Markirovkani tanlang')}</option>{markers.map(m => <option key={m} value={m}>{m}</option>)}</select>
        </label>
        <button onClick={() => void yuz()} disabled={!marker || saving} className="fz-btn fz-btn--primary"><Target size={14}/> {saving ? t('Belgilanmoqda…') : t('100% qilish')}</button>
        <span className="text-[11px] text-text-mute">{t('Faqat BL/MAT/OB; RS avtomatik hisoblanadi.')}</span>
      </section>}
      {!valid && <BoshHolatYol testId="fakt-bosh-obyekt" matn={obyektOcha ? 'Avval yuqoridan obyektni tanlang — shundan keyin bajarilgan ishlar ro‘yxati ochiladi. Obyekt hali yo‘q bo‘lsa, avval oching va smetasini yuklang.' : 'Avval yuqoridan obyektni tanlang — shundan keyin bajarilgan ishlar ro‘yxati ochiladi. Ro‘yxat bo‘sh bo‘lsa, obyektni rahbaringiz ochib berishi kerak.'} tugma="Obyektlarga o‘tish" yol="/admin/obyektlar" />}
      {error && valid && <section role="alert" className="fz-note fz-note--danger flex-wrap items-center gap-2"><AlertTriangle aria-hidden="true"/>
        <span className="min-w-0 flex-1">{tree.length === 0 && <b className="block">{t('Smeta qatorlari yuklanmadi.')}</b>}{error}{qaytaKutilmoqda && <span className="block">{t('Bir necha soniyada o‘zi qayta urinadi…')}</span>}</span>
        <button type="button" className="fz-btn fz-btn--sm" disabled={loading} onClick={() => { qaytaUrinildi.current = obyektId; void yuklash(); }}>{t('Qayta urinish')}</button></section>}
      {birinchiYuklash && <YuklanishHolati nima={t('Smeta qatorlari va fakt holati.')} className="min-h-[280px] flex-1" />}
      {faktYozadi && jurnal && joriy?.id && <FaktJurnal boshFaktsizF2={boshFaktsizF2} boshBolimId={boshBolimId} boshQidiruv={params.get('q') ?? ''} saqlashRef={jurnalSaqlash} f2Otish={(oy) => void f2gaOt(true, oy)} kompaniyaId={joriy.id} obyektId={obyektId} objects={obyektlar} rows={rows} states={states} holatniYangila={(idlar) => holatniYangila(idlar)} tuzilmaniYangila={() => yuklash()} />}
      {valid && joriy?.id && korinish === 'xotira' && !birinchiYuklash && !error && <XotiradanFakt kompaniyaId={joriy.id} obyektId={obyektId} rows={rows} states={states} holatniYangila={() => holatniYangila()} tuzilmaniYangila={() => yuklash()} />}
      {korinish === 'daraxt' && tree.length > 0 && <div className="h-[max(420px,75dvh)] shrink-0"><SmetaTree data={tree} priceControlLines={price} onFaktSave={faktSaqlash} onQatorTahrirlandi={(id) => void qatorniYangila(id)}/></div>}
      {valid && !qatorsiz && <ZanjirChizigi joriy="fakt" obyektId={obyektId} />}
      {markirovkaQamrov && joriy?.id && <FaktQamrov sarlavha={markirovkaQamrov.sarlavha} ishlar={markirovkaQamrov.ishlar} holatMap={holatMap} narxOl={narxOl}
        obyektId={obyektId} kompaniyaId={joriy.id} sana={bugunToshkent()}
        onYop={() => setMarkirovkaQamrov(null)} onBajarildi={() => holatniYangila()} aktBekor={faktQamrovBekor} />}
    </div></Sahifa>;
}
/** Usta va brigadirning uy sahifasi ham, menyudagi «Fakt kiritish» ham shu yo'l: smeta daraxti va jurnal ularga yopiq (smeta.read, narx.read yo'q),
 *  shuning uchun o'z telefon ekrani ochiladi - obyekt, ish, hajm, surat. Boshqalarga avvalgi sahifa. */
export default function FaktSahifa() {
  const { joriy, superadmin } = useKompaniya();
  if (bugunEkrani(joriy?.rol, joriy?.permissions, !!superadmin) === 'usta') return <Suspense fallback={<div className="p-6 text-text-dim">{t('Yuklanmoqda...')}</div>}><UstaBugun /></Suspense>;
  /* Omborchi va sifat nazoratchisi: fakt ochiq, smeta yopiq - hajm ro'yxati (daraxt o'qishi ularga 403). */
  if (!superadmin && joriy?.permissions && !joriy.permissions.includes('smeta.read')) return <FaktHajm />;
  return <FaktNative />;
}
