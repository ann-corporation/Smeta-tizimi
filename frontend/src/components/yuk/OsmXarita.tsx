/**
 * OSM xaritasi (Google kaliti yo'q paytdagi qatlam). Harakatlar Leaflet dan: g'ildirak va ikki barmoq (kursor yoki barmoqlar o'rtasiga qarab), ikki marta bosish,
 * surish, klaviatura; belgilar va yo'l zoom bilan birga yuradi, eski plitka yangisi kelguncha turadi.
 * Barmoq xaritada bo'lsa harakat xaritaniki (Google'dagi «greedy»); sahifa xaritadan tashqarida suriladi, xarita hech qayerda butun ekranni egallamaydi.
 */
import 'leaflet/dist/leaflet.css';
import L from 'leaflet';
import { useEffect, useRef, useState } from 'react';
import { createPortal } from 'react-dom';
import { MapPin, Package, Truck } from 'lucide-react';
import { t } from '../../i18n/til';
import { XARITA, xaritaBloklangan } from '../../lib/logistika/xarita';
import { bosishAjrat, izKaliti, MIN_ZOOM, qamrovChegara, qamrovNuqtalari, tugmaZoom, useKorinish } from '../../lib/xarita/korinish';
import type { Nuqta } from '../../lib/yuk-tashish/geo';
import XaritaTugmalar from './XaritaTugmalar';
import { useKontekstMenyu } from '../../umumiy/ui/KontekstMenyu';
import { xaritaBandlari } from './xarita-menyu';
import type { TileMapProps, XaritaBelgi } from './TileMap';

/** Belgi ko'rinishi dizayn/yuza.css da (dz-nuqta--*): yozuv o'rniga ikonka. */
const IKON = { mashina: Truck, yuk: Package, kech: Truck, joy: MapPin } as const;
function BelgiIchi({ b }: { b: XaritaBelgi }) {
  if (b.narx) return b.narx;
  if (b.rang === 'a' || b.rang === 'b') return b.rang.toUpperCase();
  const Ikon = IKON[b.rang ?? 'yuk'];
  return <Ikon aria-hidden="true" />;
}

function Belgi({ xarita, b, onBelgi, onSur }: { xarita: L.Map; b: XaritaBelgi; onBelgi?: (id: string) => void; onSur?: (p: Nuqta) => void }) {
  const [el] = useState(() => document.createElement('div'));
  const marker = useRef<L.Marker | null>(null);
  const f = useRef({ onBelgi, onSur }); f.current = { onBelgi, onSur };
  const suriladi = !!b.suriladi;
  useEffect(() => {
    const m = L.marker([b.lat, b.lng], { icon: L.divIcon({ html: el, className: 'dz-belgi-joy', iconSize: [0, 0] }), keyboard: false, draggable: suriladi, zIndexOffset: suriladi ? 1000 : 0 });
    /* Klaviaturadagi Enter (detail 0) tugmaning o'zida ushlanadi. Surishdan keyingi bosishni Leaflet o'zi tashlaydi. */
    m.on('click', (e) => { if (e.originalEvent.detail !== 0) f.current.onBelgi?.(b.id); });
    m.on('dragend', () => { const p = m.getLatLng(); f.current.onSur?.({ lat: p.lat, lng: p.lng }); });
    marker.current = m.addTo(xarita);
    return () => { m.remove(); };
  }, [xarita, el, b.id, suriladi]); // eslint-disable-line react-hooks/exhaustive-deps -- joyi pastda yangilanadi
  useEffect(() => { marker.current?.setLatLng([b.lat, b.lng]); }, [b.lat, b.lng]);
  return createPortal(
    <button type="button" title={b.yorliq} aria-label={b.yorliq} onClick={(e) => { if (e.detail === 0) onBelgi?.(b.id); }} className={`dz-nuqta ${b.narx ? 'dz-nuqta--narx' : `dz-nuqta--${b.rang ?? 'yuk'}`}`}>
      <BelgiIchi b={b} />
    </button>, el);
}

const BOSH: XaritaBelgi[] = [];
export default function OsmXarita(p: TileMapProps) {
  const [yopiq, setYopiq] = useState(XARITA == null);
  useEffect(() => { let tirik = true; void xaritaBloklangan().then((b) => { if (tirik && b) setYopiq(true); }); return () => { tirik = false; }; }, []);
  const { belgilar = BOSH, onTanla, onBelgi, yorliq } = p;
  if (yopiq || !XARITA) return (
    <div role="group" aria-label={yorliq} className="dz-karta overflow-auto text-[14px]">
      <p className="dz-izoh">{onTanla ? t('Xarita hozir ochilmadi. Joyni ro‘yxatdan tanlang yoki «Hozir turgan joyim» ni bosing.') : t('Xarita hozir ochilmadi. Joylar nomi bilan ko‘rsatilgan.')}</p>
      {belgilar.length > 0 && <ul className="m-0 mt-2 flex list-none flex-col gap-1 p-0">{belgilar.map((b) => (
        <li key={b.id}><button type="button" className="flex min-h-[44px] w-full items-center gap-2 text-left" onClick={() => onBelgi?.(b.id)}><MapPin className="h-5 w-5 shrink-0 text-accent" aria-hidden="true" />{b.yorliq}</button></li>))}</ul>}
    </div>
  );
  return <Jonli {...p} />;
}

function Jonli({ markaz, zoom, belgilar = BOSH, iz, onTanla, onBelgi, balandlik = 280, yorliq, taxminiy = false, sigdir, jonli }: TileMapProps) {
  const X = XARITA!;
  const quti = useRef<HTMLDivElement>(null), joy = useRef<HTMLDivElement>(null);
  const [xarita, setXarita] = useState<L.Map | null>(null);
  const [chegarada, setChegarada] = useState<1 | -1 | null>(null);
  const [daraja, setDaraja] = useState(zoom);
  /* O‘ng tugma bosilgan joy (Leaflet hodisasi React menyusidan oldin keladi). */
  const bosilgan = useRef<Nuqta | null>(null);
  const { bog, menyu } = useKontekstMenyu();
  const izKalit = izKaliti(iz, taxminiy);
  const nuqtalar = qamrovNuqtalari(belgilar, iz);
  const k = useKorinish({ markaz, zoom, jonli, izKalit, tayyor: xarita != null }, (animate) => {
    if (!xarita) return;
    const o = xarita.getSize();
    if (sigdir != null && nuqtalar.length > 1 && o.x > 0 && o.y > 0) {
      const c = qamrovChegara(o.x, o.y);
      xarita.fitBounds(L.latLngBounds(nuqtalar), { paddingTopLeft: [c.chap, c.tepa], paddingBottomRight: [c.ong, c.past], maxZoom: sigdir, animate });
    } else xarita.setView([markaz.lat, markaz.lng], zoom, { animate });
  });
  const f = useRef({ onTanla, k }); f.current = { onTanla, k };

  useEffect(() => {
    const el = joy.current; if (!el) return;
    const sokin = typeof matchMedia === 'function' && matchMedia('(prefers-reduced-motion: reduce)').matches;
    const m = L.map(el, {
      center: [markaz.lat, markaz.lng], zoom, minZoom: MIN_ZOOM, maxZoom: X.maxZoom, zoomControl: false, attributionControl: false, worldCopyJump: true, bounceAtZoomLimits: false,
      /* Barmoq qo'yib yuborilgan joyda qoladi (butun darajaga sakramaydi); g'ildirakning bir bosqichi — taxminan bir daraja. */
      zoomSnap: 0.25, zoomDelta: 1, wheelPxPerZoomLevel: 60, zoomAnimation: !sokin, fadeAnimation: !sokin, markerZoomAnimation: !sokin, inertia: !sokin,
    });
    /* updateWhenIdle: telefonda ham surish paytida plitka yuklanadi (Leaflet sukuti — faqat to'xtagach, chekka bo'sh turadi). */
    L.tileLayer(X.shablon, { maxZoom: X.maxZoom, updateWhenIdle: false, keepBuffer: 3 }).addTo(m);
    const ajrat = bosishAjrat();
    m.on('click', (e) => { if (f.current.onTanla) ajrat.bos(() => { f.current.k.bosildi(); f.current.onTanla?.({ lat: e.latlng.lat, lng: e.latlng.lng }); }); });
    m.on('dblclick', () => { ajrat.bekor(); f.current.k.teg(); });
    m.on('dragstart', () => { ajrat.bekor(); f.current.k.teg(); });
    m.on('contextmenu', (e) => { bosilgan.current = { lat: e.latlng.lat, lng: e.latlng.lng }; });
    m.on('mousedown', (e) => { bosilgan.current = { lat: e.latlng.lat, lng: e.latlng.lng }; });
    m.on('zoomend', () => { const z = m.getZoom(); setDaraja(z); setChegarada(z >= m.getMaxZoom() ? 1 : z <= m.getMinZoom() ? -1 : null); });
    const ro = typeof ResizeObserver !== 'undefined' ? new ResizeObserver(() => { const o = m.getSize(); m.invalidateSize({ animate: false }); if (!m.getSize().equals(o)) f.current.k.olcham(); }) : null;
    ro?.observe(el);
    setXarita(m);
    return () => { ajrat.bekor(); ro?.disconnect(); setXarita(null); m.remove(); };
  }, []); // eslint-disable-line react-hooks/exhaustive-deps -- xarita bir marta yaratiladi, ko'rinish useKorinish da

  useEffect(() => {
    if (!xarita || !iz || iz.length < 2) return;
    /* padding: surish paytida chiziq ekran chetida kesilib turmasin. */
    const umumiy = { renderer: L.svg({ padding: 1 }), interactive: false } as const;
    const c = L.layerGroup(taxminiy ? [L.polyline(iz, { ...umumiy, color: 'var(--accent)', weight: 4, opacity: 1, dashArray: '2 11' })]
      : [L.polyline(iz, { ...umumiy, color: 'var(--surface)', weight: 9, opacity: 0.85 }), L.polyline(iz, { ...umumiy, color: 'var(--accent)', weight: 5, opacity: 1 })]).addTo(xarita);
    return () => { c.remove(); };
  }, [xarita, izKalit]); // eslint-disable-line react-hooks/exhaustive-deps -- izKalit chiziqni ifodalaydi

  const tanlandi = (n: Nuqta) => { k.bosildi(); onTanla?.(n); };
  const bandlar = () => (xarita ? xaritaBandlari({
    joy: () => bosilgan.current,
    yaqinlashtir: (n, yon) => { k.teg(); xarita.setView([n.lat, n.lng], tugmaZoom(xarita.getZoom(), yon, xarita.getMinZoom(), xarita.getMaxZoom())); },
    markazga: (n) => { k.teg(); xarita.panTo([n.lat, n.lng]); },
    onTanla: onTanla && tanlandi,
    hammasi: sigdir != null && nuqtalar.length > 1 ? k.qaytar : undefined,
  }) : []);
  return (
    <div ref={quti} style={{ height: balandlik }} className="dz-xarita relative w-full select-none overflow-hidden" {...k.tinglash} {...bog(bandlar, { nom: yorliq })}>
      {menyu}
      <div ref={joy} role="application" aria-label={yorliq} className="dz-xarita__joy" />
      {xarita && belgilar.map((b) => <Belgi key={b.id} xarita={xarita} b={b} onSur={tanlandi}
        onBelgi={onBelgi && ((id) => { if (document.fullscreenElement) void document.exitFullscreen().catch(() => undefined); onBelgi(id); })} />)}
      {taxminiy && iz && iz.length > 1 && <span className="dz-xarita__taxminiy">{t('Taxminiy yo‘nalish')}</span>}
      <XaritaTugmalar quti={quti} surilgan={k.surilgan} hammasi={sigdir != null && nuqtalar.length > 1} chegarada={chegarada} onQaytar={k.qaytar}
        daraja={{ qiymat: daraja, min: MIN_ZOOM, max: X.maxZoom, qadam: 0.25, onQiymat: (z) => { if (!xarita) return; k.teg(); setDaraja(z); xarita.setZoom(z, { animate: false }); } }}
        onZoom={(yon) => { if (!xarita) return; k.teg(); xarita.setZoom(tugmaZoom(xarita.getZoom(), yon, xarita.getMinZoom(), xarita.getMaxZoom())); }} />
      <a href={X.atributHavola} target="_blank" rel="noopener" className="dz-xarita__manba">{X.atribut}</a>
    </div>
  );
}
