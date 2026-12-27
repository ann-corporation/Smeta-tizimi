/**
 * Mavjud ikki sahifaga (Menga taklif qilingan ishlar / Subpudrat boshqaruvi) bo'lim almashtirgich: `?bolim=`. Yangi sahifa reestrga qo'shilmaydi -
 * ajratish, kelishuv, kunlik fakt va texnika ijarasi shu ikki sahifaning bo'limlari (dublikat sahifa yo'q).
 */
import { lazy } from 'react';
import { useSearchParams } from 'react-router-dom';
import SubpudratchiBugun from './SubpudratchiBugun';
import SubpudratBoshqaruv from './SubpudratBoshqaruv';
import { BpBosh, SpBosh } from '../subpudrat/yol';
import { useSahifaNomi } from './sahifaNomi';

const SubKunKiritish = lazy(() => import('./SubKunKiritish'));
const SubKunQabul = lazy(() => import('./SubKunQabul'));
const TexnikaIjara = lazy(() => import('../texnika/TexnikaIjara'));
const Ajratish = lazy(() => import('../subpudrat/Ajratish'));
const Kelishuv = lazy(() => import('../subpudrat/Kelishuv'));

/** Subpudratchi tomoni: sukut — menga taklif qilingan ishlar (bo'lmasa bugungi ko'rinish); ?bolim=kelishuv | bugun | kun. */
export function SubpudratchiYol() {
  const [q] = useSearchParams();
  const b = q.get('bolim');
  useSahifaNomi('Menga taklif qilingan ishlar');
  if (b === 'kun') return <SubKunKiritish />;
  if (b === 'kelishuv') return <Kelishuv />;
  /* «To'lov holati» va «aktim» havolalari shu sahifaning bo'limlari — takliflar ro'yxatiga tushmasin. */
  if (b === 'bugun' || b === 'tolov' || b === 'akt') return <SubpudratchiBugun />;
  return <SpBosh eski={<SubpudratchiBugun />} />;
}

/** Bosh pudratchi tomoni: sukut — doska; ?bolim=ajratish | kelishuv | qator | kun-qabul | texnika. */
export function SubpudratYol() {
  const [q] = useSearchParams();
  const b = q.get('bolim');
  useSahifaNomi(b === 'ajratish' ? 'Ishlarni ajratish' : b === 'kelishuv' ? 'Subpudrat kelishuvi' : b === 'qator' || q.get('aloqa') ? 'Subpudrat boshqaruvi' : 'Subpudratchilar');
  if (b === 'kun-qabul') return <SubKunQabul />;
  if (b === 'texnika') return <TexnikaIjara />;
  if (b === 'ajratish') return <Ajratish />;
  if (b === 'kelishuv') return <Kelishuv />;
  /* Mindmap/xarita havolalari (?obyekt=&aloqa=) avvalgi qator bo'yicha topshirishga tushadi. */
  if (b === 'qator' || q.get('aloqa')) return <SubpudratBoshqaruv />;
  return <BpBosh eski={<SubpudratBoshqaruv />} />;
}
