import { ObyektOptionlari } from '../../umumiy/ui/ObyektOptionlari';
import { obyektHujjatManba } from '../../lib/disk-hujjat';
import { useCallback, useEffect, useMemo, useState } from 'react';
import { Download, Eye, RefreshCw, AlertTriangle, Building2, FileSignature } from 'lucide-react';
import { sbT2ObyektlarOlKomp, type T2Obyekt } from '../../api/supabase';
import { m29HujjatQur, m29KirishOl, m29Oylari, pudratchiNomiOl } from '../../lib/oylik-hujjat/m29';
import { t, tilLocale } from '../../i18n/til';
import { useKompaniya } from '../../umumiy/kontekst/KompaniyaKontekst';
import { usePTOWorkspace } from '../../umumiy/kontekst/PTOWorkspaceContext';
import { BepulKorish } from '../../components/f2-hujjat/BepulKorish';
import { HujjatTomonlariPanel, useHujjatTomonlari } from '../../umumiy/hujjat/HujjatTomonlari';
import { Sahifa } from '../../umumiy/ui/Sahifa';
import { EmptyState, ErrorState, LoadingState } from '../../umumiy/ui/tizim';
import { downloadBlob } from '../../lib/construction-document-control/export/download-helper';
import { davrManbasi } from '../../lib/imzo/nashr';
import { m29Hisobla, type M29Kirish, type M29Natija } from '../../lib/m29';
import { davrNomi } from '../../lib/f2-hujjat-korinish';
import { M29Korinish } from '../../components/m29/M29Korinish';
import { hujjatTokenBilan } from '../../lib/token-hujjat';
import { TokenNarx } from '../../umumiy/ui/TokenNarx';
import { toast } from '../../umumiy/ui/Toast';
import { M29Chiqim } from './M29Chiqim';
import { M29Ombor } from './M29Ombor';
import { useRuxsat } from '../../umumiy/kontekst/useRuxsat';
import { M29Solishtiruv } from '../../components/m29/M29Solishtiruv';
import { M29Kompaniya } from '../../components/m29/M29Kompaniya';
import { MaterialNavbat, ObyektMaterial } from './M29Zanjir';
import { useSahifaKontekst } from '../../lib/jarvis/useSahifaKontekst';
import { sahifaHolati } from '../../lib/jarvis/sahifa-kontekst';
import { AiSon } from '../../umumiy/ui/AiKorsatkich';
import { bugunToshkent } from '../../lib/aosr-sana';

/**
 * М-29 — материалы: расход по норме ↔ фактически (egasi 2026-09-28; Firuza ko'rinishi 2026-10-25).
 * Oylik va boshidan beri; ierarxiya: guruh → material → ishlar, har qavatda o'z jamisi. Har material qatorida
 * «norma = 100%» chizig'i va so'z bilan holat (ortiqcha 12% / tejaldi 8%), diqqat belgilari shu qatorning o'zida.
 * Pul ta'siri (tejash / ortiqcha) tepada — ustamali + ustamasiz. Sklad ma'lumoti yo'q bo'lsa — bitta aniq bo'sh holat.
 */
function Sessiya({ companyId }: { companyId: number }) {
  const workspace = usePTOWorkspace();
  const [objects, setObjects] = useState<T2Obyekt[]>([]);
  const [objectId, setObjectId] = useState('');
  const [tomonlar, setTomonlar, imzoTafsilot] = useHujjatTomonlari(companyId, Number(objectId) || null);
  const [kirish, setKirish] = useState<M29Kirish | null>(null);
  const [davr, setDavr] = useState('');
  const [korinishTuri, setKorinishTuri] = useState<'obyekt' | 'kompaniya'>('obyekt');
  const [kompaniyaOchildi, setKompaniyaOchildi] = useState(false);
  const [busy, setBusy] = useState(false);
  const [xato, setXato] = useState('');
  const [ogoh, setOgoh] = useState('');
  const [pudratchi, setPudratchi] = useState<string | null>(null);
  /* Material izi 2-bosqich: zanjir holati (ObyektMaterial dan) va har amaldan keyin yangilash kaliti. */
  const [zanjir, setZanjir] = useState({ ochiqSpisaniya: false, yoqilmagan: false });
  const [zKalit, setZKalit] = useState(0);
  const zanjirHolat = useCallback((h: { ochiqSpisaniya: boolean; yoqilmagan: boolean }) => {
    setZanjir((o) => (o.ochiqSpisaniya === h.ochiqSpisaniya && o.yoqilmagan === h.yoqilmagan ? o : h));
  }, []);

  useEffect(() => {
    let a = true;
    void sbT2ObyektlarOlKomp(companyId).then((r) => { if (a && r.ok) setObjects((r.qatorlar || []) as T2Obyekt[]); });
    void pudratchiNomiOl(companyId).then((nom) => { if (a) setPudratchi(nom); }).catch(() => undefined);
    return () => { a = false; };
  }, [companyId]);
  useEffect(() => {
    if (workspace.scope.objectId != null && objects.some((o) => o.id === workspace.scope.objectId)) setObjectId(String(workspace.scope.objectId));
  }, [objects, workspace.scope.objectId]);

  async function yukla(oid: number) {
    setBusy(true); setXato(''); setOgoh(''); setKirish(null);
    try {
      const y = await m29KirishOl(oid, { kompaniyaId: companyId });
      if (y.ogoh) setOgoh(y.ogoh);
      setKirish(y.kirish);
      setDavr((old) => (old && y.oylar.includes(old) ? old : y.oylar[y.oylar.length - 1] ?? ''));
      if (!y.oylar.length) setOgoh(t('Bu obyektda tasdiqlangan F2 ham, sklad harakati ham yo‘q — M-29 bo‘sh bo‘ladi.'));
    } catch (e) { setXato(e instanceof Error ? e.message : t('Yuklanmadi.')); }
    finally { setBusy(false); }
  }
  useEffect(() => { if (objectId) void yukla(Number(objectId)); }, [objectId]);

  const oylar = useMemo(() => {
    if (!kirish) return [];
    return m29Oylari(kirish).reverse();
  }, [kirish]);
  const natija: M29Natija | null = useMemo(() => (kirish && davr ? m29Hisobla(kirish, davr) : null), [kirish, davr]);
  const obyektNom = objects.find((o) => String(o.id) === objectId)?.nom ?? '';
  const [bepul, setBepul] = useState<Uint8Array | null>(null);
  async function eksport(korish: boolean) {
    if (!natija) return;
    try {
      // Egasi 2026-09-30: hisobot oyidan oldingi har oy — alohida ustun (lib/oylik-hujjat/m29: paket bilan bir xil quruvchi).
      if (!kirish) return;
      const h = m29HujjatQur({ kirish, davr, obyektNom, pudratchi, imzo: tomonlar });
      // Ekranda ko'rish bepul (egasi 2026-12-25): xuddi shu baytlar, yuklab olishsiz. Token faqat faylga.
      if (korish) { setBepul(h.bytes); return; }
      const tk = await hujjatTokenBilan({ kompaniyaId: companyId, bytes: h.bytes, hujjat: 'M-29', sabab: `М-29 · ${obyektNom} · ${davr}`, obyekt: objectId,
          disk: { turi: 'm29', obyektId: Number(objectId), faylNomi: h.faylNomi, davr: davr.slice(0, 7), manba: obyektHujjatManba({ tur: 'm29', obyektId: Number(objectId), obyekt: obyektNom, oy: davr }) } },
        () => { const qr = { turi: 'm29', obyektId: Number(objectId), manba: davrManbasi('hisobot_m29', Number(objectId), davr) }; downloadBlob(h.bytes, h.faylNomi, undefined, qr); });
      if (!tk.ok) toast(tk.xabar, 'danger'); else if (tk.xabar) toast(tk.xabar, 'ok');
    } catch (e) { setXato(e instanceof Error ? t('M-29 tuzilmadi: {x}', { x: e.message }) : t('M-29 tuzilmadi.')); }
  }
  const oid = Number(objectId);
  const oyNomi = (o: string) => davrNomi(o, tilLocale()) || o;
  const boshObyekt = !!objectId && !busy && !xato && !!kirish && !oylar.length;
  /* AI sahifa konteksti: tanlangan davr va «ochiq spisaniya bor» belgisi (sahifa allaqachon bilgan holat). */
  useSahifaKontekst(sahifaHolati({ kalit: 'm29', kompaniyaId: companyId, davr: davr || null, belgilar: { m29_qoralama: zanjir.ochiqSpisaniya } }));

  return (
    <>{bepul && <BepulKorish bytes={bepul} sarlavha={`М-29 · ${obyektNom} · ${davr}`} onClose={() => setBepul(null)} />}<Sahifa
      sarlavha="М-29 · Materiallar: norma ↔ fakt"
      tavsif="Norma — tasdiqlangan F2 bo‘yicha (ish hajmi × norma) · haqiqiy — obyekt skladidan chiqim"
      amallar={korinishTuri === 'obyekt' && <>
        <button type="button" className="fz-btn" disabled={!natija || busy} onClick={() => eksport(true)} title={t('Bepul — faqat ekranda')}><Eye /> {t('Ko‘rish')}</button>
        <button type="button" className="fz-btn fz-btn--primary" disabled={!natija || busy} onClick={() => eksport(false)}><Download /> {t('Excel М-29')}<TokenNarx kompaniyaId={companyId} amal="hujjat" /></button>
      </>}
    >
      <div className="flex flex-col gap-3">
        <div role="tablist" aria-label={t('M-29 ko‘rinishi')} className="flex flex-wrap gap-2">
          {([['obyekt', t('Obyekt bo‘yicha')], ['kompaniya', t('Kompaniya bo‘yicha (oy)')]] as const).map(([k, nom]) => (
            <button key={k} type="button" role="tab" aria-selected={korinishTuri === k} onClick={() => { setKorinishTuri(k); if (k === 'kompaniya') setKompaniyaOchildi(true); }} className={`fz-btn min-h-[44px] sm:min-h-0 ${korinishTuri === k ? 'fz-btn--primary' : ''}`}>{nom}</button>
          ))}
        </div>
        {/* Yashiriladi, olib tashlanmaydi: obyektga kirib qaytganda hisoblangan qatorlar yo'qolmaydi. */}
        {kompaniyaOchildi && <div hidden={korinishTuri !== 'kompaniya'}>
          <M29Kompaniya key={companyId} kompaniyaId={companyId} kompaniyaNomi={pudratchi} obyektlar={objects} boshOy={davr || bugunToshkent().slice(0, 7)} onOch={(o, d) => {
            setObjectId(String(o)); workspace.setObjectId(o); setDavr(d); setKorinishTuri('obyekt');
          }} />
        </div>}
        <div className={korinishTuri === 'obyekt' ? 'flex flex-col gap-3' : 'hidden'}>
        <section className="fz-card grid gap-3 p-3 sm:grid-cols-[minmax(220px,2fr)_minmax(160px,1fr)_auto]">
          <label className="text-[12px] font-medium text-text-dim">{t('Obyekt')}
            <select aria-label={t('Obyekt')} value={objectId} onChange={(e) => { setObjectId(e.target.value); workspace.setObjectId(e.target.value ? Number(e.target.value) : null); }}
              className="mt-1 block h-11 w-full px-2 text-[13px] sm:h-8">
              <option value="">{t('Tanlang')}</option><ObyektOptionlari obyektlar={objects} />
            </select>
          </label>
          <label className="text-[12px] font-medium text-text-dim">{t('Oy')}
            <select aria-label={t('Oy')} value={davr} onChange={(e) => setDavr(e.target.value)} disabled={!oylar.length}
              className="mt-1 block h-11 w-full px-2 text-[13px] sm:h-8">
              {!oylar.length && <option value="">—</option>}
              {oylar.map((o) => <option key={o} value={o}>{oyNomi(o)}</option>)}
            </select>
          </label>
          <div className="flex flex-wrap items-end gap-2">
            <button type="button" className="fz-btn fz-btn--ghost" disabled={!objectId || busy} onClick={() => void yukla(oid)}><RefreshCw className={busy ? 'animate-spin' : ''} /> {t('Yangilash')}</button>
            {natija && <AiSon kalit="m29_holat" nom="M-29 holati" className="fz-chip">{t('{n} ta material', { n: natija.guruhlar.reduce((s, g) => s + g.materiallar.length, 0) })}</AiSon>}
            {natija && <span className="text-[11.5px] text-text-mute" data-testid="m29-asos">{t('asos: tasdiqlangan F-2, {oy}', { oy: oyNomi(davr) })}</span>}
          </div>
        </section>

        <MaterialNavbat kompaniyaId={companyId} kalit={zKalit} onTanla={(o, d) => {
          setObjectId(String(o)); workspace.setObjectId(o); if (d) setDavr(d);
        }} />
        {!objectId && <section className="fz-note fz-note--info"><Building2 /> {t('Obyektni tanlang — M-29 norma va sklad chiqimini shu obyekt bo‘yicha taqqoslaydi.')}</section>}
        {busy && <LoadingState rows={8} columns={5} />}
        {xato && <ErrorState reason={xato} onRetry={objectId ? () => void yukla(oid) : undefined} />}
        {ogoh && !boshObyekt && <section className="fz-note fz-note--warn"><AlertTriangle /> {ogoh}</section>}
        {boshObyekt && (
          <EmptyState testId="m29-bosh" title={t('M-29 uchun ma’lumot yo‘q')}
            hint={t('Bu obyektda tasdiqlangan F2 ham, sklad harakati ham yo‘q. Avval F2 aktini tasdiqlang (norma shundan olinadi) va obyekt skladiga kirim/chiqim kiriting.')} />
        )}
        {/* Egasi 2026-10-21 (ADR-3): ombor Fakt bilan emas — shu davr uchun bajarilgan M-29 bilan kamayadi. */}
        {natija && objectId && davr && (
          <M29Chiqim key={`${oid}|${davr}|${zKalit}`} kompaniyaId={companyId} obyektId={oid} davr={davr}
            materiallar={natija.guruhlar.flatMap((g) => g.materiallar)} onYangilandi={() => { setZKalit((k) => k + 1); void yukla(oid); }}
            zanjir={{ ochiq: zanjir.ochiqSpisaniya, yoqilmagan: zanjir.yoqilmagan, onYuborildi: () => setZKalit((k) => k + 1) }} />
        )}
        {natija && kirish && objectId && (
          <M29Solishtiruv kompaniyaId={companyId} obyektId={oid} kirish={kirish} natija={natija} obyektNom={obyektNom} pudratchi={pudratchi} imzo={tomonlar} yangilash={zKalit} />
        )}
        {objectId && davr && (
          <ObyektMaterial kompaniyaId={companyId} obyektId={oid} obyektNom={obyektNom} davr={davr} kalit={zKalit} onHolat={zanjirHolat}
            onYangilandi={() => { setZKalit((k) => k + 1); void yukla(oid); }} />
        )}

        {natija && <M29Korinish natija={natija} obyektId={oid} kompaniyaId={companyId} sinonimlar={kirish?.sinonimlar} yangilash={zKalit} />}

        {objectId && (
          <section className="fz-panel" aria-label={t('Hujjat imzolari')}>
            <div className="fz-panel__h"><span className="inline-flex items-center gap-1.5"><FileSignature size={13} />{t('Excel М-29 imzo tomonlari')}</span></div>
            <HujjatTomonlariPanel qiymat={tomonlar} onChange={setTomonlar} tafsilot={imzoTafsilot} />
          </section>
        )}
        </div>
      </div>
    </Sahifa></>
  );
}

export default function M29Native() {
  const { joriy, yuklanmoqda } = useKompaniya();
  const smetaOqiydi = useRuxsat('smeta.read');
  const f2Oqiydi = useRuxsat('f2.read');
  if (yuklanmoqda) return <p className="p-6 text-text-dim">{t('Kompaniya yuklanmoqda…')}</p>;
  if (!joriy?.id) return <p className="p-6 text-text-dim">{t('Kompaniyani tanlang.')}</p>;
  /* Rasmiy M-29 smeta va F-2 dan tuziladi. Ular ochiq bo'lmagan odam (omborchi) o'z qismini ko'radi: me'yor va chiqim, kirim tasdig'i, spisaniya imzosi. */
  if (!smetaOqiydi || !f2Oqiydi) return <M29Ombor key={joriy.id} kompaniyaId={joriy.id} />;
  return <Sessiya key={joriy.id} companyId={joriy.id} />;
}
