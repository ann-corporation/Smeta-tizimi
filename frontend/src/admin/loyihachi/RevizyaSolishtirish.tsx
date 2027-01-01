/**
 * Ikki revizyani solishtirish: PDF va rasm — yonma-yon yoki ustma-ust (shaffoflik surgichi bilan); chizib bo'lmaydigan fayl (DWG va boshqalar) —
 * ma'lumotlar va komplekt varaqlari farqi. Fayl faqat mavjud yuklab olish yo'lidan (`faylOl`: ruxsat serverda), pdf.js — `chizma-pdf` orqali.
 * Tizim chizmadagi farqni o'zi topmaydi: faqat ko'rsatadi.
 */
import { useCallback, useEffect, useLayoutEffect, useMemo, useRef, useState, type CSSProperties } from 'react';
import { createPortal } from 'react-dom';
import { ChevronLeft, ChevronRight, Columns2, Download, Layers, X } from 'lucide-react';
import { t } from '../../i18n/til';
import { hujjatYuklabOlishUrl } from '../../api/t2-hujjat-canonical';
import type { RevizyaKorinishi, ToplamKorinishi } from '../../api/t2-loyihachi';
import { pdfOch, type PdfHujjat } from '../../lib/loyihachi/chizma-pdf';
import { FARQ_NOMI, type FarqTuri } from '../../lib/loyihachi/reviziya-farq';
import { chiqarilgan, royxatFarqi, solishtiriladigan, sukutJuftlik, type RoyxatQatori } from '../../lib/loyihachi/revizya-solishtirish';
import { Holat, Masshtab, Tugma } from '../../umumiy/koruvchi/Asboblar';
import { faylOl, manbaXatoMatni } from '../../umumiy/koruvchi/manba';
import { formatAniqla, kengaytma } from '../../umumiy/koruvchi/turlar';
import '../../umumiy/koruvchi/koruvchi.css';
import { sana } from '../zakazchik/tomon-yordam';

type Ochiq = { tur: 'pdf'; doc: PdfHujjat; betlar: number } | { tur: 'rasm'; url: string; betlar: 1 };
type Manba = Ochiq | { tur: 'yuklanmoqda' } | { tur: 'fayl_yoq' } | { tur: 'chizilmaydi' } | { tur: 'xato'; matn: string };
const chizildi = (m: Manba): m is Ochiq => m.tur === 'pdf' || m.tur === 'rasm';

/** Bitta revizya faylini ochadi. Nomidan chizib bo'lmasligi ko'rinsa — yuklab olinmaydi. */
function useManba(r: RevizyaKorinishi | null): { m: Manba; qayta: () => void } {
  const [m, setM] = useState<Manba>({ tur: 'yuklanmoqda' });
  const [urinish, setUrinish] = useState(0);
  const id = r?.document_id ?? null, nom = r?.fayl ?? '';
  useEffect(() => {
    if (id == null) { setM({ tur: 'fayl_yoq' }); return; }
    const taxmin = formatAniqla(nom).format;
    if (kengaytma(nom) && taxmin !== 'pdf' && taxmin !== 'rasm') { setM({ tur: 'chizilmaydi' }); return; }
    const bekor = new AbortController();
    let doc: PdfHujjat | null = null, url: string | null = null;
    setM({ tur: 'yuklanmoqda' });
    void (async () => {
      let y: Awaited<ReturnType<typeof faylOl>>;
      try { y = await faylOl({ url: hujjatYuklabOlishUrl(id), nom, kalit: `doc:${id}` }, bekor.signal); } catch (e) {
        if (!bekor.signal.aborted) setM({ tur: 'xato', matn: manbaXatoMatni(e) });
        return;
      }
      if (bekor.signal.aborted) return;
      if (!y.bayt.length) { setM({ tur: 'xato', matn: t('Fayl bo‘sh (0 bayt) — ko‘rsatadigan narsa yo‘q.') }); return; }
      const f = formatAniqla(nom || y.nom || '', y.mime, y.bayt);
      if (f.format === 'rasm') { url = URL.createObjectURL(new Blob([y.bayt as BlobPart], { type: f.mime })); setM({ tur: 'rasm', url, betlar: 1 }); return; }
      if (f.format !== 'pdf') { setM({ tur: 'chizilmaydi' }); return; }
      try {
        doc = (await pdfOch(y.bayt.slice().buffer as ArrayBuffer)).doc;
        if (bekor.signal.aborted) { void doc.destroy(); return; }
        setM({ tur: 'pdf', doc, betlar: doc.numPages });
      } catch (e) {
        if (!bekor.signal.aborted) setM({ tur: 'xato', matn: (e as { name?: string })?.name === 'PasswordException' ? t('Bu PDF parol bilan himoyalangan — ichida ochib bo‘lmaydi.') : t('PDF faylni o‘qib bo‘lmadi: fayl shikastlangan bo‘lishi mumkin.') });
      }
    })();
    return () => { bekor.abort(); void doc?.destroy(); if (url) URL.revokeObjectURL(url); };
  }, [id, nom, urinish]);
  return { m, qayta: useCallback(() => setUrinish((n) => n + 1), []) };
}

/** Bitta bet, berilgan enda. Bet bu revizyada bo'lmasa — bo'sh qog'oz emas, sababi yoziladi. */
function Bet({ m, bet, eni, revizya, uslub }: { m: Ochiq; bet: number; eni: number; revizya: number; uslub?: CSSProperties }) {
  const tuval = useRef<HTMLCanvasElement>(null);
  const [xato, setXato] = useState(false);
  const doc = m.tur === 'pdf' ? m.doc : null;
  const bor = bet <= m.betlar;
  useEffect(() => {
    if (!doc || !bor) return;
    let bekor = false; let vazifa: { cancel(): void } | null = null;
    setXato(false);
    void (async () => {
      const p = await doc.getPage(bet);
      const c = tuval.current; if (bekor || !c) return;
      const vp = p.getViewport({ scale: eni / p.getViewport({ scale: 1 }).width });
      // Telefonda xotira tugamasin: tuval 12 mln pikseldan oshmaydi.
      const z = Math.min(window.devicePixelRatio || 1, 2, Math.sqrt(12e6 / (vp.width * vp.height)));
      c.width = Math.floor(vp.width * z); c.height = Math.floor(vp.height * z);
      c.style.height = `${vp.height}px`;
      const r = p.render({ canvas: c, viewport: vp, transform: z !== 1 ? [z, 0, 0, z, 0, 0] : undefined });
      vazifa = r;
      await r.promise;
    })().catch((e: { name?: string }) => { if (!bekor && e?.name !== 'RenderingCancelledException') setXato(true); });
    return () => { bekor = true; vazifa?.cancel(); };
  }, [doc, bor, bet, eni]);
  if (!bor || xato) return (
    <p role="status" className="grid place-items-center bg-surface-2 p-4 text-center text-xs text-text" style={{ ...uslub, width: eni, minHeight: 120 }}>
      {xato ? t('Bu sahifani chizib bo‘lmadi.') : t('rev. {rev} da {bet}-bet yo‘q (jami {jami} bet)', { rev: revizya, bet, jami: m.betlar })}</p>);
  return m.tur === 'rasm'
    ? <img src={m.url} alt={`rev. ${revizya}`} draggable={false} onError={() => setXato(true)} style={{ ...uslub, width: eni, maxWidth: 'none', display: 'block' }} />
    : <canvas ref={tuval} role="img" aria-label={`rev. ${revizya}, ${bet}`} style={{ ...uslub, width: eni, display: 'block', background: '#fff' }} />;
}

function Kutish({ m, qayta, r }: { m: Manba; qayta: () => void; r: RevizyaKorinishi }) {
  if (m.tur === 'yuklanmoqda') return <Holat>{t('Yuklanmoqda…')}</Holat>;
  if (m.tur === 'fayl_yoq') return <Holat>{t('rev. {rev}: fayl biriktirilmagan', { rev: r.revizya })}</Holat>;
  if (m.tur === 'chizilmaydi') return <Holat>{t('rev. {rev}: bu formatni bu yerda chizib bo‘lmaydi', { rev: r.revizya })}</Holat>;
  if (m.tur === 'xato') return <div role="alert" className="kv-holat flex-col gap-2"><span>rev. {r.revizya}: {m.matn}</span><button type="button" className="fz-btn fz-btn--sm" onClick={qayta}>{t('Qayta urinish')}</button></div>;
  return null;
}

const RANG: Record<FarqTuri, string> = { yangi: 'text-ok', ozgargan: 'text-warn', bekor: 'text-danger', ozgarishsiz: 'text-text-dim' };

function Malumotlar({ eski, yangi, royxat, egasi }: { egasi: boolean; eski: RevizyaKorinishi; yangi: RevizyaKorinishi; royxat: RoyxatQatori[] }) {
  const qator = (nom: string, f: (r: RevizyaKorinishi) => string | null) => <tr key={nom}><th scope="row" className="pr-2 text-left font-normal text-text-dim">{nom}</th><td>{f(eski) || '—'}</td><td>{f(yangi) || '—'}</td></tr>;
  const ozgargan = royxat.filter((q) => q.tur !== 'ozgarishsiz');
  return (
    <div className="space-y-3 text-xs">
      <div className="overflow-x-auto"><table className="w-full [&_td]:break-words [&_td]:p-1 [&_td]:align-top [&_th]:p-1 [&_th]:align-top" data-testid="revizya-malumot">
        <thead><tr><th /><th className="text-left">rev. {eski.revizya}</th><th className="text-left">rev. {yangi.revizya}</th></tr></thead>
        <tbody>
          {qator(t('Fayl'), (r) => r.fayl)}
          {qator(t('Format'), (r) => kengaytma(r.fayl ?? '').toUpperCase())}
          {qator(t('Chiqarilgan sana'), (r) => (chiqarilgan(r, egasi) ? sana(chiqarilgan(r, egasi)!) : t('hali chiqarilmagan')))}
          {qator(t('Nima o‘zgardi'), (r) => r.ozgarish_izohi)}
          {qator(t('Smetaga ta’siri'), (r) => r.taasir_izoh)}
        </tbody></table></div>
      <div data-testid="royxat-farqi">
        <div className="font-semibold">{t('Komplekt varaqlari farqi')}</div>
        {ozgargan.length === 0 ? <p className="text-text-dim">{t('Bu ikki sana orasida komplektda varaq qo‘shilmagan, o‘zgarmagan va bekor qilinmagan.')}</p>
          : <ul className="mt-1 space-y-1">{ozgargan.map((q) => (
            <li key={q.toplamId} className="flex flex-wrap gap-2"><b>{q.varaq}</b>{q.nom && <span>{q.nom}</span>}<span className={RANG[q.tur]}>{t(FARQ_NOMI[q.tur])}</span>
              {q.tur === 'ozgargan' && <span className="text-text-dim">rev. {q.eskiRev} → {q.yangiRev}</span>}{q.tur === 'yangi' && <span className="text-text-dim">rev. {q.yangiRev}</span>}</li>))}</ul>}
        <p className="mt-1 text-text-dim">{t('O‘zgarishsiz varaq: {n} ta. Reyestr sanalari bo‘yicha; bekor qilingan sana reyestrda saqlanmaydi.', { n: royxat.length - ozgargan.length })}</p>
      </div>
    </div>
  );
}

export default function RevizyaSolishtirish({ toplam, toplamlar, yangiId, onYop }: { toplam: ToplamKorinishi; toplamlar: ToplamKorinishi[]; yangiId?: number | null; onYop: () => void }) {
  const variantlar = useMemo(() => solishtiriladigan(toplam), [toplam]);
  const [juft, setJuft] = useState(() => sukutJuftlik(toplam, yangiId));
  const [rejim, setRejim] = useState<'yonma' | 'ustma'>('yonma');
  const [shaffof, setShaffof] = useState(50);
  const [farqRang, setFarqRang] = useState(false);
  const [betlar, setBetlar] = useState<[number, number]>([1, 1]);
  const [masshtab, setMasshtab] = useState(1);
  const [en, setEn] = useState(360);
  const oyna = useRef<HTMLDivElement>(null);
  const maydon = useRef<HTMLDivElement>(null);
  const eski = variantlar.find((r) => r.id === juft?.eski) ?? null, yangi = variantlar.find((r) => r.id === juft?.yangi) ?? null;
  const E = useManba(eski), Y = useManba(yangi);
  const ikkalasi = chizildi(E.m) && chizildi(Y.m);
  const engKop = Math.max(chizildi(E.m) ? E.m.betlar : 1, chizildi(Y.m) ? Y.m.betlar : 1);
  const chizilmaydi = E.m.tur === 'chizilmaydi' || Y.m.tur === 'chizilmaydi';
  const royxat = useMemo(() => (eski && yangi ? royxatFarqi(toplamlar, toplam, eski, yangi) : []), [toplamlar, toplam, eski, yangi]);
  const sur = useCallback((d: number) => setBetlar(([a, b]) => { const s = (x: number) => Math.min(engKop, Math.max(1, x + d)); return [s(a), s(b)]; }), [engKop]);
  useEffect(() => { setBetlar([1, 1]); }, [juft?.eski, juft?.yangi]);

  const yop = useRef(onYop); yop.current = onYop;
  /* Bitta betli chizmada PageUp/PageDown brauzerning o'z surishi bo'lib qoladi. */
  const surish = useRef<((d: number) => void) | null>(null); surish.current = engKop > 1 ? sur : null;
  useEffect(() => {
    const oldingi = document.activeElement as HTMLElement | null;
    const asl = document.body.style.overflow;
    document.body.style.overflow = 'hidden';
    oyna.current?.focus();
    const tugma = (e: KeyboardEvent) => {
      const el = oyna.current; if (!el) return;
      if (e.key === 'Escape') { e.preventDefault(); e.stopPropagation(); yop.current(); return; }
      const kiritma = e.target instanceof Element && !!e.target.closest('input, select, textarea');
      if (!kiritma && surish.current && !e.ctrlKey && !e.metaKey && !e.altKey && (e.key === 'PageDown' || e.key === 'PageUp')) { e.preventDefault(); surish.current(e.key === 'PageDown' ? 1 : -1); return; }
      if (e.key !== 'Tab') return;
      const f = [...el.querySelectorAll<HTMLElement>('button:not(:disabled), a[href], input:not(:disabled), select:not(:disabled), summary, [tabindex="0"]')];
      if (!f.length) return;
      if (e.shiftKey && (document.activeElement === f[0] || document.activeElement === el)) { e.preventDefault(); f[f.length - 1].focus(); }
      else if (!e.shiftKey && document.activeElement === f[f.length - 1]) { e.preventDefault(); f[0].focus(); }
    };
    window.addEventListener('keydown', tugma, true);
    return () => { window.removeEventListener('keydown', tugma, true); document.body.style.overflow = asl; oldingi?.focus?.(); };
  }, []);

  useLayoutEffect(() => {
    const el = maydon.current; if (!el) return;
    const olch = () => setEn(el.clientWidth || 360);
    olch();
    const k = typeof ResizeObserver === 'function' ? new ResizeObserver(olch) : null;
    k?.observe(el);
    return () => k?.disconnect();
  }, []);

  /* Yonma-yon: ikkala maydon birga suriladi (nisbat bo'yicha - varaq o'lchamlari har xil bo'lishi mumkin). */
  const juftMaydon = useRef<[HTMLDivElement | null, HTMLDivElement | null]>([null, null]);
  const kim = useRef<number | null>(null);
  const birga = (i: 0 | 1, a: HTMLDivElement) => {
    if (kim.current != null && kim.current !== i) { kim.current = null; return; }
    const b = juftMaydon.current[1 - i]; if (!b) return;
    const y = (a.scrollTop / Math.max(1, a.scrollHeight - a.clientHeight)) * (b.scrollHeight - b.clientHeight);
    const x = (a.scrollLeft / Math.max(1, a.scrollWidth - a.clientWidth)) * (b.scrollWidth - b.clientWidth);
    if (Math.abs(b.scrollTop - y) < 1 && Math.abs(b.scrollLeft - x) < 1) return;
    kim.current = i; b.scrollTop = y; b.scrollLeft = x;
  };

  if (!eski || !yangi || !juft) return null;
  const yon = en >= 640;
  const betEni = Math.max(120, Math.floor((rejim === 'yonma' && yon ? (en - 12) / 2 : en) * masshtab));
  const nom = `${toplam.marka}-${toplam.varaq}`;
  const revTanlov = (yorliq: string, qiymat: number, kalit: 'eski' | 'yangi') => (
    <label className="flex min-w-0 items-center gap-1 text-xs"><span className="text-text-dim">{yorliq}</span>
      {/* Eski tomonda faqat pastroq, yangi tomonda faqat yuqoriroq revizyalar: juftlik teskari bo'lib qolmaydi. */}
      <select className="min-h-9 px-1 text-[13px]" value={qiymat} onChange={(e) => { const v = Number(e.target.value); setJuft((j) => (j ? { ...j, [kalit]: v } : j)); }}>
        {variantlar.filter((r) => (kalit === 'eski' ? r.revizya < yangi.revizya : r.revizya > eski.revizya)).map((r) => <option key={r.id} value={r.id}>rev. {r.revizya}{r.holat === 'qoralama' ? ` (${t('qoralama')})` : ''}</option>)}</select></label>);
  const betTanlov = (i: 0 | 1, m: Ochiq, r: RevizyaKorinishi) => m.betlar > 1 && (
    <label className="flex items-center gap-1 text-xs"><span className="text-text-dim">rev. {r.revizya}:</span>
      <select aria-label={t('rev. {rev} beti', { rev: r.revizya })} className="min-h-9 px-1 text-[13px]" value={Math.min(betlar[i], m.betlar)} onChange={(e) => { const v = Number(e.target.value); setBetlar((b) => (i === 0 ? [v, b[1]] : [b[0], v])); }}>
        {Array.from({ length: m.betlar }, (_, k) => <option key={k} value={k + 1}>{k + 1} / {m.betlar}</option>)}</select></label>);
  const yuklab = (r: RevizyaKorinishi) => r.document_id != null && (
    <a className="fz-btn fz-btn--sm" href={hujjatYuklabOlishUrl(r.document_id)} download={r.fayl ?? undefined}><Download size={13} aria-hidden="true" /> rev. {r.revizya}</a>);

  return createPortal(
    <div ref={oyna} tabIndex={-1} role="dialog" aria-modal="true" aria-label={t('{varaq}: revizyalarni solishtirish', { varaq: nom })} data-testid="revizya-solishtirish" className="kv-oyna">
      <div className="kv-panel">
        <header className="kv-bosh-qator flex-wrap">
          <button type="button" className="kv-tugma" aria-label={t('Yopish')} title={`${t('Yopish')} (Esc)`} onClick={onYop}><X size={18} /></button>
          <b className="min-w-0 truncate text-[15px]">{nom}</b>
          {revTanlov(t('Eski'), eski.id, 'eski')}{revTanlov(t('Yangi'), yangi.id, 'yangi')}
        </header>
        {ikkalasi && (
          <div className="kv-asbob" role="toolbar" aria-label={t('Solishtirish asboblari')}>
            <div className="kv-guruh">
              <button type="button" className="fz-btn fz-btn--sm min-h-9" aria-pressed={rejim === 'yonma'} onClick={() => setRejim('yonma')}><Columns2 size={14} aria-hidden="true" /> {t('Yonma-yon')}</button>
              <button type="button" className="fz-btn fz-btn--sm min-h-9" aria-pressed={rejim === 'ustma'} onClick={() => setRejim('ustma')}><Layers size={14} aria-hidden="true" /> {t('Ustma-ust')}</button>
            </div>
            {rejim === 'ustma' && <>
              <label className="flex items-center gap-2 text-xs">rev. {eski.revizya}
                <input type="range" min={0} max={100} step={5} value={shaffof} disabled={farqRang} aria-label={t('Yangi revizya ko‘rinishi, %')} onChange={(e) => setShaffof(Number(e.target.value))} />rev. {yangi.revizya}</label>
              <label className="flex min-h-9 items-center gap-1 text-xs"><input type="checkbox" checked={farqRang} onChange={(e) => setFarqRang(e.target.checked)} />{t('Faqat farqni ko‘rsatish')}</label>
            </>}
            {engKop > 1 && <div className="kv-guruh">
              <Tugma nom={t('Oldingi bet')} bos={() => sur(-1)} ochiq={Math.max(...betlar) > 1}><ChevronLeft size={16} /></Tugma>
              {chizildi(E.m) && betTanlov(0, E.m, eski)}{chizildi(Y.m) && betTanlov(1, Y.m, yangi)}
              <Tugma nom={t('Keyingi bet')} bos={() => sur(1)} ochiq={Math.min(...betlar) < engKop}><ChevronRight size={16} /></Tugma>
            </div>}
            <Masshtab qiymat={masshtab} onKatta={(n) => setMasshtab((x) => Math.min(6, Math.max(0.5, x * n)))} onAsl={() => setMasshtab(1)} aslNom={t('Eni bo‘yicha')} />
          </div>)}
        {ikkalasi && chizildi(E.m) && chizildi(Y.m) && E.m.betlar !== Y.m.betlar && (
          <p role="status" className="kv-ogoh">{t('Betlar soni har xil: rev. {a} — {x} bet, rev. {b} — {y} bet. Betlarni har revizyada alohida tanlang.', { a: eski.revizya, x: E.m.betlar, b: yangi.revizya, y: Y.m.betlar })}</p>)}
        <div ref={maydon} className="flex min-h-0 flex-1 flex-col overflow-auto">
          {ikkalasi && chizildi(E.m) && chizildi(Y.m) ? (rejim === 'yonma'
            ? <div className={`grid min-h-0 flex-1 gap-3 ${yon ? 'grid-cols-2' : 'grid-cols-1 grid-rows-2'}`} data-testid="yonma-yon">
                {([[E.m, eski], [Y.m, yangi]] as const).map(([m, r], i) => (
                  <figure key={r.id} className="m-0 flex min-h-0 min-w-0 flex-col"><figcaption className="px-2 py-1 text-xs font-semibold">{i === 0 ? t('Eski') : t('Yangi')}: rev. {r.revizya}</figcaption>
                    <div ref={(el) => { juftMaydon.current[i] = el; }} tabIndex={0} aria-label={`rev. ${r.revizya}`} className="min-h-0 flex-1 overflow-auto bg-surface-3" onScroll={(e) => birga(i as 0 | 1, e.currentTarget)}><Bet m={m} bet={betlar[i]} eni={betEni} revizya={r.revizya} /></div></figure>))}
              </div>
            : <div tabIndex={0} aria-label={t('Ustma-ust')} className="min-h-0 flex-1 overflow-auto bg-surface-3" data-testid="ustma-ust">
                <div style={{ position: 'relative', width: betEni, isolation: 'isolate', background: '#fff', filter: farqRang ? 'invert(1)' : undefined }}>
                  <Bet m={E.m} bet={betlar[0]} eni={betEni} revizya={eski.revizya} />
                  <Bet m={Y.m} bet={betlar[1]} eni={betEni} revizya={yangi.revizya} uslub={{ position: 'absolute', left: 0, top: 0, opacity: farqRang ? 1 : shaffof / 100, mixBlendMode: farqRang ? 'difference' : undefined }} />
                </div></div>)
            : (
              <div className="mx-auto w-full max-w-3xl space-y-3 p-3">
                {chizilmaydi && <p role="status" className="rounded border border-warn px-3 py-2 text-sm">{t('Bu formatdagi chizmani shu yerda solishtirib bo‘lmaydi (DWG va shunga o‘xshash fayllar chizilmaydi). Quyida faqat revizya ma’lumotlari va varaqlar ro‘yxati farqi. Chizmaning o‘zini solishtirish uchun ikkala revizyani PDF qilib yuklang yoki fayllarni yuklab, chizma dasturida oching.')}</p>}
                {!chizilmaydi && <div className="grid gap-2 sm:grid-cols-2">
                  {chizildi(E.m) ? <Holat>rev. {eski.revizya}: {t('tayyor')}</Holat> : <Kutish m={E.m} qayta={E.qayta} r={eski} />}
                  {chizildi(Y.m) ? <Holat>rev. {yangi.revizya}: {t('tayyor')}</Holat> : <Kutish m={Y.m} qayta={Y.qayta} r={yangi} />}</div>}
                <div className="flex flex-wrap gap-2">{yuklab(eski)}{yuklab(yangi)}</div>
                <Malumotlar egasi={toplam.egasi} eski={eski} yangi={yangi} royxat={royxat} />
              </div>)}
        </div>
        {ikkalasi && <details className="max-h-[45vh] overflow-auto px-3 py-2 text-xs"><summary className="cursor-pointer font-semibold">{t('Revizya ma’lumotlari va varaqlar farqi')}</summary><Malumotlar egasi={toplam.egasi} eski={eski} yangi={yangi} royxat={royxat} /></details>}
        {ikkalasi && <p className="px-3 pb-2 text-[11px] text-text-dim">{t('Tizim chizmadagi farqni o‘zi aniqlamaydi — ko‘z bilan solishtiring.')}</p>}
      </div>
    </div>, document.body);
}
