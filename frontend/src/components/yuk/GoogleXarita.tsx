/** Google xaritasi — TileMap bilan bir xil kirish (belgilar, yo'l chizig'i, bosib nuqta tanlash). Google logotipi va mualliflik yozuvini xarita o'zi ko'rsatadi. */
import { useEffect, useRef } from 'react';
import { gmaps, type GMaps } from '../../lib/xarita/google';
import type { Nuqta } from '../../lib/yuk-tashish/geo';
import type { XaritaBelgi } from './TileMap';

type Props = { markaz: Nuqta; zoom: number; belgilar: XaritaBelgi[]; iz?: Array<[number, number]>; muqobil?: Array<Array<[number, number]>>; onTanla?: (p: Nuqta) => void; onBelgi?: (id: string) => void; balandlik: number; yorliq: string };
const RANG: Record<string, string> = { a: '#16a34a', b: '#dc2626', mashina: '#2563eb', yuk: '#d97706' };

export default function GoogleXarita({ markaz, zoom, belgilar, iz, muqobil, onTanla, onBelgi, balandlik, yorliq }: Props) {
  const quti = useRef<HTMLDivElement>(null);
  const xarita = useRef<GMaps>(null);
  const bos = useRef({ onTanla, onBelgi }); bos.current = { onTanla, onBelgi };
  const bosildi = useRef(false);
  useEffect(() => {
    const m = new (gmaps().Map)(quti.current, { center: markaz, zoom, mapTypeControl: false, streetViewControl: false, fullscreenControl: false, gestureHandling: 'greedy', clickableIcons: false });
    m.addListener('click', (e: GMaps) => { if (e.latLng && bos.current.onTanla) { bosildi.current = true; bos.current.onTanla({ lat: e.latLng.lat(), lng: e.latLng.lng() }); } });
    xarita.current = m;
  }, []); // eslint-disable-line react-hooks/exhaustive-deps -- xarita bir marta yaratiladi (har yaratish pullik yuklanish)
  useEffect(() => {
    if (bosildi.current) { bosildi.current = false; return; }
    xarita.current?.setCenter(markaz); xarita.current?.setZoom(zoom);
  }, [markaz.lat, markaz.lng, zoom]); // eslint-disable-line react-hooks/exhaustive-deps
  useEffect(() => {
    const M = gmaps();
    const qoyilgan = belgilar.map((b) => {
      const k = new M.Marker({
        map: xarita.current, position: { lat: b.lat, lng: b.lng }, title: b.yorliq, label: { text: b.yorliq.slice(0, 1).toUpperCase(), color: '#fff', fontWeight: '700', fontSize: '12px' },
        icon: { path: M.SymbolPath.CIRCLE, scale: 12, fillColor: RANG[b.rang ?? 'yuk'], fillOpacity: 1, strokeColor: '#fff', strokeWeight: 2 },
      });
      k.addListener('click', () => bos.current.onBelgi?.(b.id));
      return k;
    });
    return () => qoyilgan.forEach((k) => k.setMap(null));
  }, [belgilar]);
  /* Tanlanmagan variantlar: kulrang, tanlangan yo'l ostida. */
  useEffect(() => {
    const M = gmaps();
    const chiziqlar = (muqobil ?? []).map((v) => new M.Polyline({ map: xarita.current, path: v.map(([lat, lng]) => ({ lat, lng })), strokeColor: '#8b95a5', strokeWeight: 4, strokeOpacity: 0.8, zIndex: 1 }));
    return () => chiziqlar.forEach((c) => c.setMap(null));
  }, [muqobil]);
  const izKalit = iz && iz.length > 1 ? `${iz.length}:${iz[0]}:${iz[iz.length - 1]}` : '';
  useEffect(() => {
    if (!iz || iz.length < 2) return;
    const M = gmaps();
    const chiziq = new M.Polyline({ map: xarita.current, path: iz.map(([lat, lng]) => ({ lat, lng })), strokeColor: '#2563eb', strokeWeight: 5, strokeOpacity: 0.95, zIndex: 2 });
    const chegara = new M.LatLngBounds();
    iz.forEach(([lat, lng]) => chegara.extend({ lat, lng }));
    xarita.current?.fitBounds(chegara, 32);
    return () => chiziq.setMap(null);
  }, [izKalit]); // eslint-disable-line react-hooks/exhaustive-deps -- chiziq uchlari va uzunligi o'zgarmasa qayta chizilmaydi
  return <div ref={quti} role="application" aria-label={yorliq} style={{ height: balandlik }} className="w-full overflow-hidden rounded-xl border border-border bg-surface-2" />;
}
