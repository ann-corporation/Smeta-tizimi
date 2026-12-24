/** Google xaritasi — OsmXarita bilan bir xil kirish, tugma va ko'rinish qoidalari. Google logotipi va mualliflik yozuvini xarita o'zi ko'rsatadi. */
import { useEffect, useRef, useState } from 'react';
import { t } from '../../i18n/til';
import { gmaps, type GMaps } from '../../lib/xarita/google';
import { bosishAjrat, izKaliti, MIN_ZOOM, qamrovChegara, qamrovNuqtalari, tugmaZoom, useKorinish } from '../../lib/xarita/korinish';
import XaritaTugmalar from './XaritaTugmalar';
import { useKontekstMenyu } from '../../umumiy/ui/KontekstMenyu';
import { xaritaBandlari } from './xarita-menyu';
import type { Nuqta } from '../../lib/yuk-tashish/geo';
import type { TileMapProps, XaritaBelgi } from './TileMap';

/* dizayn/yuza.css dagi dz-nuqta ranglari (Google belgisi CSS klassini olmaydi). */
const RANG: Record<string, string> = { a: '#0b7a72', b: '#15191c', mashina: '#2f54c4', yuk: '#0b7a72', joy: '#0b7a72', kech: '#b0301f' };
const accent = () => getComputedStyle(document.documentElement).getPropertyValue('--accent').trim() || '#0b7a72';
const BOSH: XaritaBelgi[] = [];
const MAX_ZOOM = 20;

export default function GoogleXarita({ markaz, zoom, belgilar = BOSH, iz, muqobil, onTanla, onBelgi, balandlik = 280, yorliq, taxminiy = false, sigdir, jonli }: TileMapProps) {
  const ildiz = useRef<HTMLDivElement>(null), quti = useRef<HTMLDivElement>(null);
  const [xarita, setXarita] = useState<GMaps>(null);
  const [daraja, setDaraja] = useState(zoom);
  const bosilgan = useRef<Nuqta | null>(null);
  const { bog, menyu } = useKontekstMenyu();
  const izKalit = izKaliti(iz, taxminiy);
  const nuqtalar = qamrovNuqtalari(belgilar, iz);
  const k = useKorinish({ markaz, zoom, jonli, izKalit, tayyor: xarita != null }, () => {
    if (!xarita) return;
    if (sigdir != null && nuqtalar.length > 1) {
      const c = qamrovChegara(quti.current?.clientWidth ?? 320, quti.current?.clientHeight ?? balandlik);
      const b = new (gmaps().LatLngBounds)();
      nuqtalar.forEach(([lat, lng]) => b.extend({ lat, lng }));
      /* fitBounds da eng katta zoom yo'q: chegara vaqtincha qo'yiladi va xarita to'xtagach qaytariladi. */
      xarita.setOptions({ maxZoom: sigdir });
      xarita.fitBounds(b, { top: c.tepa, bottom: c.past, left: c.chap, right: c.ong });
      gmaps().event.addListenerOnce(xarita, 'idle', () => xarita.setOptions({ maxZoom: MAX_ZOOM }));
    } else { xarita.setCenter(markaz); xarita.setZoom(zoom); }
  });
  const f = useRef({ onTanla, onBelgi, k }); f.current = { onTanla, onBelgi, k };
  useEffect(() => {
    /* cameraControl va zoomControl o'chiq: tugmalar o'zimizniki (ikkala provayderda bir xil). greedy — bitta barmoq va g'ildirak xaritaniki. */
    const m = new (gmaps().Map)(quti.current, { center: markaz, zoom, minZoom: MIN_ZOOM, maxZoom: MAX_ZOOM, mapTypeControl: false, streetViewControl: false, fullscreenControl: false, zoomControl: false, cameraControl: false, gestureHandling: 'greedy', clickableIcons: false });
    const ajrat = bosishAjrat();
    m.addListener('click', (e: GMaps) => { const l = e.latLng; if (l && f.current.onTanla) ajrat.bos(() => { f.current.k.bosildi(); f.current.onTanla?.({ lat: l.lat(), lng: l.lng() }); }); });
    m.addListener('dblclick', () => { ajrat.bekor(); f.current.k.teg(); });
    m.addListener('dragstart', () => { ajrat.bekor(); f.current.k.teg(); });
    const eslab = (e: GMaps) => { const l = e?.latLng; if (l) bosilgan.current = { lat: l.lat(), lng: l.lng() }; };
    m.addListener('contextmenu', eslab);
    m.addListener('mousedown', eslab);
    m.addListener('zoom_changed', () => { const z = m.getZoom?.(); if (typeof z === 'number') setDaraja(z); });
    setXarita(m);
    return () => ajrat.bekor();
  }, []); // eslint-disable-line react-hooks/exhaustive-deps -- xarita bir marta yaratiladi (har yaratish pullik yuklanish)
  /* Ota sahifa har chizishda yangi massiv beradi — belgilar faqat mazmuni o'zgarsa qayta qo'yiladi. */
  const belgiKalit = JSON.stringify(belgilar);
  useEffect(() => {
    if (!xarita) return;
    const M = gmaps();
    const qoyilgan = belgilar.map((b) => {
      const m = new M.Marker({
        map: xarita, position: { lat: b.lat, lng: b.lng }, title: b.yorliq, draggable: !!b.suriladi, label: { text: b.narx ?? (b.rang === 'a' || b.rang === 'b' ? b.rang.toUpperCase() : b.yorliq.slice(0, 1).toUpperCase()), color: '#fff', fontWeight: '700', fontSize: '12px' },
        icon: { path: M.SymbolPath.CIRCLE, scale: 12, fillColor: RANG[b.rang ?? 'yuk'], fillOpacity: 1, strokeColor: '#fff', strokeWeight: 2 },
      });
      m.addListener('click', () => { const g = f.current.onBelgi; if (!g) return; if (document.fullscreenElement) void document.exitFullscreen().catch(() => undefined); g(b.id); });
      m.addListener('dragend', (e: GMaps) => { if (e?.latLng) { f.current.k.bosildi(); f.current.onTanla?.({ lat: e.latLng.lat(), lng: e.latLng.lng() }); } });
      return m;
    });
    return () => qoyilgan.forEach((m) => m.setMap(null));
  }, [xarita, belgiKalit]); // eslint-disable-line react-hooks/exhaustive-deps
  /* Tanlanmagan variantlar: kulrang, tanlangan yo'l ostida. */
  useEffect(() => {
    if (!xarita) return;
    const M = gmaps();
    const chiziqlar = (muqobil ?? []).map((v) => new M.Polyline({ map: xarita, path: v.map(([lat, lng]) => ({ lat, lng })), strokeColor: '#8b95a5', strokeWeight: 4, strokeOpacity: 0.8, zIndex: 1 }));
    return () => chiziqlar.forEach((c) => c.setMap(null));
  }, [xarita, muqobil]);
  useEffect(() => {
    if (!xarita || !iz || iz.length < 2) return;
    const M = gmaps();
    const rang = accent();
    /* Taxminiy: chiziqning o'zi ko'rinmaydi, faqat takrorlanuvchi nuqtalar. */
    const chiziq = new M.Polyline({ map: xarita, path: iz.map(([lat, lng]) => ({ lat, lng })), strokeColor: rang, strokeWeight: 5, zIndex: 2,
      ...(taxminiy ? { strokeOpacity: 0, icons: [{ icon: { path: M.SymbolPath.CIRCLE, scale: 2.5, fillColor: rang, fillOpacity: 1, strokeOpacity: 0 }, offset: '0', repeat: '14px' }] } : { strokeOpacity: 0.95 }) });
    return () => chiziq.setMap(null);
  }, [xarita, izKalit]); // eslint-disable-line react-hooks/exhaustive-deps -- chiziq uchlari va uzunligi o'zgarmasa qayta chizilmaydi
  const bandlar = () => (xarita ? xaritaBandlari({
    joy: () => bosilgan.current,
    yaqinlashtir: (n, yon) => { k.teg(); xarita.setCenter(n); xarita.setZoom(tugmaZoom(xarita.getZoom(), yon, MIN_ZOOM, MAX_ZOOM)); },
    markazga: (n) => { k.teg(); xarita.panTo(n); },
    onTanla: onTanla && ((n) => { k.bosildi(); onTanla(n); }),
    hammasi: sigdir != null && nuqtalar.length > 1 ? k.qaytar : undefined,
  }) : []);
  return (
    <div ref={ildiz} className="dz-xarita relative w-full overflow-hidden" style={{ height: balandlik }} {...k.tinglash} {...bog(bandlar, { nom: yorliq })}>
      {menyu}
      <div ref={quti} role="application" aria-label={yorliq} className="h-full w-full" />
      {taxminiy && iz && iz.length > 1 && <span className="dz-xarita__taxminiy">{t('Taxminiy yo‘nalish')}</span>}
      <XaritaTugmalar quti={ildiz} surilgan={k.surilgan} hammasi={sigdir != null && nuqtalar.length > 1} onQaytar={k.qaytar}
        daraja={{ qiymat: daraja, min: MIN_ZOOM, max: MAX_ZOOM, qadam: 1, onQiymat: (z) => { if (!xarita) return; k.teg(); setDaraja(z); xarita.setZoom(z); } }}
        onZoom={(yon) => { if (!xarita) return; k.teg(); xarita.setZoom(tugmaZoom(xarita.getZoom(), yon, MIN_ZOOM, MAX_ZOOM)); }} />
    </div>
  );
}
