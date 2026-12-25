/**
 * Kirgan foydalanuvchi uchun yagona ko'rinish — yangi qobiq (egasi 25.12): har `/admin/...` manzil `/q/...` ga o'tadi.
 * Istisno: Android/Windows ichki veb oynasi va qobiqning o'z iframe zaxirasi — ular sahifani menyusiz `/admin` da ochadi.
 * Sessiya yo'q/yuklanmoqda holatlari AdminShell ning o'z ekranlarida qoladi. TorDarvoza ICHIDA turadi (haydovchi ekrani o'zgarmaydi).
 */
import type { ReactNode } from 'react';
import { Navigate, useLocation } from 'react-router-dom';
import { useSessiya } from '../api/hooks';
import { useKompaniya } from '../umumiy/kontekst/KompaniyaKontekst';
import { SahifaYuklanmoqda } from '../umumiy/ui/SahifaYuklanmoqda';
import { appEmbedMi } from '../lib/app-embed';
import { qobiqOynaMi } from './reestr';
import { yangiManzil } from './yangiYol';

export function YangiQobiqDarvoza({ children }: { children: ReactNode }) {
  const sess = useSessiya();
  const k = useKompaniya();
  const joy = useLocation();
  if (appEmbedMi() || qobiqOynaMi() || !sess.data || sess.isError) return <>{children}</>;
  if (k.yuklanmoqda && !k.joriy) return <SahifaYuklanmoqda />;
  /* A'zoligi yo'q yangi foydalanuvchi — «Kompaniyangizni oching» (avval RolBoshSahifa qilgani). */
  const yangiOdam = /^\/admin\/?$/.test(joy.pathname) && !k.superadmin && !k.joriy && !k.kompaniyalar?.length;
  return <Navigate to={yangiOdam ? '/q/a/kompaniya' : yangiManzil(joy.pathname, joy.search, joy.hash)} replace />;
}
