/**
 * ChizmaOlchov.tsx — chizmadan hajm olish (takeoff): PDF ustida masshtab qo'yish, uzunlik / yuza / soni o'lchash va smetaga nomli hajm qilib yuborish.
 * Hisob — `lib/loyihachi/chizma-olchov.ts` (sof, testlangan); bu yerda faqat ko'rinish va boshqaruv.
 * pdf.js faqat shu komponent ochilganda yuklanadi (`ChizmaReestri` uni React.lazy bilan chaqiradi). Faqat PDF — DWG qo'llab-quvvatlanmaydi.
 */
import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { t } from '../../i18n/til';
import { toast } from '../../umumiy/ui/Toast';
import { hujjatYuklabOlishUrl } from '../../api/t2-hujjat-canonical';
import type { ToplamKorinishi } from '../../api/t2-loyihachi';
import { joriyRevizyasi } from '../../lib/loyihachi/chizma-yadro';
import { LoyihachiIzohiKorinishi } from './ChizmaDavom';
import {
  BIRLIK_YOZUVI, TUR_BIRLIKLARI, bosholchovTolami, ekrandanSahifaga, korsat, masofa, masshtabIkkiNuqtadan, masshtabYozilgandan, qiymat, qogozMm,
  sahifadanEkranga, tolamHolati, zoomQil, type Korinish, type Nuqta, type Olchov, type OlchovBirligi, type OlchovTolami, type OlchovTuri, type UzunlikBirligi,
} from '../../lib/loyihachi/chizma-olchov';
import { NuqtaIndeksi } from '../../lib/loyihachi/chizma-vektor';
import { pdfOch, sahifaVektori, type PdfHujjat } from '../../lib/loyihachi/chizma-pdf';
import { olchovSaqla, olchovYukla, obyektQoralamalari, smetagaYubor, type SaqlashHolati, type SmetaQoralama } from '../../lib/loyihachi/chizma-olchov-saqlash';

type Asbob = 'qol' | 'masshtab' | 'uzunlik' | 'yuza' | 'teshik' | 'soni';
const ASBOBLAR: Array<{ k: Asbob; nom: string; tez: string }> = [
  { k: 'qol', nom: 'Tanlash / surish', tez: 'V' }, { k: 'masshtab', nom: 'Masshtab', tez: 'M' }, { k: 'uzunlik', nom: 'Uzunlik', tez: 'L' },
  { k: 'yuza', nom: 'Yuza', tez: 'A' }, { k: 'teshik', nom: 'Teshik', tez: 'H' }, { k: 'soni', nom: 'Soni', tez: 'C' },
];
const QOGOZ: Array<[string, number | null]> = [['PDF o‘lchami (1:1)', null], ['A0 (1189 mm)', 1189], ['A1 (841 mm)', 841], ['A2 (594 mm)', 594], ['A3 (420 mm)', 420], ['A4 (297 mm)', 297]];
const TUR_NOMI: Record<OlchovTuri, string> = { uzunlik: 'Uzunlik', yuza: 'Yuza', soni: 'Soni' };
const MIN_NUQTA: Record<'uzunlik' | 'yuza' | 'teshik' | 'soni', number> = { uzunlik: 2, yuza: 3, teshik: 3, soni: 1 };
const TEZ_BEKOR = 'Ctrl+Z', TEZ_QAYTA = 'Ctrl+Y';
const HAQIQIY_BIRLIKLAR: UzunlikBirligi[] = ['m', 'sm', 'mm'];
const SNAP_PX = 10, TUTISH_PX = 14;
const uid = () => (globalThis.crypto?.randomUUID?.() ?? `o${Date.now().toString(36)}${Math.random().toString(36).slice(2, 8)}`);

type Tarix = { olchovlar: Olchov[]; masshtablar: OlchovTolami['masshtablar'] };
type Props = { kompaniyaId: number; toplam: ToplamKorinishi; onYop: () => void; revizyaId?: number; bufer?: ArrayBuffer };

function segmentMasofa(p: Nuqta, a: Nuqta, b: Nuqta): number {
  const dx = b.x - a.x, dy = b.y - a.y, l2 = dx * dx + dy * dy;
  const k = l2 === 0 ? 0 : Math.max(0, Math.min(1, ((p.x - a.x) * dx + (p.y - a.y) * dy) / l2));
  return Math.hypot(p.x - (a.x + k * dx), p.y - (a.y + k * dy));
}
function ichida(p: Nuqta, k: readonly Nuqta[]): boolean {
  let c = false;
  for (let i = 0, j = k.length - 1; i < k.length; j = i++) if ((k[i].y > p.y) !== (k[j].y > p.y) && p.x < ((k[j].x - k[i].x) * (p.y - k[i].y)) / (k[j].y - k[i].y) + k[i].x) c = !c;
  return c;
}

export default function ChizmaOlchov({ kompaniyaId, toplam, onYop, revizyaId, bufer }: Props) {
  const revizyalar = useMemo(() => [...toplam.revizyalar].filter(r => r.holat !== 'bekor').sort((a, b) => b.revizya - a.revizya), [toplam.revizyalar]);
  const joriy = joriyRevizyasi(toplam.revizyalar);
  const [tanlanganRev, setTanlanganRev] = useState<number>(revizyaId ?? joriy?.id ?? revizyalar[0]?.id ?? 0);
  const rev = revizyalar.find(r => r.id === tanlanganRev) ?? revizyalar[0];
  const joriyNomer = joriy?.revizya ?? null;

  const [doc, setDoc] = useState<PdfHujjat | null>(null);
  const libRef = useRef<Awaited<ReturnType<typeof pdfOch>>['lib'] | null>(null);
  const [yuklash, setYuklash] = useState<'yuklanmoqda' | 'tayyor' | 'fayl_yoq' | 'xato'>('yuklanmoqda');
  const [sahifaNo, setSahifaNo] = useState(1);
  const [sahifaSoni, setSahifaSoni] = useState(1);
  const [sahifaOlcham, setSahifaOlcham] = useState<{ w: number; h: number }>({ w: 595, h: 842 });
  const [view, setView] = useState<Korinish>({ zoom: 1, panX: 0, panY: 0 });
  const [vektorSoni, setVektorSoni] = useState<number | null>(null);
  const [snapYoq, setSnapYoq] = useState(false);
  const indeks = useRef<NuqtaIndeksi | null>(null);

  const [tolam, setTolam] = useState<OlchovTolami | null>(null);
  const [saqlash, setSaqlash] = useState<SaqlashHolati | 'saqlanmoqda' | null>(null);
  const [oldingi, setOldingi] = useState<Record<number, number>>({});
  const tarix = useRef<Tarix[]>([]);
  const qaytar = useRef<Tarix[]>([]);
  const ozgardi = useRef(false);

  const [asbob, setAsbob] = useState<Asbob>('qol');
  const [qoralama, setQoralama] = useState<Nuqta[]>([]);
  const [tanlangan, setTanlangan] = useState<string | null>(null);
  const [belgilangan, setBelgilangan] = useState<Set<string>>(new Set());
  const [kursor, setKursor] = useState<Nuqta | null>(null);
  const [surish, setSurish] = useState<{ id: string; teshik: number | null; i: number; p: Nuqta } | null>(null);
  const [nisbatMatn, setNisbatMatn] = useState('1:100');
  const [qogozTanlov, setQogozTanlov] = useState(0);
  const [haqiqiy, setHaqiqiy] = useState('');
  const [haqiqiyBirlik, setHaqiqiyBirlik] = useState<UzunlikBirligi>('m');
  const [qoralamalar, setQoralamalar] = useState<SmetaQoralama[] | null>(null);
  const [smetaTanlov, setSmetaTanlov] = useState('');
  const [xabar, setXabar] = useState('');

  const konteyner = useRef<HTMLDivElement>(null);
  const kanvas = useRef<HTMLCanvasElement>(null);
  const viewRef = useRef(view); viewRef.current = view;
  const pointers = useRef(new Map<number, { x: number; y: number }>());
  const harakat = useRef<{ bosh: { x: number; y: number }; yurdi: boolean; pan0: Korinish; pinch?: { d: number; z: number }; handle?: { id: string; teshik: number | null; i: number } } | null>(null);

  const holat = tolam ? tolamHolati(tolam, joriyNomer) : 'ruxsatsiz';
  const tahrir = holat === 'joriy';
  const masshtab = tolam?.masshtablar[sahifaNo] ?? null;
  const sahifaOlchovlari = useMemo(() => (tolam?.olchovlar ?? []).filter(o => o.sahifa === sahifaNo), [tolam, sahifaNo]);
  const tanlanganOlchov = tolam?.olchovlar.find(o => o.id === tanlangan) ?? null;

  /* ───── PDF yuklash (lazy) ───── */
  useEffect(() => {
    let bekor = false; let d: PdfHujjat | null = null;
    setDoc(null); setYuklash('yuklanmoqda'); setTanlangan(null); setQoralama([]); setBelgilangan(new Set()); setSahifaNo(1);
    void (async () => {
      try {
        let b = bufer ?? null;
        if (!b) {
          if (rev?.document_id == null) { setYuklash('fayl_yoq'); return; }
          const r = await fetch(hujjatYuklabOlishUrl(rev.document_id), { credentials: 'same-origin' });
          if (!r.ok) throw new Error('HTTP ' + r.status);
          b = await r.arrayBuffer();
        }
        const { lib, doc: dd } = await pdfOch(b);
        d = dd; if (bekor) { void dd.destroy(); return; }
        libRef.current = lib; setDoc(dd); setSahifaSoni(dd.numPages); setYuklash('tayyor');
      } catch (e) { console.warn('chizma ochilmadi', e); if (!bekor) setYuklash('xato'); }
    })();
    return () => { bekor = true; if (d) void d.destroy(); };
  }, [rev?.document_id, rev?.id, bufer]);

  /* ───── O'lchovlar yuklash ───── */
  useEffect(() => {
    if (!rev) return;
    let bekor = false; ozgardi.current = false; tarix.current = []; qaytar.current = [];
    void olchovYukla(kompaniyaId, rev.id).then(r => {
      if (bekor) return;
      setTolam(r.tolam ?? bosholchovTolami({ toplamId: toplam.id, revizyaId: rev.id, revizya: rev.revizya }));
      setSaqlash(r.holat);
    }).catch(() => { if (!bekor) { setTolam(bosholchovTolami({ toplamId: toplam.id, revizyaId: rev.id, revizya: rev.revizya })); setSaqlash('brauzer'); } });
    return () => { bekor = true; };
  }, [kompaniyaId, rev?.id, rev?.revizya, toplam.id]);

  /* Boshqa revizyalardagi o'lchovlar soni («eski reviziya» ro'yxati uchun). */
  useEffect(() => {
    let bekor = false;
    void (async () => {
      const m: Record<number, number> = {};
      for (const r of revizyalar) { try { const x = await olchovYukla(kompaniyaId, r.id); if (x.tolam?.olchovlar.length) m[r.id] = x.tolam.olchovlar.length; } catch { /* mahalliy xato — o'tkazamiz */ } }
      if (!bekor) setOldingi(m);
    })();
    return () => { bekor = true; };
  }, [kompaniyaId, revizyalar]);

  /* ───── Saqlash (debounce) ───── */
  useEffect(() => {
    if (!tolam || !ozgardi.current || !tahrir) return;
    setSaqlash('saqlanmoqda');
    const h = setTimeout(() => { void olchovSaqla(kompaniyaId, tolam).then(setSaqlash).catch(() => setSaqlash('brauzer')); }, 600);
    return () => clearTimeout(h);
  }, [tolam, kompaniyaId, tahrir]);

  const ozgartir = useCallback((f: (t0: OlchovTolami) => OlchovTolami) => {
    setTolam(t0 => {
      if (!t0) return t0;
      tarix.current.push({ olchovlar: t0.olchovlar, masshtablar: t0.masshtablar }); if (tarix.current.length > 100) tarix.current.shift();
      qaytar.current = []; ozgardi.current = true;
      return f(t0);
    });
  }, []);
  const bekorQil = useCallback(() => {
    setTolam(t0 => {
      const p = tarix.current.pop(); if (!t0 || !p) return t0;
      qaytar.current.push({ olchovlar: t0.olchovlar, masshtablar: t0.masshtablar }); ozgardi.current = true;
      return { ...t0, olchovlar: p.olchovlar, masshtablar: p.masshtablar };
    });
  }, []);
  const qaytaQil = useCallback(() => {
    setTolam(t0 => {
      const p = qaytar.current.pop(); if (!t0 || !p) return t0;
      tarix.current.push({ olchovlar: t0.olchovlar, masshtablar: t0.masshtablar }); ozgardi.current = true;
      return { ...t0, olchovlar: p.olchovlar, masshtablar: p.masshtablar };
    });
  }, []);

  /* ───── Sahifa: o'lcham, snap, ko'rinish ───── */
  const sigdir = useCallback((w: number, h: number) => {
    const c = konteyner.current; if (!c) return;
    const z = Math.min(c.clientWidth / w, c.clientHeight / h) * 0.98 || 1;
    setView({ zoom: z, panX: (c.clientWidth - w * z) / 2, panY: (c.clientHeight - h * z) / 2 });
  }, []);
  useEffect(() => {
    if (!doc) return;
    let bekor = false; indeks.current = null; setVektorSoni(null);
    void (async () => {
      const p = await doc.getPage(sahifaNo); if (bekor) return;
      const vp = p.getViewport({ scale: 1 });
      setSahifaOlcham({ w: vp.width, h: vp.height });
      sigdir(vp.width, vp.height);
      try {
        const n = libRef.current ? await sahifaVektori(libRef.current, p) : [];
        if (bekor) return;
        indeks.current = n.length ? new NuqtaIndeksi(n) : null; setVektorSoni(n.length);
      } catch { if (!bekor) setVektorSoni(0); }
    })();
    return () => { bekor = true; };
  }, [doc, sahifaNo, sigdir]);

  /* Chizish: zoom o'zgarsa qayta (debounce); pan faqat CSS. */
  useEffect(() => {
    if (!doc || !kanvas.current) return;
    let bekor = false; let vazifa: { cancel: () => void; promise: Promise<unknown> } | null = null;
    const h = setTimeout(() => {
      void (async () => {
        const p = await doc.getPage(sahifaNo); if (bekor || !kanvas.current) return;
        const dpr = Math.min(globalThis.devicePixelRatio || 1, 2);
        const w0 = p.getViewport({ scale: 1 });
        const s = Math.min(view.zoom * dpr, Math.sqrt(16e6 / (w0.width * w0.height)));
        const vp = p.getViewport({ scale: s });
        const cv = kanvas.current; cv.width = Math.ceil(vp.width); cv.height = Math.ceil(vp.height);
        const ctx = cv.getContext('2d'); if (!ctx) return;
        const v = p.render({ canvasContext: ctx, viewport: vp, canvas: cv }); vazifa = v;
        try { await v.promise; } catch { /* bekor qilindi */ }
      })();
    }, 120);
    return () => { bekor = true; clearTimeout(h); try { vazifa?.cancel(); } catch { /* yo'q */ } };
  }, [doc, sahifaNo, Math.round(view.zoom * 20) / 20]);

  /* ───── Yordamchilar ───── */
  const ekranNuqta = (e: { clientX: number; clientY: number }): Nuqta => { const r = konteyner.current!.getBoundingClientRect(); return { x: e.clientX - r.left, y: e.clientY - r.top }; };
  const snapla = useCallback((pg: Nuqta): { p: Nuqta; snap: boolean } => {
    if (snapYoq || !indeks.current) return { p: pg, snap: false };
    const q = indeks.current.eng(pg, SNAP_PX / viewRef.current.zoom);
    return q ? { p: q, snap: true } : { p: pg, snap: false };
  }, [snapYoq]);
  const sahifaNuqta = (ekran: Nuqta) => ekrandanSahifaga(ekran, viewRef.current);

  const topish = (pg: Nuqta): string | null => {
    const r = TUTISH_PX / viewRef.current.zoom;
    for (const o of [...sahifaOlchovlari].reverse()) {
      if (o.tur === 'soni') { if (o.nuqtalar.some(n => r >= masofa(n, pg))) return o.id; continue; }
      const n = o.nuqtalar; const yopiq = o.tur === 'yuza';
      for (let i = 0; i < n.length - (yopiq ? 0 : 1); i++) if (segmentMasofa(pg, n[i], n[(i + 1) % n.length]) <= r) return o.id;
      if (o.tur === 'yuza' && ichida(pg, n)) return o.id;
    }
    return null;
  };

  const tugat = useCallback((nuqtalar = qoralama) => {
    if (!tolam || !tahrir) return;
    if (asbob === 'uzunlik' || asbob === 'yuza' || asbob === 'soni') {
      if (nuqtalar.length < MIN_NUQTA[asbob]) { setXabar(t('Yetarli nuqta yo‘q')); return; }
      const son = tolam.olchovlar.filter(o => o.tur === asbob).length + 1;
      const o: Olchov = { id: uid(), tur: asbob, nom: `${t(TUR_NOMI[asbob])} ${son}`, birlik: TUR_BIRLIKLARI[asbob][0], sahifa: sahifaNo, nuqtalar: nuqtalar.slice() };
      ozgartir(t0 => ({ ...t0, olchovlar: [...t0.olchovlar, o] })); setTanlangan(o.id); setAsbob('qol');
    } else if (asbob === 'teshik') {
      if (!tanlanganOlchov || tanlanganOlchov.tur !== 'yuza') { setXabar(t('Avval yuzani tanlang (Tanlash asbobi bilan), keyin teshik chizing')); return; }
      if (nuqtalar.length < 3) { setXabar(t('Yetarli nuqta yo‘q')); return; }
      ozgartir(t0 => ({ ...t0, olchovlar: t0.olchovlar.map(o => o.id === tanlanganOlchov.id ? { ...o, teshiklar: [...(o.teshiklar ?? []), nuqtalar.slice()] } : o) }));
    }
    setQoralama([]); setXabar('');
  }, [asbob, qoralama, tolam, tahrir, sahifaNo, tanlanganOlchov, ozgartir]);

  const bosildi = (ekran: Nuqta) => {
    const { p } = snapla(sahifaNuqta(ekran));
    if (asbob === 'qol') { setTanlangan(topish(sahifaNuqta(ekran))); return; }
    if (!tahrir) { setXabar(t('Bu eski yoki ruxsatsiz revizya — o‘lchov qo‘shib bo‘lmaydi')); return; }
    if (asbob === 'masshtab') {
      const n = [...qoralama, p].slice(-2); setQoralama(n);
      setXabar(n.length === 2 ? t('Endi shu ikki nuqta orasidagi haqiqiy uzunlikni yozing') : t('Ikkinchi nuqtani bosing'));
      return;
    }
    setQoralama(q => [...q, p]);
  };

  const masshtabQollash = (variant: 'ikki' | 'yozma') => {
    if (!tolam || !tahrir) return;
    let m = null;
    if (variant === 'ikki') {
      if (qoralama.length !== 2) { setXabar(t('Avval Masshtab asbobi bilan ikki nuqta belgilang')); return; }
      m = masshtabIkkiNuqtadan(qoralama[0], qoralama[1], Number(haqiqiy.replace(',', '.')), haqiqiyBirlik);
      if (!m) { setXabar(t('Haqiqiy uzunlik musbat son bo‘lsin va ikki nuqta har xil bo‘lsin')); return; }
    } else {
      m = masshtabYozilgandan(nisbatMatn, sahifaOlcham, QOGOZ[qogozTanlov][1]);
      if (!m) { setXabar(t('Masshtabni «1:100» ko‘rinishida yozing')); return; }
    }
    ozgartir(t0 => ({ ...t0, masshtablar: { ...t0.masshtablar, [sahifaNo]: m! } }));
    setQoralama([]); setXabar(''); setAsbob('qol');
  };

  const ochir = useCallback((id: string) => {
    ozgartir(t0 => ({ ...t0, olchovlar: t0.olchovlar.filter(o => o.id !== id) }));
    setTanlangan(x => (x === id ? null : x)); setBelgilangan(s => { const n = new Set(s); n.delete(id); return n; });
  }, [ozgartir]);
  const tahrirlash = (id: string, patch: Partial<Olchov>) => ozgartir(t0 => ({ ...t0, olchovlar: t0.olchovlar.map(o => (o.id === id ? { ...o, ...patch } : o)) }));

  /* ───── Pointer / g'ildirak / klaviatura ───── */
  const onPointerDown = (e: React.PointerEvent) => {
    (e.currentTarget as HTMLElement).setPointerCapture?.(e.pointerId);
    const p = ekranNuqta(e); pointers.current.set(e.pointerId, p);
    if (pointers.current.size === 2) {
      const [a, b] = [...pointers.current.values()];
      harakat.current = { bosh: p, yurdi: true, pan0: viewRef.current, pinch: { d: Math.hypot(a.x - b.x, a.y - b.y), z: viewRef.current.zoom } }; return;
    }
    let handle: { id: string; teshik: number | null; i: number } | undefined;
    if (tanlanganOlchov && tahrir && tanlanganOlchov.sahifa === sahifaNo && asbob === 'qol') {
      const tekshir = (n: Nuqta[], teshik: number | null) => n.forEach((q, i) => { const s = sahifadanEkranga(q, viewRef.current); if (Math.hypot(s.x - p.x, s.y - p.y) <= TUTISH_PX) handle = { id: tanlanganOlchov.id, teshik, i }; });
      tekshir(tanlanganOlchov.nuqtalar, null); (tanlanganOlchov.teshiklar ?? []).forEach((t2, k) => tekshir(t2, k));
    }
    harakat.current = { bosh: p, yurdi: false, pan0: viewRef.current, handle };
  };
  const onPointerMove = (e: React.PointerEvent) => {
    const p = ekranNuqta(e);
    if (pointers.current.has(e.pointerId)) pointers.current.set(e.pointerId, p);
    const h = harakat.current;
    if (h?.pinch && pointers.current.size >= 2) {
      const [a, b] = [...pointers.current.values()]; const d = Math.hypot(a.x - b.x, a.y - b.y); const c = { x: (a.x + b.x) / 2, y: (a.y + b.y) / 2 };
      setView(zoomQil(h.pan0, h.pinch.z * (d / (h.pinch.d || 1)), c)); return;
    }
    if (h && pointers.current.size === 1) {
      if (!h.yurdi && Math.hypot(p.x - h.bosh.x, p.y - h.bosh.y) > 5) h.yurdi = true;
      if (h.yurdi) {
        if (h.handle) { setSurish({ ...h.handle, p: snapla(sahifaNuqta(p)).p }); return; }
        setView({ ...h.pan0, panX: h.pan0.panX + p.x - h.bosh.x, panY: h.pan0.panY + p.y - h.bosh.y }); return;
      }
    }
    setKursor(snapla(sahifaNuqta(p)).p);
  };
  const onPointerUp = (e: React.PointerEvent) => {
    const h = harakat.current; const p = ekranNuqta(e);
    pointers.current.delete(e.pointerId);
    if (pointers.current.size === 0) harakat.current = null;
    if (!h || h.pinch) return;
    if (h.handle && h.yurdi && surish) {
      const s = surish; setSurish(null);
      ozgartir(t0 => ({ ...t0, olchovlar: t0.olchovlar.map(o => {
        if (o.id !== s.id) return o;
        if (s.teshik == null) return { ...o, nuqtalar: o.nuqtalar.map((q, i) => (i === s.i ? s.p : q)) };
        return { ...o, teshiklar: (o.teshiklar ?? []).map((t2, k) => (k === s.teshik ? t2.map((q, i) => (i === s.i ? s.p : q)) : t2)) };
      }) }));
      return;
    }
    if (!h.yurdi) bosildi(p);
  };
  useEffect(() => {
    const c = konteyner.current; if (!c) return;
    const g = (e: WheelEvent) => {
      e.preventDefault();
      const r = c.getBoundingClientRect();
      setView(v => zoomQil(v, v.zoom * Math.exp(-e.deltaY * 0.0015), { x: e.clientX - r.left, y: e.clientY - r.top }));
    };
    c.addEventListener('wheel', g, { passive: false });
    return () => c.removeEventListener('wheel', g);
  }, []);

  const [imlo, setImlo] = useState<Nuqta | null>(null);
  const onKey = (e: React.KeyboardEvent) => {
    const tag = (e.target as HTMLElement).tagName; if (tag === 'INPUT' || tag === 'SELECT' || tag === 'TEXTAREA') return;
    const c = konteyner.current!; const mid = { x: c.clientWidth / 2, y: c.clientHeight / 2 };
    const q = e.shiftKey ? 40 : e.altKey ? 1 : 8;
    const yoz = (k: Asbob) => { setAsbob(k); setQoralama([]); setXabar(''); };
    const imloNuqta = imlo ?? mid;
    switch (e.key) {
      case 'ArrowLeft': case 'ArrowRight': case 'ArrowUp': case 'ArrowDown': {
        e.preventDefault();
        const dx = e.key === 'ArrowLeft' ? -q : e.key === 'ArrowRight' ? q : 0, dy = e.key === 'ArrowUp' ? -q : e.key === 'ArrowDown' ? q : 0;
        if (e.ctrlKey) setView(v => ({ ...v, panX: v.panX - dx * 4, panY: v.panY - dy * 4 }));
        else { const n = { x: Math.max(0, Math.min(c.clientWidth, imloNuqta.x + dx)), y: Math.max(0, Math.min(c.clientHeight, imloNuqta.y + dy)) }; setImlo(n); setKursor(snapla(sahifaNuqta(n)).p); }
        return;
      }
      case ' ': e.preventDefault(); if (asbob === 'qol') setTanlangan(topish(sahifaNuqta(imloNuqta))); else bosildi(imloNuqta); return;
      case 'Enter': e.preventDefault(); if (asbob === 'masshtab') masshtabQollash('ikki'); else tugat(); return;
      case 'Escape': setQoralama([]); setXabar(''); setAsbob('qol'); return;
      case 'Backspace': e.preventDefault(); setQoralama(x => x.slice(0, -1)); return;
      case 'Delete': if (tanlangan && tahrir) { e.preventDefault(); ochir(tanlangan); } return;
      case '+': case '=': setView(v => zoomQil(v, v.zoom * 1.25, mid)); return;
      case '-': case '_': setView(v => zoomQil(v, v.zoom / 1.25, mid)); return;
      case '0': sigdir(sahifaOlcham.w, sahifaOlcham.h); return;
      case 'PageDown': e.preventDefault(); setSahifaNo(n => Math.min(sahifaSoni, n + 1)); return;
      case 'PageUp': e.preventDefault(); setSahifaNo(n => Math.max(1, n - 1)); return;
      default: break;
    }
    if ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === 'z') { e.preventDefault(); if (qoralama.length) setQoralama(x => x.slice(0, -1)); else if (e.shiftKey) qaytaQil(); else bekorQil(); return; }
    if ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === 'y') { e.preventDefault(); qaytaQil(); return; }
    const tez = ASBOBLAR.find(a => a.tez.toLowerCase() === e.key.toLowerCase() && !e.ctrlKey && !e.metaKey);
    if (tez) yoz(tez.k);
  };


  /* ───── Smetaga yuborish ───── */
  useEffect(() => { void obyektQoralamalari(kompaniyaId, toplam.obyekt_id).then(setQoralamalar).catch(() => setQoralamalar([])); }, [kompaniyaId, toplam.obyekt_id]);
  useEffect(() => { if (qoralamalar?.length && !qoralamalar.some(q => q.draftId === smetaTanlov)) setSmetaTanlov(qoralamalar[0].draftId); }, [qoralamalar, smetaTanlov]);
  const yubor = async () => {
    if (!tolam || !tahrir) return;
    if (!belgilangan.size) { setXabar(t('Smetaga yuboriladigan o‘lchovlarni belgilang')); return; }
    const r = await smetagaYubor({ kompaniyaId, obyektId: toplam.obyekt_id, draftId: smetaTanlov, tolam, tanlangan: belgilangan, joriyRevizya: joriyNomer, chizma: { marka: toplam.marka, varaq: toplam.varaq } });
    if (r.xato) { setXabar(r.xato === 'QORALAMA_YOQ' ? t('Smeta qoralamasi topilmadi') : r.xato === 'OBYEKT_BOSHQA' ? t('Qoralama boshqa obyektniki') : t('Smetaga yozib bo‘lmadi: nomli hajmlar 100 tadan oshmasin yoki nom noto‘g‘ri')); return; }
    const sabab = r.otkazildi.length ? ` · ${r.otkazildi.length} ${t('ta o‘tkazib yuborildi (masshtab yo‘q yoki qiymat nol)')}` : '';
    const bor = r.allaqachon.length ? ` · ${r.allaqachon.length} ${t('ta allaqachon yuborilgan')}` : '';
    toast(`${r.qoshildi} ${t('ta nomli hajm smeta qoralamasiga qo‘shildi')}${sabab}${bor}`, r.qoshildi ? 'ok' : 'danger');
    setXabar(r.qoshildi ? t('Tayyor: «Smeta studiyasi» → Nomli hajmlar bo‘limida ko‘ring') : '');
    if (r.qoshildi) setBelgilangan(new Set());
  };

  /* ───── Chizish (SVG) ───── */
  const ek = (p: Nuqta) => sahifadanEkranga(p, view);
  const yol = (n: readonly Nuqta[], yopiq: boolean) => n.map((p, i) => { const s = ek(p); return `${i ? 'L' : 'M'}${s.x.toFixed(1)} ${s.y.toFixed(1)}`; }).join(' ') + (yopiq ? 'Z' : '');
  const korinadiganNuqtalar = (o: Olchov) => (surish && surish.id === o.id && surish.teshik == null ? o.nuqtalar.map((q, i) => (i === surish.i ? surish.p : q)) : o.nuqtalar);
  const qiymatMatni = (o: Olchov) => { const v = qiymat(o, tolam?.masshtablar[o.sahifa]); return `${korsat(v, o.birlik)} ${BIRLIK_YOZUVI[o.birlik]}`; };
  const jonliQiymat = useMemo(() => {
    if (!qoralama.length || asbob === 'qol' || asbob === 'masshtab') return '';
    const nuq = kursor && asbob !== 'soni' ? [...qoralama, kursor] : qoralama;
    const o: Olchov = { id: 'x', tur: asbob === 'teshik' ? 'yuza' : asbob, nom: '', birlik: asbob === 'uzunlik' ? 'm' : asbob === 'soni' ? 'dona' : 'm2', sahifa: sahifaNo, nuqtalar: nuq };
    return `${korsat(qiymat(o, masshtab), o.birlik)} ${BIRLIK_YOZUVI[o.birlik]}`;
  }, [qoralama, kursor, asbob, masshtab, sahifaNo]);
  const qogoz = qogozMm(sahifaOlcham);

  if (!rev) return <p className="text-sm text-text-dim">{t('Bu varaqda revizya yo‘q')}</p>;
  return (
    <div className="space-y-2 text-xs" data-testid="chizma-olchov">
      <div className="flex flex-wrap items-center gap-2">
        <b>{toplam.marka}-{toplam.varaq}</b>
        <label className="flex items-center gap-1">{t('Revizya')}
          <select className="fz-input" value={rev.id} onChange={e => setTanlanganRev(Number(e.target.value))} aria-label={t('Revizya')}>
            {revizyalar.map(r => <option key={r.id} value={r.id}>rev. {r.revizya}{r.id === joriy?.id ? ` — ${t('joriy')}` : joriy && r.revizya < joriy.revizya ? ` — ${t('eski reviziya')}` : ''}{oldingi[r.id] ? ` · ${oldingi[r.id]}` : ''}</option>)}
          </select></label>
        {holat === 'eski' && <span className="fz-stamp fz-stamp--warn" role="status">{t('eski reviziya')}: {t('o‘lchovlar faqat ko‘rish uchun, smetaga yuborilmaydi')}</span>}
        {holat === 'ruxsatsiz' && <span className="fz-stamp fz-stamp--draft" role="status">{t('Ruxsatsiz revizya: o‘lchov qo‘shib bo‘lmaydi')}</span>}
        <span className="ml-auto text-text-dim" aria-live="polite">{saqlash === 'saqlanmoqda' ? t('Saqlanmoqda…') : saqlash === 'server' ? t('Saqlandi') : saqlash === 'ziddiyat' ? t('Boshqa qurilmada o‘zgargan — sahifani yangilang') : saqlash === 'brauzer' ? t('Faqat shu brauzerda saqlangan') : ''}</span>
        <button type="button" className="fz-btn fz-btn--sm" onClick={onYop}>{t('Yopish')}</button>
      </div>
      <LoyihachiIzohiKorinishi toplam={toplam} revizya={rev.revizya} />
      <p className="text-text-dim">{t('Faqat PDF chizma. DWG hozircha qo‘llab-quvvatlanmaydi — uni PDF qilib yuklang.')}</p>
      {Object.keys(oldingi).some(k => Number(k) !== rev.id) && (
        <p className="text-text-dim">{t('Boshqa revizyalarda o‘lchovlar bor')}: {revizyalar.filter(r => r.id !== rev.id && oldingi[r.id]).map(r => `rev. ${r.revizya} (${oldingi[r.id]}${joriy && r.revizya < joriy.revizya ? `, ${t('eski reviziya')}` : ''})`).join('; ')}</p>)}

      <div role="toolbar" aria-label={t('Asboblar')} className="flex flex-wrap items-center gap-1">
        {ASBOBLAR.map(a => (
          <button key={a.k} type="button" aria-pressed={asbob === a.k} disabled={a.k !== 'qol' && !tahrir}
            className={`fz-btn fz-btn--sm ${asbob === a.k ? 'fz-btn--primary' : ''}`} title={`${t(a.nom)} (${a.tez})`}
            onClick={() => { setAsbob(a.k); setQoralama([]); setXabar(''); }}>{t(a.nom)}</button>))}
        <span className="mx-1 h-4 border-l border-border" aria-hidden="true" />
        <button type="button" className="fz-btn fz-btn--sm" onClick={bekorQil} disabled={!tahrir || !tarix.current.length} title={TEZ_BEKOR}>{t('Qaytarish')}</button>
        <button type="button" className="fz-btn fz-btn--sm" onClick={qaytaQil} disabled={!tahrir || !qaytar.current.length} title={TEZ_QAYTA}>{t('Qayta')}</button>
        <span className="mx-1 h-4 border-l border-border" aria-hidden="true" />
        <button type="button" className="fz-btn fz-btn--sm" aria-label={t('Kichraytirish')} onClick={() => setView(v => zoomQil(v, v.zoom / 1.25, { x: (konteyner.current?.clientWidth ?? 0) / 2, y: (konteyner.current?.clientHeight ?? 0) / 2 }))}>−</button>
        <output className="tabular-nums" aria-label={t('Kattalashtirish')}>{Math.round(view.zoom * 100)}%</output>
        <button type="button" className="fz-btn fz-btn--sm" aria-label={t('Kattalashtirish')} onClick={() => setView(v => zoomQil(v, v.zoom * 1.25, { x: (konteyner.current?.clientWidth ?? 0) / 2, y: (konteyner.current?.clientHeight ?? 0) / 2 }))}>+</button>
        <button type="button" className="fz-btn fz-btn--sm" onClick={() => sigdir(sahifaOlcham.w, sahifaOlcham.h)}>{t('Sig‘dirish')}</button>
        <span className="mx-1 h-4 border-l border-border" aria-hidden="true" />
        <button type="button" className="fz-btn fz-btn--sm" aria-label={t('Oldingi sahifa')} disabled={sahifaNo <= 1} onClick={() => setSahifaNo(n => n - 1)}>‹</button>
        <span className="tabular-nums">{sahifaNo} / {sahifaSoni}</span>
        <button type="button" className="fz-btn fz-btn--sm" aria-label={t('Keyingi sahifa')} disabled={sahifaNo >= sahifaSoni} onClick={() => setSahifaNo(n => n + 1)}>›</button>
        <label className="ml-1 inline-flex items-center gap-1"><input type="checkbox" checked={!snapYoq && vektorSoni !== 0} disabled={vektorSoni === 0} onChange={e => setSnapYoq(!e.target.checked)} />{t('Snap')}</label>
      </div>
      <p className="text-text-dim" data-testid="snap-holat">
        {yuklash === 'tayyor' && (vektorSoni == null ? t('Vektor nuqtalar o‘qilmoqda…') : vektorSoni > 0 ? `${t('Snap yoqilgan: vektor nuqtalar')} ${vektorSoni}` : t('Bu sahifa skaner (rasm): snap o‘chiq, nuqtani qo‘lda qo‘ying'))}
        {' · '}{t('Varaq')} {qogoz.w.toFixed(0)}×{qogoz.h.toFixed(0)} mm
        {' · '}{masshtab ? `${t('Masshtab')}: ${masshtab.izoh}` : t('Masshtab qo‘yilmagan: uzunlik va yuza ko‘rinmaydi')}
      </p>

      {tahrir && (
        <div className="flex flex-wrap items-end gap-3 rounded border border-border p-2">
          <div className="flex flex-wrap items-end gap-1">
            <label>{t('Yozilgan masshtab')}<input className="fz-input mt-1 block w-24" value={nisbatMatn} onChange={e => setNisbatMatn(e.target.value)} placeholder="1:100" /></label>
            <label>{t('Qog‘oz')}<select className="fz-input mt-1 block" value={qogozTanlov} onChange={e => setQogozTanlov(Number(e.target.value))}>{QOGOZ.map(([n], i) => <option key={n} value={i}>{t(n)}</option>)}</select></label>
            <button type="button" className="fz-btn fz-btn--sm" onClick={() => masshtabQollash('yozma')}>{t('Qo‘llash')}</button>
          </div>
          <div className="flex flex-wrap items-end gap-1">
            <label>{t('Ikki nuqta orasi (haqiqiy)')}<input className="fz-input mt-1 block w-24" inputMode="decimal" value={haqiqiy} onChange={e => setHaqiqiy(e.target.value)} placeholder="6,0" /></label>
            <select className="fz-input" aria-label={t('Birlik')} value={haqiqiyBirlik} onChange={e => setHaqiqiyBirlik(e.target.value as UzunlikBirligi)}>{HAQIQIY_BIRLIKLAR.map(b => <option key={b} value={b}>{b}</option>)}</select>
            <button type="button" className="fz-btn fz-btn--sm" disabled={qoralama.length !== 2 || asbob !== 'masshtab'} onClick={() => masshtabQollash('ikki')}>{t('Masshtabni qo‘yish')}</button>
          </div>
          {(asbob === 'uzunlik' || asbob === 'yuza' || asbob === 'teshik' || asbob === 'soni') && (
            <div className="flex items-center gap-2">
              <span className="tabular-nums" aria-live="polite">{qoralama.length} {t('nuqta')}{jonliQiymat ? ` · ${jonliQiymat}` : ''}</span>
              <button type="button" className="fz-btn fz-btn--sm fz-btn--primary" onClick={() => tugat()}>{t('Tugatish')} (Enter)</button>
              <button type="button" className="fz-btn fz-btn--sm" onClick={() => setQoralama(x => x.slice(0, -1))} disabled={!qoralama.length}>{t('Oxirgi nuqtani olib tashlash')}</button>
            </div>)}
        </div>)}
      {xabar && <p role="status" className="text-accent">{xabar}</p>}

      <div ref={konteyner} tabIndex={0} role="application" aria-label={t('Chizma: o‘lchash maydoni. Strelkalar — nishon, Probel — nuqta, Enter — tugatish, Esc — bekor, + va − — masshtab, PageUp/PageDown — sahifa')}
        onKeyDown={onKey} onPointerDown={onPointerDown} onPointerMove={onPointerMove} onPointerUp={onPointerUp} onPointerCancel={e => { pointers.current.delete(e.pointerId); harakat.current = null; }}
        onDoubleClick={() => { if (asbob === 'uzunlik' || asbob === 'yuza' || asbob === 'teshik') tugat(qoralama.slice(0, -1).length >= MIN_NUQTA[asbob] ? qoralama.slice(0, -1) : qoralama); }}
        className="relative h-[58vh] min-h-[300px] w-full select-none overflow-hidden rounded border border-border bg-surface-2 outline-offset-2 focus:outline focus:outline-2"
        style={{ touchAction: 'none', cursor: asbob === 'qol' ? 'grab' : 'crosshair' }}>
        {yuklash === 'yuklanmoqda' && <p className="absolute inset-0 grid place-items-center text-text-dim">{t('Chizma yuklanmoqda…')}</p>}
        {yuklash === 'fayl_yoq' && <p className="absolute inset-0 grid place-items-center p-4 text-center text-text-dim">{t('Bu revizyaga PDF fayl yuklanmagan')}</p>}
        {yuklash === 'xato' && <p role="alert" className="absolute inset-0 grid place-items-center p-4 text-center text-danger">{t('Chizmani ochib bo‘lmadi. Fayl PDF ekanini tekshiring (DWG qo‘llab-quvvatlanmaydi).')}</p>}
        <canvas ref={kanvas} data-testid="chizma-kanvas" className="absolute left-0 top-0 bg-white" style={{ width: sahifaOlcham.w * view.zoom, height: sahifaOlcham.h * view.zoom, transform: `translate(${view.panX}px, ${view.panY}px)`, transformOrigin: '0 0' }} />
        <svg className="pointer-events-none absolute inset-0 h-full w-full" aria-hidden="true" data-testid="chizma-qatlam">
          {sahifaOlchovlari.map(o => {
            const tan = o.id === tanlangan; const rang = tan ? 'var(--accent, #2563eb)' : '#d9480f'; const n = korinadiganNuqtalar(o);
            return <g key={o.id} stroke={rang} fill="none" strokeWidth={tan ? 2.5 : 1.75}>
              {o.tur === 'uzunlik' && <path d={yol(n, false)} />}
              {o.tur === 'yuza' && <path d={[yol(n, true), ...(o.teshiklar ?? []).map(h => yol(h, true))].join(' ')} fill={rang} fillOpacity={0.18} fillRule="evenodd" />}
              {o.tur === 'soni' && n.map((p, i) => { const s = ek(p); return <g key={i}><circle cx={s.x} cy={s.y} r={7} fill={rang} fillOpacity={0.25} /><circle cx={s.x} cy={s.y} r={1.5} fill={rang} /></g>; })}
              {tan && tahrir && [...n, ...(o.teshiklar ?? []).flat()].map((p, i) => { const s = ek(p); return <rect key={i} x={s.x - 5} y={s.y - 5} width={10} height={10} fill="#fff" />; })}
              {o.tur !== 'soni' && n.length > 0 && (() => { const s = ek(n[0]); return <text x={s.x + 6} y={s.y - 6} fill={rang} stroke="none" fontSize={12} fontWeight={600} paintOrder="stroke" style={{ paintOrder: 'stroke', stroke: '#fff', strokeWidth: 3 }}>{qiymatMatni(o)}</text>; })()}
            </g>;
          })}
          {qoralama.length > 0 && (
            <g stroke="#0b7285" strokeWidth={2} fill="none" strokeDasharray="5 3">
              <path d={yol(kursor && asbob !== 'soni' && asbob !== 'masshtab' ? [...qoralama, kursor] : qoralama, asbob === 'yuza' || asbob === 'teshik')} fill={asbob === 'yuza' || asbob === 'teshik' ? '#0b7285' : 'none'} fillOpacity={0.12} />
              {qoralama.map((p, i) => { const s = ek(p); return <circle key={i} cx={s.x} cy={s.y} r={4} fill="#0b7285" stroke="none" />; })}
            </g>)}
          {kursor && asbob !== 'qol' && (() => { const s = ek(kursor); const sn = indeks.current && !snapYoq && indeks.current.eng(kursor, 0.0001) != null;
            return <g stroke={sn ? '#2f9e44' : '#495057'} strokeWidth={1.25} fill="none"><path d={`M${s.x - 9} ${s.y}H${s.x + 9}M${s.x} ${s.y - 9}V${s.y + 9}`} />{sn && <rect x={s.x - 6} y={s.y - 6} width={12} height={12} />}</g>; })()}
        </svg>
      </div>

      <div className="space-y-1" aria-label={t('O‘lchovlar ro‘yxati')}>
        <div className="font-semibold">{t('O‘lchovlar')} ({tolam?.olchovlar.length ?? 0})</div>
        {tolam && tolam.olchovlar.length === 0 && <p className="text-text-dim">{t('Hali o‘lchov yo‘q. Masshtab qo‘ying, so‘ng uzunlik, yuza yoki sonni o‘lchang.')}</p>}
        <ul className="space-y-1">{(tolam?.olchovlar ?? []).map(o => {
          const m = tolam!.masshtablar[o.sahifa];
          return (
            <li key={o.id} className={`flex flex-wrap items-center gap-2 rounded border px-2 py-1 ${o.id === tanlangan ? 'border-accent' : 'border-border'}`}>
              <input type="checkbox" aria-label={`${t('Smetaga yuborish uchun belgilash')}: ${o.nom}`} disabled={!tahrir} checked={belgilangan.has(o.id)}
                onChange={e => setBelgilangan(s => { const n = new Set(s); if (e.target.checked) n.add(o.id); else n.delete(o.id); return n; })} />
              <input className="fz-input w-36 min-w-0 flex-1" aria-label={t('Nom')} value={o.nom} disabled={!tahrir} onFocus={() => { setTanlangan(o.id); if (o.sahifa !== sahifaNo) setSahifaNo(o.sahifa); }} onChange={e => tahrirlash(o.id, { nom: e.target.value })} />
              <output className="tabular-nums" aria-label={t('Natija')}>{qiymatMatni(o)}{o.tur !== 'soni' && !m ? ` (${t('masshtab kerak')})` : ''}</output>
              <select className="fz-input" aria-label={t('Birlik')} value={o.birlik} disabled={!tahrir || TUR_BIRLIKLARI[o.tur].length < 2} onChange={e => tahrirlash(o.id, { birlik: e.target.value as OlchovBirligi })}>
                {TUR_BIRLIKLARI[o.tur].map(b => <option key={b} value={b}>{BIRLIK_YOZUVI[b]}</option>)}</select>
              <span className="text-text-dim">{t('bet')} {o.sahifa}</span>
              <button type="button" className="fz-btn fz-btn--sm" onClick={() => { setTanlangan(o.id); if (o.sahifa !== sahifaNo) setSahifaNo(o.sahifa); }}>{t('Ko‘rsatish')}</button>
              <button type="button" className="fz-btn fz-btn--sm" disabled={!tahrir} aria-label={`${t('O‘chirish')}: ${o.nom}`} onClick={() => ochir(o.id)}>×</button>
            </li>); })}</ul>
      </div>

      <div className="space-y-1 rounded border border-dashed border-border p-2">
        <div className="font-semibold">{t('Smetaga yuborish')}</div>
        {holat === 'eski' && <p className="text-text-dim">{t('Eski revizya o‘lchovlari smetaga yuborilmaydi. Joriy revizyada qayta o‘lchang.')}</p>}
        {holat !== 'eski' && qoralamalar && qoralamalar.length === 0 && <p className="text-text-dim">{t('Bu obyekt uchun smeta qoralamasi yo‘q. Avval «Smeta studiyasi»da qoralama oching — tasdiqlangan hujjatga hech narsa yozilmaydi.')}</p>}
        {qoralamalar && qoralamalar.length > 0 && (
          <div className="flex flex-wrap items-center gap-2">
            <select className="fz-input" aria-label={t('Smeta qoralamasi')} value={smetaTanlov} onChange={e => setSmetaTanlov(e.target.value)}>
              {qoralamalar.map(q => <option key={q.draftId} value={q.draftId}>{q.title || q.objectLabel || q.draftId} · {q.works} {t('ish')}</option>)}</select>
            <button type="button" className="fz-btn fz-btn--sm fz-btn--primary" disabled={!tahrir || !belgilangan.size || !smetaTanlov} onClick={() => void yubor()}>{t('Smetaga yuborish')} ({belgilangan.size})</button>
          </div>)}
        <p className="text-text-dim">{t('Har o‘lchov nomli hajm bo‘ladi va chizma, bet, revizyaga havola bilan saqlanadi.')}</p>
      </div>
    </div>
  );
}
