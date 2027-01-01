/**
 * Tugma ochadigan sahifa shu odamga ochiqmi. Qoida RuxsatGuard bilan BIR XIL manbalardan (routePermission, pulSahifasiYopiq,
 * faqatSuperadminYolmi), shuning uchun tugma bosilganda «Ruxsat yo'q» chiqmaydi: yopiq bo'lsa tugma chizilmaydi. Qaror baribir serverda.
 * Ruxsatlar ro'yxati kelmagan bo'lsa (eski server) - ochiq, avvalgidek.
 */
import { useCallback } from 'react';
import { pulSahifasiYopiq } from '../../lib/company-authorization/pul-sahifasi';
import { routePermission } from '../../lib/company-authorization/route-permission';
import { faqatSuperadminYolmi } from '../../lib/nav/navReestr';
import { useKompaniya } from './KompaniyaKontekst';
import { kompaniyaKerakmi } from './routeScope';

export type YolKorish = { superadmin?: boolean; permissions?: readonly string[] | null };
export function yolOchiqmi(yol: string, k: YolKorish): boolean {
  const asos = yol.split(/[?#]/)[0];
  if (k.superadmin) return true;
  if (faqatSuperadminYolmi(asos)) return false;
  if (!k.permissions) return true;
  if (pulSahifasiYopiq(asos, k.permissions)) return false;
  return !kompaniyaKerakmi(asos) || k.permissions.includes(routePermission(asos));
}
export function useYolOchiq(): (yol: string) => boolean {
  const { superadmin, joriy } = useKompaniya();
  const permissions = joriy?.permissions;
  return useCallback((yol: string) => yolOchiqmi(yol, { superadmin: !!superadmin, permissions }), [superadmin, permissions]);
}
