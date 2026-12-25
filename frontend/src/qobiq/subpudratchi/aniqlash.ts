/**
 * Subpudratchi ish joyi (faqat KO'RINISH: tartib va tez yo'llar; ruxsat o'zgarmaydi).
 * Kompaniya turi «subpudratchi/brigada» — yoki turi belgilanmagan, o'z obyekti yo'q va faol aloqada roli subpudratchi.
 */
import { useQuery } from '@tanstack/react-query';
import { aloqalarOl, type Aloqa } from '../../api/t2-tomon';
import type { TomonProfili } from '../tomon/asbobProfil';
import { useTomonTuri } from '../tomon/TomonIshingiz';

export const subAloqaBor = (aloqalar: readonly Aloqa[]): boolean =>
  aloqalar.some((a) => a.holat === 'faol' && a.men_rol?.trim().toLowerCase() === 'subpudratchi');

export function subpudratchiIshJoyi(profil: readonly TomonProfili[], aloqalar: readonly Aloqa[], ozObyektSoni: number): boolean {
  if (profil.some((p) => p.kod === 'bosh-pudratchi')) return false;
  if (profil.some((p) => p.kod === 'subpudratchi')) return true;
  return profil.length === 0 && ozObyektSoni === 0 && subAloqaBor(aloqalar);
}

/** Asbob oynasi uchun: subpudratchi ish joyi va o'z obyekti yo'qmi. So'rov kaliti ulashilgan.ts dagi aloqalar bilan bir xil (kesh umumiy). */
export function useSubObyektsiz(kid: number | null, ozObyektSoni: number, ozYuklanmoqda: boolean): boolean {
  const tomon = useTomonTuri();
  const kerak = kid != null && !ozYuklanmoqda && ozObyektSoni === 0;
  const a = useQuery({
    queryKey: ['tomon-ulashilgan', 'aloqa', kid], enabled: kerak && !tomon.kutilmoqda && tomon.profil.length === 0,
    staleTime: 5 * 60_000, retry: false, refetchOnWindowFocus: false,
    queryFn: async () => { const r = await aloqalarOl(kid as number); if (!r.ok) throw Object.assign(new Error(r.error), { kod: r.code }); return r.natija; },
  });
  return kerak && subpudratchiIshJoyi(tomon.profil, a.data ?? [], ozObyektSoni);
}

/** Subpudratchi kabinetining uch amali (mavjud /admin/subpudratchi sahifasi bo'limlari). */
export const SUB_AMALLAR: readonly { kalit: string; nom: string; yol: string }[] = [
  { kalit: 'sub-ish-yozish', nom: 'Ishimni yozish', yol: '/q/a/subpudratchi?bolim=kun' },
  { kalit: 'sub-aktim', nom: 'Aktim', yol: '/q/a/subpudratchi?bolim=akt' },
  { kalit: 'sub-tolov', nom: 'To‘lov holati', yol: '/q/a/subpudratchi?bolim=tolov' },
];
