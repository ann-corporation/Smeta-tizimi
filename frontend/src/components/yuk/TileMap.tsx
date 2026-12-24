/** Umumiy xarita: hamma ekran shu komponentdan foydalanadi. Google sozlangan bo'lsa — GoogleXarita, aks holda OsmXarita (lib/logistika/xarita.ts qatlami).
 *  Surish, yaqinlashtirish va ko'rinish qoidalari ikkalasida bitta: lib/xarita/korinish.ts, tugmalar — XaritaTugmalar.tsx. */
import { lazy, Suspense } from 'react';
import { useGoogleXarita } from '../../lib/xarita/google';
import type { Nuqta } from '../../lib/yuk-tashish/geo';
import GoogleXarita from './GoogleXarita';

const OsmXarita = lazy(() => import('./OsmXarita'));

export type XaritaBelgi = { id: string; lat: number; lng: number; yorliq: string; rang?: 'a' | 'b' | 'mashina' | 'yuk' | 'kech' | 'joy'; /** Belgi ustidagi qisqa yozuv (narx). */ narx?: string; /** Belgini barmoq bilan surib qo'yish mumkin (onTanla chaqiriladi). */ suriladi?: boolean };
export type TileMapProps = { markaz: Nuqta; zoom: number; belgilar?: XaritaBelgi[]; iz?: Array<[number, number]>; onTanla?: (p: Nuqta) => void; onBelgi?: (id: string) => void; balandlik?: number; yorliq: string;
  /** `iz` yo'l emas, nuqtalar orasidagi to'g'ri chiziq: uzuq chiziladi va shunday deb yoziladi. */
  taxminiy?: boolean;
  /** Ikki va undan ko'p nuqta (yo'l ham) xaritaning haqiqiy o'lchamiga sig'diriladi; son — shundan ortiq yaqinlashmaydi. Bitta nuqtada markaz/zoom ishlaydi. */
  sigdir?: number;
  /** Ma'lumoti o'zi yangilanadigan xarita: odam surgan bo'lsa yangilanish uni qo'zg'atmaydi. Qiymat (reys, joy…) o'zgarsa — xarita yangidan ko'rsatadi. */
  jonli?: string;
  /** Tanlanmagan yo'l variantlari (faqat Google). */
  muqobil?: Array<Array<[number, number]>> };

export default function TileMap(p: TileMapProps) {
  const google = useGoogleXarita();
  if (google === 'tayyor') return <GoogleXarita {...p} />;
  const kutish = <div role="status" aria-label={p.yorliq} style={{ height: p.balandlik ?? 280 }} className="skel dz-xarita w-full" />;
  if (google === 'yuklanmoqda') return kutish;
  return <Suspense fallback={kutish}><OsmXarita {...p} /></Suspense>;
}
