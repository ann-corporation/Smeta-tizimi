/**
 * Mavjud ikki sahifaga (Subpudratchi: bugun / Subpudrat boshqaruvi) bo'lim almashtirgich: `?bolim=`. Yangi sahifa reestrga qo'shilmaydi -
 * kunlik fakt va texnika ijarasi shu ikki sahifaning bo'limlari (dublikat sahifa yo'q).
 */
import { lazy } from 'react';
import { useSearchParams } from 'react-router-dom';
import SubpudratchiBugun from './SubpudratchiBugun';
import SubpudratBoshqaruv from './SubpudratBoshqaruv';

const SubKunKiritish = lazy(() => import('./SubKunKiritish'));
const SubKunQabul = lazy(() => import('./SubKunQabul'));
const TexnikaIjara = lazy(() => import('../texnika/TexnikaIjara'));

/** Subpudratchi tomoni: ?bolim=kun - kunlik hajm kiritish (telefon). */
export function SubpudratchiYol() {
  const [q] = useSearchParams();
  return q.get('bolim') === 'kun' ? <SubKunKiritish /> : <SubpudratchiBugun />;
}

/** Bosh pudratchi tomoni: ?bolim=kun-qabul (PTO qarori + oylik xulosa) | ?bolim=texnika (texnika ijarasi). */
export function SubpudratYol() {
  const [q] = useSearchParams();
  const b = q.get('bolim');
  if (b === 'kun-qabul') return <SubKunQabul />;
  if (b === 'texnika') return <TexnikaIjara />;
  return <SubpudratBoshqaruv />;
}
