/**
 * Excel/CSV ko'rinishi: varaq tablari, qotirilgan sarlavha, birlashmalar, virtual qatorlar va ustunlar (20 000 qatorli smeta ham silliq).
 * Faqat o'qish. Matnlar React orqali matn sifatida chiziladi — fayldagi HTML bajarilmaydi.
 */
import { lazy, Suspense, useEffect, useLayoutEffect, useMemo, useRef, useState } from 'react';
import { ChevronDown, ChevronUp, FileSpreadsheet, Search } from 'lucide-react';
import { t } from '../../i18n/til';
import { qidiruvKaliti } from '../../i18n/lotin-kirill';
import { Holat, Masshtab, Tugma } from './Asboblar';
import { useIshora } from './ishora';
import { ishchida } from './ishchi';
import { natijaOl } from './kesh';
import type { JadvalVaraq } from './jadval-model';
import type { RendererProps } from './renderer';
import { chegarala, joylar, langarScroll, oraliqTop } from './virtual';

const QogozKorinish = lazy(() => import('../hujjat/HujjatKorinish').then((m) => ({ default: m.HujjatKorinish })));

type Joy = { top: number; left: number; h: number; w: number };

export function Katakcha({ v, y, x, koef, joy, topilgan }: { v: JadvalVaraq; y: Float64Array; x: Float64Array; koef: number; joy: { dan: number; gacha: number; udan: number; ugacha: number }; topilgan: string | null }) {
  const { dan, gacha, udan, ugacha } = joy;
  // Oynaga tegib turgan birlashmalar (boshi ko'rinmasa ham) va ular yopgan kataklar.
  const birlashgan = v.birlashmalar.filter((b) => gacha >= b.r && dan < b.r + b.rs && ugacha >= b.c && udan < b.c + b.cs);
  const yopiq = new Set<string>();
  for (const b of birlashgan) for (let r = Math.max(b.r, dan); r < Math.min(b.r + b.rs, gacha + 1); r++) for (let c = b.c; c < b.c + b.cs; c++) yopiq.add(r + ':' + c);
  const chiz = (r: number, c: number, rs: number, cs: number) => {
    const q = v.qatorlar[r];
    const matn = q.m[c] ?? '';
    return (
      <div key={r + ':' + c} role="cell" className={`kv-katak ${q.s?.includes(c) ? 'kv-katak--son' : ''} ${topilgan === r + ':' + c ? 'kv-katak--topildi' : ''}`} title={matn.length > 24 ? matn : undefined} data-matn=""
        style={{ top: y[r], left: x[c], width: x[c + cs] - x[c], height: y[r + rs] - y[r], fontSize: 12 * koef }}>
        <span>{matn}</span>
      </div>
    );
  };
  const out = [];
  for (let r = dan; r <= gacha; r++) for (let c = udan; c <= ugacha; c++) if (!yopiq.has(r + ':' + c)) out.push(chiz(r, c, 1, 1));
  for (const b of birlashgan) out.push(chiz(b.r, b.c, b.rs, b.cs));
  return <>{out}</>;
}

export function JadvalVarag({ v, koef, onKatta, nishon }: { v: JadvalVaraq; koef: number; onKatta(n: number): void; nishon: { r: number; c: number; n: number } | null }) {
  const oyna = useRef<HTMLDivElement>(null);
  const [joy, setJoy] = useState<Joy>({ top: 0, left: 0, h: 600, w: 900 });
  const y = useMemo(() => joylar(v.balandlik, koef), [v, koef]);
  const x = useMemo(() => joylar(v.ustunlar, koef), [v, koef]);

  useLayoutEffect(() => {
    const el = oyna.current; if (!el) return;
    const olch = () => setJoy({ top: el.scrollTop, left: el.scrollLeft, h: el.clientHeight || 600, w: el.clientWidth || 900 });
    olch();
    el.addEventListener('scroll', olch, { passive: true });
    const kuzat = typeof ResizeObserver === 'function' ? new ResizeObserver(olch) : null;
    kuzat?.observe(el);
    return () => { el.removeEventListener('scroll', olch); kuzat?.disconnect(); };
  }, []);

  // Qotirilgan qism oynaning yarmidan oshmasin (telefonda jadval ko'rinmay qolardi).
  let muz = v.muzlatilgan;
  while (muz > 0 && y[muz] > joy.h * 0.5) muz--;

  const oldingiKoef = useRef(koef);
  useLayoutEffect(() => {
    const el = oyna.current, e = oldingiKoef.current;
    if (el && e !== koef) { el.scrollLeft = langarScroll(el.scrollLeft, 0, e, koef); el.scrollTop = langarScroll(el.scrollTop, 0, e, koef); }
    oldingiKoef.current = koef;
  }, [koef]);
  useEffect(() => {
    const el = oyna.current;
    if (!el || !nishon) return;
    el.scrollTop = Math.max(0, y[nishon.r] - y[muz] - el.clientHeight / 3);
    el.scrollLeft = Math.max(0, x[nishon.c] - el.clientWidth / 4);
    // Faqat yangi nishonda suriladi.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [nishon]);
  useIshora(oyna, { onKatta, ctrlKerak: true });

  const [dan, gacha] = oraliqTop(y, joy.top, joy.h, 4);
  const [udan, ugacha] = oraliqTop(x, joy.left, joy.w, 1);
  const topilgan = nishon ? nishon.r + ':' + nishon.c : null;
  if (!v.qatorlar.length || !v.ustunlar.length) return <Holat>{t('Bu varaq bo‘sh.')}</Holat>;
  return (
    <div ref={oyna} className="kv-maydon kv-maydon--jadval" tabIndex={0} role="table" aria-label={v.nom} aria-rowcount={v.qatorlar.length}>
      <div className="kv-tor" style={{ width: x[v.ustunlar.length], height: y[v.qatorlar.length] }}>
        {muz > 0 && <div className="kv-qotgan" style={{ height: y[muz] }}>
          <Katakcha v={v} y={y} x={x} koef={koef} joy={{ dan: 0, gacha: muz - 1, udan, ugacha }} topilgan={topilgan} />
        </div>}
        <Katakcha v={v} y={y} x={x} koef={koef} joy={{ dan: Math.max(dan, muz), gacha, udan, ugacha }} topilgan={topilgan} />
      </div>
    </div>
  );
}

export default function JadvalKoruvchi({ fayl, nom, yozuv, tur, onXato }: RendererProps) {
  const [varaqlar, setVaraqlar] = useState<JadvalVaraq[] | null>(null);
  const [vi, setVi] = useState(0);
  const [koef, setKoef] = useState(1);
  const [soz, setSoz] = useState('');
  const [tartib, setTartib] = useState(0);
  const [qogoz, setQogoz] = useState(false);

  useEffect(() => {
    let bekor = false;
    void natijaOl(yozuv, () => ishchida(
      () => new Worker(new URL('./jadval.worker.ts', import.meta.url), { type: 'module' }),
      { bayt: yozuv.bayt, mime: tur.mime },
      async () => (await import('./jadval-model')).jadvalModel(yozuv.bayt, tur.mime),
    )).then((v) => { if (!bekor) { if (v.length) setVaraqlar(v); else onXato(t('Jadvalda ko‘rinadigan varaq yo‘q.')); } },
      () => { if (!bekor) onXato(t('Jadvalni o‘qib bo‘lmadi: fayl shikastlangan, parollangan yoki juda katta.')); });
    return () => { bekor = true; };
  }, [yozuv, tur.mime, onXato]);

  const v = varaqlar?.[vi];
  const topilgan = useMemo(() => {
    const k = qidiruvKaliti(soz.trim());
    const out: Array<{ r: number; c: number }> = [];
    if (!v || k.length < 2) return out;
    for (let r = 0; r < v.qatorlar.length && out.length < 500; r++) {
      for (const [c, m] of Object.entries(v.qatorlar[r].m)) if (qidiruvKaliti(m).includes(k)) out.push({ r, c: Number(c) });
    }
    return out;
  }, [v, soz]);
  const joriy = topilgan.length ? ((tartib % topilgan.length) + topilgan.length) % topilgan.length : 0;
  const nishon = useMemo(() => (topilgan.length ? { ...topilgan[joriy], n: tartib } : null), [topilgan, joriy, tartib]);
  const kattalashtir = (n: number) => setKoef((k) => chegarala(k * n, 0.5, 3));

  if (!varaqlar || !v) return <Holat>{t('Jadval o‘qilmoqda…')}</Holat>;
  return (
    <>
      <div className="kv-asbob" role="toolbar" aria-label={t('Jadval asboblari')}>
        <label className="kv-qidiruv"><Search size={14} aria-hidden="true" />
          <input value={soz} aria-label={t('Varaqdan qidirish')} placeholder={t('Varaqdan qidirish')} onChange={(e) => { setSoz(e.target.value); setTartib(0); }}
            onKeyDown={(e) => { if (e.key === 'Enter') setTartib((n) => n + (e.shiftKey ? -1 : 1)); }} /></label>
        {soz.trim().length >= 2 && <div className="kv-guruh">
          <span className="kv-izoh tabular-nums" role="status">{topilgan.length ? `${joriy + 1} / ${topilgan.length}` : t('Topilmadi')}</span>
          <Tugma nom={t('Oldingi natija')} bos={() => setTartib((n) => n - 1)} ochiq={topilgan.length > 1}><ChevronUp size={16} /></Tugma>
          <Tugma nom={t('Keyingi natija')} bos={() => setTartib((n) => n + 1)} ochiq={topilgan.length > 1}><ChevronDown size={16} /></Tugma>
        </div>}
        <Masshtab qiymat={koef} onKatta={kattalashtir} onAsl={() => setKoef(1)} aslNom={t('Asl o‘lcham')} />
        {fayl.tizim && /spreadsheetml|^$|excel/.test(tur.mime) && <Tugma nom={t('Qog‘oz ko‘rinishi')} bos={() => setQogoz(true)}><FileSpreadsheet size={16} /></Tugma>}
      </div>
      <JadvalVarag key={vi} v={v} koef={koef} onKatta={kattalashtir} nishon={nishon} />
      {v.kesilgan && <p className="kv-ogoh">{t('Juda katta varaq: hammasi ko‘rsatilmadi. To‘liq ko‘rish uchun faylni yuklab oling.')}</p>}
      {varaqlar.length > 1 && (
        <div className="kv-tablar" role="tablist" aria-label={t('Varaqlar')}>
          {varaqlar.map((s, i) => <button key={s.nom} type="button" role="tab" aria-selected={i === vi} className="kv-tab" onClick={() => { setVi(i); setTartib(0); }}>{s.nom}</button>)}
        </div>
      )}
      {qogoz && <Suspense fallback={null}><QogozKorinish bytes={yozuv.bayt} faylNomi={nom} onClose={() => setQogoz(false)} /></Suspense>}
    </>
  );
}
