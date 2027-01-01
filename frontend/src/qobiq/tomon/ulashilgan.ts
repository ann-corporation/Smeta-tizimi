/**
 * «Ikkinchi tomon» obyektlari: joriy ish joyiga ULASHILGAN (grant yoki bitim) obyektlar. Yangi ruxsat va yangi server so'rovi YO'Q —
 * mavjud o'qishlar birlashtiriladi: aloqa grantlari (/api/tomon obyektlar + aloqalar) va bitim munosabatlari (/api/bitim?umumiy=1).
 */
import { useQuery } from '@tanstack/react-query';
import { aloqalarOl, zakazchikObyektlarOl, type Aloqa, type ZakazchikObyekt } from '../../api/t2-tomon';
import { umumiyObyektlarOl, type UmumiyObyekt } from '../../api/t2-ekotizim';
import { moliyachiRolimi } from '../../api/t2-moliyachi';
import { profillar, type TomonProfili } from './asbobProfil';

export type UlashilganObyekt = {
  obyektId: number; nom: string; egaNom: string | null; egaRol: string | null; menRol: string | null;
  aloqaId: number | null; bitimId: number | null; kutayotgan: number | null;
};

const ROL: Record<string, string> = {
  zakazchik: 'Buyurtmachi', buyurtmachi: 'Buyurtmachi', investor: 'Investor', texnadzor: 'Texnik nazorat', inspeksiya: 'Inspeksiya', nazoratchi: 'Nazoratchi',
  loyihachi: 'Loyihachi', laboratoriya: 'Laboratoriya', taminotchi: 'Yetkazib beruvchi', pudratchi: 'Pudratchi', bosh_pudratchi: 'Bosh pudratchi', subpudratchi: 'Subpudratchi', brigada: 'Brigada', yetkazuvchi: 'Yetkazib beruvchi', tashuvchi: 'Tashuvchi', mualliflik_nazorati: 'Mualliflik nazorati', ijrochi: 'Ijrochi', vakil: 'Vakil', bank: 'Bank',
};
/** Rol kaliti -> ko'rinadigan nom (t() ga kalit); noma'lum erkin matn o'zicha qoladi. */
export const rolNomi = (r: string): string => ROL[r.trim().toLowerCase()] ?? r;
export const egaYorligi = (r: string | null): string => (!r ? 'Obyekt egasi' : ['pudratchi', 'bosh_pudratchi'].includes(r.trim().toLowerCase()) ? 'Bosh pudratchi' : rolNomi(r));
export const buyurtmachiRolimi = (r: string | null): boolean => !!r && ['zakazchik', 'buyurtmachi'].includes(r.trim().toLowerCase());
export const nazoratRolimi = (r: string | null): boolean => !!r && ['texnadzor', 'inspeksiya', 'nazoratchi'].includes(r.trim().toLowerCase());

/**
 * Kompaniya turi belgilanmagan, o'z obyekti yo'q ish joyi: turi ulashilgan obyektlardagi rolidan olinadi (faqat ko'rinish, saqlanmaydi).
 * Rollarning HAMMASI ikkinchi tomon (buyurtmachi, nazorat, laboratoriya, loyihachi, yetkazuvchi) bo'lsagina; aks holda bo'sh (odatdagi tartib).
 */
export function roldanProfil(royxat: readonly UlashilganObyekt[]): TomonProfili[] {
  const boshqa = (r: string | null) => { const m = r?.trim().toLowerCase(); return m === 'laboratoriya' || m === 'loyihachi' ? m : m === 'taminotchi' ? 'yetkazuvchi' : moliyachiRolimi(r) ? 'bank' : null; };
  const kodlar = royxat.map((x) => (nazoratRolimi(x.menRol) ? 'texnadzor' : buyurtmachiRolimi(x.menRol) ? 'buyurtmachi' : boshqa(x.menRol)));
  return kodlar.length === 0 || kodlar.includes(null) ? [] : profillar(kodlar as string[]);
}

export function ulashilganlar(grantlar: readonly ZakazchikObyekt[], aloqalar: readonly Aloqa[], umumiy: readonly UmumiyObyekt[], kid: number, ozIdlar: ReadonlySet<number>): UlashilganObyekt[] {
  const men = new Map(aloqalar.map((a) => [a.id, a.men_rol]));
  const natija = new Map<number, UlashilganObyekt>();
  for (const g of grantlar) {
    if (ozIdlar.has(g.obyekt_id) || natija.has(g.obyekt_id)) continue;
    natija.set(g.obyekt_id, { obyektId: g.obyekt_id, nom: g.obyekt_nom, egaNom: g.qarshi_nom, egaRol: g.qarshi_rol, menRol: men.get(g.aloqa_id) ?? null, aloqaId: g.aloqa_id, bitimId: null, kutayotgan: g.kutayotgan_taqdim });
  }
  for (const o of umumiy) {
    const meniki = (o.munosabatlar ?? []).filter((m) => m.kompaniya_id === kid);
    if (ozIdlar.has(o.obyekt_id) || natija.has(o.obyekt_id) || meniki.some((m) => m.sabab === 'egasi')) continue;
    const b = meniki.find((m) => m.sabab === 'bitim');
    if (b) natija.set(o.obyekt_id, { obyektId: o.obyekt_id, nom: o.nom, egaNom: o.boshqaruvchi, egaRol: null, menRol: b.rol, aloqaId: null, bitimId: b.bitim_id, kutayotgan: null });
  }
  return [...natija.values()].sort((a, b) => (b.kutayotgan ?? 0) - (a.kutayotgan ?? 0) || a.nom.localeCompare(b.nom));
}

/** Obyekt joriy ish joyiga aloqasiz, lekin shu odamning BOSHQA ish joyida bo'lsa — o'sha ish joyi. */
export function boshqaIshJoyi(umumiy: readonly UmumiyObyekt[], kid: number, obyektId: number): { nom: string; kompaniyaId: number; kompaniyaNom: string } | null {
  const o = umumiy.find((x) => x.obyekt_id === obyektId);
  const m = o?.munosabatlar ?? [];
  if (!o || m.some((x) => x.kompaniya_id === kid)) return null;
  const b = m.find((x) => x.sabab === 'egasi') ?? m[0];
  return b ? { nom: o.nom, kompaniyaId: b.kompaniya_id, kompaniyaNom: b.kompaniya_nom } : null;
}

type Javob<T> = { ok: true; natija: T } | { ok: false; error: string; code?: string };
export async function yoki<T>(p: Promise<Javob<T>>): Promise<T> {
  const r = await p;
  if (!r.ok) throw Object.assign(new Error(r.error), { kod: r.code });
  return r.natija;
}
const sozlama = { staleTime: 5 * 60_000, retry: false, refetchOnWindowFocus: false } as const;
/** Ruxsat yo'qligi xato emas: bu rolga ulashilgan narsa ko'rsatilmaydi. */
const ruxsatXatosi = (e: unknown) => /PERMISSION|RUXSAT|FORBIDDEN/i.test(String((e as { kod?: string } | null)?.kod ?? ''));

export function useUlashilgan(kid: number | null, ozIdlar: ReadonlySet<number>) {
  const yoq = kid != null;
  const g = useQuery({ queryKey: ['tomon-ulashilgan', 'grant', kid], enabled: yoq, ...sozlama, queryFn: () => yoki(zakazchikObyektlarOl(kid as number)) });
  const a = useQuery({ queryKey: ['tomon-ulashilgan', 'aloqa', kid], enabled: yoq, ...sozlama, queryFn: () => yoki(aloqalarOl(kid as number)) });
  const u = useQuery({
    queryKey: ['tomon-ulashilgan', 'umumiy', kid], enabled: yoq, ...sozlama,
    queryFn: async () => {
      const n = await yoki(umumiyObyektlarOl(kid as number));
      if (!Array.isArray(n.obyektlar)) throw new Error('Server javobi noto‘g‘ri');
      return n.obyektlar;
    },
  });
  const umumiy = u.data ?? [];
  return {
    royxat: kid == null ? [] : ulashilganlar(g.data ?? [], a.data ?? [], umumiy, kid, ozIdlar),
    umumiy,
    aloqalar: (a.data ?? []) as readonly Aloqa[],
    yuklanmoqda: yoq && (g.isPending || a.isPending || u.isPending),
    xato: [g, u].some((x) => x.isError && !ruxsatXatosi(x.error)),
    qayta: () => { void g.refetch(); void a.refetch(); void u.refetch(); },
  };
}
export type Ulashilgan = ReturnType<typeof useUlashilgan>;
