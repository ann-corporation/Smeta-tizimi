/**
 * Kirish sahifasi (`/`) alohida bo'lakda (2026-12-30): kirgan odam /q yoki /admin manzilini ochsa ommaviy sahifa, uning uslubi va lavhalari yuklanmaydi.
 * `/` ochilganda main.tsx uni App bilan PARALLEL yuklab, tayyor bo'lgach chizadi — kutish ekrani chaqnamaydi.
 */
import { Suspense, lazy, useState, type ComponentType } from 'react';
import { SahifaYuklanmoqda } from '../umumiy/ui/SahifaYuklanmoqda';

let tayyor: ComponentType | null = null;
export const kirishniYukla = () => import('./KirishSahifa').then((m) => { tayyor = m.default; return m; });
const Kech = lazy(kirishniYukla);

export function KirishYuklagich() {
  /* Tanlov birinchi chizishda qotadi: bo'lak keyin kelsa ham komponent almashib, kiritilgan matn yo'qolmaydi. */
  const [Tayyor] = useState<ComponentType | null>(() => tayyor);
  return Tayyor ? <Tayyor /> : <Suspense fallback={<SahifaYuklanmoqda />}><Kech /></Suspense>;
}
