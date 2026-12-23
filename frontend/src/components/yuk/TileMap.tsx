/** Yengil xarita (kutubxonasiz): plitka tarmog'i, surish, +/- zoom, bosib nuqta tanlash, belgilar va yo'l chizig'i. Rasm qatlami: lib/logistika/xarita.ts (almashtiriladigan).
 *  Provayder yo'q yoki bloklangan bo'lsa — joylar ro'yxati ko'rsatiladi, buzilgan xarita emas. */
import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { MapPin } from 'lucide-react';
import { t } from '../../i18n/til';
import { XARITA, xaritaBloklangan } from '../../lib/logistika/xarita';
import { useGoogleXarita } from '../../lib/xarita/google';
import GoogleXarita from './GoogleXarita';
import { dunyoPiksel, PLITKA, pikseldanNuqta, type Nuqta } from '../../lib/yuk-tashish/geo';

export type XaritaBelgi = { id: string; lat: number; lng: number; yorliq: string; rang?: 'a' | 'b' | 'mashina' | 'yuk' };
type Props = { markaz: Nuqta; zoom: number; belgilar?: XaritaBelgi[]; iz?: Array<[number, number]>; onTanla?: (p: Nuqta) => void; onBelgi?: (id: string) => void; balandlik?: number; yorliq: string;
  /** Markaz faqat birinchi marta o'rnatiladi: bosib belgilash paytida xarita sakramaydi. */
  belgiMarkazlamaydi?: boolean };
const RANG: Record<string, string> = { a: '#16a34a', b: '#dc2626', mashina: '#2563eb', yuk: '#d97706' };

/** Google sozlangan va yuklangan bo'lsa — Google xaritasi; aks holda (kalit yo'q, rad etildi, yuklanmadi) OSM qatlami. */
export default function TileMap(p: Props & { muqobil?: Array<Array<[number, number]>> }) {
  const google = useGoogleXarita();
  if (google === 'tayyor') return <GoogleXarita {...p} belgilar={p.belgilar ?? BOSH} balandlik={p.balandlik ?? 280} />;
  if (google === 'yuklanmoqda') return <div role="status" aria-label={p.yorliq} style={{ height: p.balandlik ?? 280 }} className="skel w-full rounded-xl" />;
  return <OsmXarita {...p} />;
}
const BOSH: XaritaBelgi[] = [];

function OsmXarita({ markaz, zoom, belgilar = [], iz, onTanla, onBelgi, balandlik = 280, yorliq, belgiMarkazlamaydi = false }: Props) {
  const [yopiq, setYopiq] = useState(XARITA == null);
  useEffect(() => { let tirik = true; void xaritaBloklangan().then((b) => { if (tirik && b) setYopiq(true); }); return () => { tirik = false; }; }, []);
  const ref = useRef<HTMLDivElement>(null);
  const [z, setZ] = useState(zoom);
  const [c, setC] = useState(() => dunyoPiksel(markaz, zoom));
  const [o, setO] = useState({ w: 320, h: balandlik });
  const bosildi = useRef(false);
  const surish = useRef<{ x: number; y: number; moved: boolean } | null>(null);

  const birinchi = useRef(true);
  useEffect(() => { if (belgiMarkazlamaydi && !birinchi.current && bosildi.current) { bosildi.current = false; return; } birinchi.current = false; setZ(zoom); setC(dunyoPiksel(markaz, zoom)); }, [markaz.lat, markaz.lng, zoom]); // eslint-disable-line react-hooks/exhaustive-deps
  useEffect(() => {
    const el = ref.current; if (!el) return;
    const olchov = () => setO({ w: el.clientWidth || 320, h: el.clientHeight || balandlik });
    olchov();
    const ro = typeof ResizeObserver !== 'undefined' ? new ResizeObserver(olchov) : null; ro?.observe(el);
    return () => ro?.disconnect();
  }, [balandlik]);

  const plitkalar = useMemo(() => {
    if (!XARITA) return [];
    const n = 2 ** z;
    const x0 = Math.floor((c.x - o.w / 2) / PLITKA), x1 = Math.floor((c.x + o.w / 2) / PLITKA);
    const y0 = Math.max(0, Math.floor((c.y - o.h / 2) / PLITKA)), y1 = Math.min(n - 1, Math.floor((c.y + o.h / 2) / PLITKA));
    const r: Array<{ k: string; url: string; left: number; top: number }> = [];
    for (let x = x0; x <= x1; x++) for (let y = y0; y <= y1; y++) {
      r.push({ k: `${z}/${x}/${y}`, url: XARITA.plitkaUrl(z, ((x % n) + n) % n, y), left: x * PLITKA - c.x + o.w / 2, top: y * PLITKA - c.y + o.h / 2 });
    }
    return r;
  }, [c, z, o]);

  const ekran = useCallback((p: Nuqta) => { const d = dunyoPiksel(p, z); return { x: d.x - c.x + o.w / 2, y: d.y - c.y + o.h / 2 }; }, [c, z, o]);
  const zoomla = (d: number) => { const nz = Math.max(3, Math.min(17, z + d)); if (nz === z) return; const p = pikseldanNuqta(c.x, c.y, z); setZ(nz); setC(dunyoPiksel(p, nz)); };

  if (yopiq || !XARITA) return (
    <div role="group" aria-label={yorliq} className="rounded-lg border border-border bg-surface-2 p-3 text-[13px]">
      <p className="m-0 text-text-mute">{onTanla ? t('Xarita hozir ochilmadi. Joyni ro‘yxatdan tanlang yoki «Hozir turgan joyim» ni bosing.') : t('Xarita hozir ochilmadi. Joylar nomi bilan ko‘rsatilgan.')}</p>
      {belgilar.length > 0 && <ul className="m-0 mt-2 flex list-none flex-col gap-1 p-0">{belgilar.map((b) => (
        <li key={b.id}><button type="button" className="flex min-h-[44px] w-full items-center gap-2 text-left" onClick={() => onBelgi?.(b.id)}><MapPin className="h-4 w-4 shrink-0" style={{ color: RANG[b.rang ?? 'yuk'] }} />{b.yorliq}</button></li>))}</ul>}
    </div>
  );
  return (
    <div ref={ref} role="application" aria-label={yorliq} style={{ height: balandlik, touchAction: 'none' }}
      className="relative w-full select-none overflow-hidden rounded-lg border border-border bg-surface-2"
      onPointerDown={(e) => { surish.current = { x: e.clientX, y: e.clientY, moved: false }; (e.currentTarget as HTMLElement).setPointerCapture(e.pointerId); }}
      onPointerMove={(e) => { const s = surish.current; if (!s) return; const dx = e.clientX - s.x, dy = e.clientY - s.y; if (Math.abs(dx) + Math.abs(dy) > 4) s.moved = true; if (s.moved) { setC((p) => ({ x: p.x - dx, y: p.y - dy })); s.x = e.clientX; s.y = e.clientY; } }}
      onPointerUp={(e) => {
        const s = surish.current; surish.current = null;
        if (s && !s.moved && onTanla) { bosildi.current = true; const r = ref.current!.getBoundingClientRect(); onTanla(pikseldanNuqta(c.x + (e.clientX - r.left - o.w / 2), c.y + (e.clientY - r.top - o.h / 2), z)); }
      }}>
      {plitkalar.map((p) => <img key={p.k} src={p.url} alt="" draggable={false} width={PLITKA} height={PLITKA} loading="lazy" style={{ position: 'absolute', left: p.left, top: p.top }} />)}
      {iz && iz.length > 1 && (
        <svg className="pointer-events-none absolute inset-0" width={o.w} height={o.h} aria-hidden>
          <polyline fill="none" stroke="#2563eb" strokeWidth={3} strokeLinejoin="round" points={iz.map(([la, ln]) => { const e = ekran({ lat: la, lng: ln }); return `${e.x},${e.y}`; }).join(' ')} />
        </svg>
      )}
      {belgilar.map((b) => {
        const e = ekran(b);
        return (
          <button key={b.id} type="button" title={b.yorliq} aria-label={b.yorliq} onPointerDown={(ev) => ev.stopPropagation()} onPointerUp={(ev) => ev.stopPropagation()} onClick={() => onBelgi?.(b.id)}
            style={{ position: 'absolute', left: e.x - 12, top: e.y - 12, width: 24, height: 24, borderRadius: 12, background: RANG[b.rang ?? 'yuk'], color: '#fff', border: '2px solid #fff', fontSize: 11, fontWeight: 700 }}>
            {b.yorliq.slice(0, 1).toUpperCase()}
          </button>
        );
      })}
      <div className="absolute right-2 top-2 flex flex-col gap-1">
        <button type="button" aria-label="+" className="h-9 w-9 rounded bg-surface text-lg shadow" onPointerDown={(e) => e.stopPropagation()} onPointerUp={(e) => e.stopPropagation()} onClick={() => zoomla(1)}>+</button>
        <button type="button" aria-label="−" className="h-9 w-9 rounded bg-surface text-lg shadow" onPointerDown={(e) => e.stopPropagation()} onPointerUp={(e) => e.stopPropagation()} onClick={() => zoomla(-1)}>−</button>
      </div>
      <a href={XARITA.atributHavola} target="_blank" rel="noopener" className="absolute bottom-1 left-1 rounded bg-surface px-1 text-[11px] text-text-dim" onPointerDown={(e) => e.stopPropagation()} onPointerUp={(e) => e.stopPropagation()}>{XARITA.atribut}</a>
    </div>
  );
}
