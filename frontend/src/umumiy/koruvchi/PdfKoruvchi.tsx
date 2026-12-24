/**
 * PDF: faqat ko'rinayotgan sahifalar chiziladi (300 betlik fayl ham qotmaydi), eni bo'yicha moslash, Ctrl+g'ildirak / pinch, matnni belgilash.
 * pdf.js o'z ishchisida (worker) ishlaydi; hujjatdagi skript va havolalar bajarilmaydi (annotatsiya qatlami chizilmaydi, eval o'chiq).
 */
import { useEffect, useLayoutEffect, useMemo, useRef, useState } from 'react';
import { ChevronDown, ChevronUp, MoveHorizontal } from 'lucide-react';
import type { PDFDocumentProxy, PDFPageProxy } from 'pdfjs-dist';
import { t } from '../../i18n/til';
import { Holat, Masshtab, Tugma } from './Asboblar';
import { useIshora } from './ishora';
import { natijaOl } from './kesh';
import type { RendererProps } from './renderer';
import { chegarala, indeksTop, joylar, langarScroll, oraliqTop } from './virtual';

type Lib = typeof import('pdfjs-dist');
let libKesh: Promise<Lib> | null = null;
function pdfLib(): Promise<Lib> {
  libKesh ??= (async () => {
    const lib = await import('pdfjs-dist');
    const worker = await import('pdfjs-dist/build/pdf.worker.min.mjs?url');
    lib.GlobalWorkerOptions.workerSrc = worker.default;
    return lib;
  })();
  libKesh.catch(() => { libKesh = null; });
  return libKesh;
}

const BOSHLIQ = 12;

function Sahifa({ lib, doc, n, koef, y, w, h, onOlcham }: { lib: Lib; doc: PDFDocumentProxy; n: number; koef: number; y: number; w: number; h: number; onOlcham(n: number, w: number, h: number): void }) {
  const tuval = useRef<HTMLCanvasElement>(null);
  const matn = useRef<HTMLDivElement>(null);
  const [xato, setXato] = useState(false);
  useEffect(() => {
    let bekor = false;
    let vazifa: { cancel(): void } | null = null;
    let qatlam: { cancel(): void } | null = null;
    let sahifa: PDFPageProxy | null = null;
    void (async () => {
      sahifa = await doc.getPage(n);
      if (bekor) return;
      const asl = sahifa.getViewport({ scale: 1 });
      onOlcham(n, asl.width, asl.height);
      const korinish = sahifa.getViewport({ scale: koef });
      const c = tuval.current; if (!c) return;
      // Juda katta tuval telefonda xotirani tugatadi — 12 mln piksel bilan chegaralanadi.
      const zichlik = Math.min(window.devicePixelRatio || 1, 2, Math.sqrt(12e6 / (korinish.width * korinish.height)));
      c.width = Math.floor(korinish.width * zichlik); c.height = Math.floor(korinish.height * zichlik);
      const r = sahifa.render({ canvas: c, viewport: korinish, transform: zichlik !== 1 ? [zichlik, 0, 0, zichlik, 0, 0] : undefined });
      vazifa = r;
      await r.promise;
      const m = matn.current; if (!m || bekor) return;
      m.replaceChildren();
      m.style.setProperty('--total-scale-factor', String(koef));
      m.style.setProperty('--scale-factor', String(koef));
      const tl = new lib.TextLayer({ textContentSource: sahifa.streamTextContent(), container: m, viewport: korinish });
      qatlam = tl;
      await tl.render();
    })().catch((e: { name?: string }) => { if (!bekor && e?.name !== 'RenderingCancelledException' && e?.name !== 'AbortException') setXato(true); });
    return () => { bekor = true; vazifa?.cancel(); qatlam?.cancel(); };
  }, [lib, doc, n, koef, onOlcham]);
  return (
    <div className="kv-sahifa" style={{ top: y, width: w, height: h }} data-sahifa={n}>
      <canvas ref={tuval} style={{ width: w, height: h }} />
      <div ref={matn} className="kv-matn" data-matn="" />
      {xato && <p className="kv-sahifa__xato" role="alert">{t('Bu sahifani chizib bo‘lmadi.')}</p>}
    </div>
  );
}

export default function PdfKoruvchi({ yozuv, onXato }: RendererProps) {
  const [holat, setHolat] = useState<{ lib: Lib; doc: PDFDocumentProxy; asos: { w: number; h: number } } | null>(null);
  const [olchamlar, setOlchamlar] = useState<Map<number, { w: number; h: number }>>(new Map());
  const [masshtab, setMasshtab] = useState<number | null>(null); // null = eni bo'yicha
  const [joy, setJoy] = useState({ top: 0, h: 600, w: 800 });
  const [sahifaMatn, setSahifaMatn] = useState<string | null>(null);
  const oyna = useRef<HTMLDivElement>(null);
  const langar = useRef<{ left: number; top: number } | null>(null);

  useEffect(() => {
    let bekor = false;
    void natijaOl(yozuv, async () => {
      const lib = await pdfLib();
      // pdf.js buferni ishchiga o'tkazadi (detach) — keshdagi nusxa butun qolishi uchun nusxa beriladi.
      const vazifa = lib.getDocument({ data: yozuv.bayt.slice(), isEvalSupported: false, enableXfa: false });
      const doc = await vazifa.promise;
      const v = (await doc.getPage(1)).getViewport({ scale: 1 });
      yozuv.tozala = () => { void vazifa.destroy(); };
      return { lib, doc, asos: { w: v.width, h: v.height } };
    }).then((x) => { if (!bekor) setHolat(x); }, (e: { name?: string }) => { if (!bekor) onXato(e?.name === 'PasswordException' ? t('Bu PDF parol bilan himoyalangan — ichida ochib bo‘lmaydi.') : t('PDF faylni o‘qib bo‘lmadi: fayl shikastlangan bo‘lishi mumkin.')); });
    return () => { bekor = true; };
  }, [yozuv, onXato]);

  useLayoutEffect(() => {
    const el = oyna.current; if (!el) return;
    const olch = () => setJoy({ top: el.scrollTop, h: el.clientHeight || 600, w: el.clientWidth || 800 });
    olch();
    el.addEventListener('scroll', olch, { passive: true });
    const kuzat = typeof ResizeObserver === 'function' ? new ResizeObserver(olch) : null;
    kuzat?.observe(el);
    return () => { el.removeEventListener('scroll', olch); kuzat?.disconnect(); };
  }, [holat]);

  const soni = holat?.doc.numPages ?? 0;
  const olcham = (i: number) => olchamlar.get(i + 1) ?? holat!.asos;
  const engKeng = holat ? Math.max(holat.asos.w, ...[...olchamlar.values()].map((o) => o.w)) : 600;
  const moslash = chegarala((joy.w - 2 * BOSHLIQ) / engKeng, 0.1, 3);
  const koef = masshtab ?? moslash;
  const y = useMemo(() => {
    if (!holat) return new Float64Array(1);
    return joylar(Array.from({ length: soni }, (_, i) => (olchamlar.get(i + 1) ?? holat.asos).h * koef), 1, BOSHLIQ);
  }, [holat, soni, olchamlar, koef]);
  const [a, b] = oraliqTop(y, joy.top, joy.h, 1);
  const hozirgi = soni ? indeksTop(y, joy.top + joy.h / 2) + 1 : 0;

  const onOlcham = useMemo(() => (n: number, w: number, h: number) => setOlchamlar((m) => {
    const bor = m.get(n);
    if (bor && bor.w === w && bor.h === h) return m;
    return new Map(m).set(n, { w, h });
  }), []);

  const kattalashtir = (nisbat: number, x?: number, yy?: number) => {
    const el = oyna.current; if (!el) return;
    const yangi = chegarala(koef * nisbat, 0.25, 6);
    const px = x ?? el.clientWidth / 2, py = yy ?? el.clientHeight / 2;
    langar.current = { left: langarScroll(el.scrollLeft, px, koef, yangi), top: langarScroll(el.scrollTop, py, koef, yangi) };
    setMasshtab(yangi);
  };
  useLayoutEffect(() => {
    const el = oyna.current, l = langar.current;
    if (el && l) { el.scrollLeft = l.left; el.scrollTop = l.top; langar.current = null; }
  }, [koef]);
  useIshora(oyna, { onKatta: kattalashtir, ctrlKerak: true }, !!holat);

  const otish = (n: number) => { const el = oyna.current; if (el && soni) el.scrollTop = y[chegarala(n, 1, soni) - 1]; };

  if (!holat) return <Holat>{t('PDF tayyorlanmoqda…')}</Holat>;
  return (
    <>
      <div className="kv-asbob" role="toolbar" aria-label={t('PDF asboblari')}>
        <div className="kv-guruh">
          <Tugma nom={t('Oldingi sahifa')} bos={() => otish(hozirgi - 1)} ochiq={hozirgi > 1}><ChevronUp size={16} /></Tugma>
          <input className="kv-son tabular-nums" inputMode="numeric" aria-label={t('Sahifa raqami')} value={sahifaMatn ?? String(hozirgi)}
            onChange={(e) => setSahifaMatn(e.target.value.replace(/\D/g, ''))}
            onKeyDown={(e) => { if (e.key === 'Enter') { otish(Number(sahifaMatn) || hozirgi); setSahifaMatn(null); } }} onBlur={() => setSahifaMatn(null)} />
          <span className="kv-izoh tabular-nums">/ {soni}</span>
          <Tugma nom={t('Keyingi sahifa')} bos={() => otish(hozirgi + 1)} ochiq={hozirgi < soni}><ChevronDown size={16} /></Tugma>
        </div>
        <Masshtab qiymat={koef} onKatta={kattalashtir} onAsl={() => setMasshtab(1)} aslNom={t('Asl o‘lcham')} />
        <Tugma nom={t('Eni bo‘yicha')} bos={() => setMasshtab(null)} faol={masshtab == null}><MoveHorizontal size={16} /></Tugma>
      </div>
      <div ref={oyna} className="kv-maydon kv-maydon--pdf" tabIndex={0} aria-label={t('Hujjat sahifalari')}>
        <div className="kv-varaqlar" style={{ height: y[soni], width: engKeng * koef }}>
          {Array.from({ length: Math.max(0, b - a + 1) }, (_, k) => a + k).map((i) => (
            <Sahifa key={i} lib={holat.lib} doc={holat.doc} n={i + 1} koef={koef} y={y[i]} w={olcham(i).w * koef} h={olcham(i).h * koef} onOlcham={onOlcham} />
          ))}
        </div>
      </div>
    </>
  );
}
