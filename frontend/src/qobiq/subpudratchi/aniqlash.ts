/**
 * Subpudratchi ish joyi (faqat KO'RINISH: tartib va tez yo'llar; ruxsat o'zgarmaydi).
 * Kompaniya turi «subpudratchi/brigada» — yoki turi belgilanmagan, o'z obyekti yo'q va faol aloqada roli subpudratchi.
 */
import { useQuery } from '@tanstack/react-query';
import { aloqalarOl, type Aloqa } from '../../api/t2-tomon';
import type { TomonProfili } from '../tomon/asbobProfil';
import { useTomonTuri } from '../tomon/TomonIshingiz';
import { qamrovlarOl, type Qamrov } from '../../admin/subpudrat/api';

export const subAloqaBor = (aloqalar: readonly Aloqa[]): boolean =>
  aloqalar.some((a) => a.holat === 'faol' && a.men_rol?.trim().toLowerCase() === 'subpudratchi');

export function subpudratchiIshJoyi(profil: readonly TomonProfili[], aloqalar: readonly Aloqa[], ozObyektSoni: number): boolean {
  if (profil.some((p) => p.kod === 'bosh-pudratchi')) return false;
  if (profil.some((p) => p.kod === 'subpudratchi')) return true;
  return profil.length === 0 && ozObyektSoni === 0 && subAloqaBor(aloqalar);
}

/** Kelishuvdan avtomatik ochilgan ko'zgu obyektlar «o'z obyekti» emas: ular sanalmaydi. */
export const kozgusizSon = (obyektlar: readonly { id: number }[], qamrovlar: readonly Pick<Qamrov, 'tomon' | 'oyna_obyekt_id'>[]): number => {
  const oyna = new Set(qamrovlar.flatMap((q) => (q.tomon === 'sp' && q.oyna_obyekt_id != null ? [q.oyna_obyekt_id] : [])));
  return obyektlar.filter((o) => !oyna.has(o.id)).length;
};

/** O'z (ko'zgu bo'lmagan) obyektlar soni. So'rov faqat turi belgilanmagan, obyekti va subpudratchi aloqasi bor kompaniyada; javobgacha hammasi sanaladi. */
export function useOzObyektSoni(kid: number | null, obyektlar: readonly { id: number }[], aloqalar: readonly Aloqa[]): number {
  const tomon = useTomonTuri();
  const kerak = kid != null && obyektlar.length > 0 && !tomon.kutilmoqda && tomon.profil.length === 0 && subAloqaBor(aloqalar);
  const q = useQuery({
    queryKey: ['tomon-ulashilgan', 'sub-qamrov', kid], enabled: kerak, staleTime: 5 * 60_000, retry: false, refetchOnWindowFocus: false,
    queryFn: async () => { const r = await qamrovlarOl(kid as number); if (!r.ok) throw Object.assign(new Error(r.error), { kod: r.code }); return r.natija; },
  });
  return kerak && q.data ? kozgusizSon(obyektlar, q.data) : obyektlar.length;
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
