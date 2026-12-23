/**
 * Ta'minot nazorati xulosasi, material kartasi, arzon yopilgan F-2 qatorlari va F-2 narx signali — o'qish (POST /api/kesh).
 * Hisob SERVERDA bir marta bajariladi (20270219120000_t2_taminot_nazorat_v1), ilovalar ham shu natijani o'qiydi: brauzerda ikkinchi hisob yo'q.
 * Javob shu yerda tekshiriladi: kutilgan ro'yxat bo'lmasa — oddiy xato (bo'sh ro'yxat yoki 0 deb ko'rsatilmaydi). null = noma'lum. QQS siz.
 */
import { useQuery } from '@tanstack/react-query';
import { OGIR_QUERY, OGIR_USTUVOR, OgirXato, ogirRpc } from '../lib/og-ir-rpc-navbat';
import { dalilShaklmi, materialToliqmi, taminotShaklmi, yopishShaklmi, type MaterialToliq } from '../lib/taminot-nazorat/shakl';
import type { Davr } from '../lib/taminot-nazorat/statistika';
import { keshOl, qayta } from './t2-pul-va-zarar';

export type KatalogTopilma = { narx: number; chorak: string };
export type F2NarxQator = { ref: number; nomi: string; birligi: string | null; hajm: number; narx: number | null; tur: string | null; kat: string | null };

const xato = () => new OgirXato('Server javobi kutilgan shaklda emas.', 'SHAKL');
const shakl = <T,>(mi: (x: unknown) => x is T) => (x: unknown): T => { if (!mi(x)) throw xato(); return x; };
const taminotTekshir = shakl(taminotShaklmi), yopishTekshir = shakl(yopishShaklmi), dalilTekshir = shakl(dalilShaklmi);
function materialTekshir(x: unknown): MaterialToliq {
  if ((x as { code?: unknown } | null)?.code === 'TOPILMADI') throw new OgirXato('Bu material tanlangan davrda topilmadi. Ro‘yxatga qayting.', 'TOPILMADI');
  if (!materialToliqmi(x)) throw xato();
  return x.material;
}

const oqi = <T,>(rpc: string, k: number, tekshir: (x: unknown) => T, qosh: Record<string, unknown>) =>
  ogirRpc(`${rpc}:${k}:${JSON.stringify(qosh)}`, async () => tekshir(await keshOl(rpc, k, qosh)), { ustuvor: OGIR_USTUVOR.rahbar, ttlMs: 0 });
const obyektga = (o: number | null) => (o == null ? {} : { obyekt_id: o });
export const taminotOl = (k: number, davr: Davr, o: number | null) => oqi('t2_kesh_pul_taminot_v1', k, taminotTekshir, { davr, ...obyektga(o) });
export const materialOl = (k: number, kalit: string, davr: Davr, o: number | null, katalog: readonly KatalogTopilma[]) =>
  oqi('t2_kesh_pul_taminot_material_v1', k, materialTekshir, { kalit, davr, ...obyektga(o), ...(katalog.length ? { katalog: katalog.slice(0, 200) } : {}) });
export const yopilganOl = (k: number, o: number | null) => oqi('t2_kesh_pul_yopilgan_narx_v1', k, yopishTekshir, obyektga(o));
/** Obyektning M-29 qatorlari (20270219180000): F-2 bilan bir xil qoida, akt o'rnida oy. */
export const chiqimNarxOl = (k: number, o: number) => oqi('t2_kesh_pul_chiqim_narx_v1', k, yopishTekshir, { obyekt_id: o });
/** Bitta yetkazib beruvchining oxirgi 12 oydagi solishtirilgan kirimlari. */
export const dalilOl = (k: number, kalit: string) => oqi('t2_kesh_pul_taminotchi_dalil_v1', k, dalilTekshir, { kalit });
/** Saytdagi F-2 tahriri: hali saqlanmagan qatorlar yuboriladi, server ularni saqlamaydi. */
export const f2NarxOl = (k: number, oy: string, qatorlar: readonly F2NarxQator[]) => oqi('t2_kesh_pul_f2_narx_v1', k, yopishTekshir, { oy: oy.slice(0, 7), qatorlar });

/** Kesh serverda: qayta so'rash yengil, shuning uchun sahifa ochilganda yangi narx darhol ko'rinadi. */
const SOZLAMA = { ...OGIR_QUERY, staleTime: 60_000, retry: qayta } as const;
export const useTaminotXulosasi = (k: number, davr: Davr, o: number | null) =>
  useQuery({ queryKey: ['taminot-nazorat', 'xulosa', k, davr, o], ...SOZLAMA, queryFn: () => taminotOl(k, davr, o), placeholderData: (x) => x });
export const useMaterialToliq = (k: number, kalit: string, davr: Davr, o: number | null, katalog: readonly KatalogTopilma[]) =>
  useQuery({ queryKey: ['taminot-nazorat', 'material', k, kalit, davr, o, katalog], ...SOZLAMA, queryFn: () => materialOl(k, kalit, davr, o, katalog), placeholderData: (x) => (x?.kalit === kalit ? x : undefined) });
export const useYopilganNarx = (k: number | null, o: number | null) =>
  useQuery({ queryKey: ['taminot-nazorat', 'yopilgan', k, o], enabled: k != null, ...SOZLAMA, queryFn: () => yopilganOl(k as number, o) });
export const useChiqimNarx = (k: number | null, o: number | null) =>
  useQuery({ queryKey: ['taminot-nazorat', 'chiqim', k, o], enabled: k != null && o != null, ...SOZLAMA, queryFn: () => chiqimNarxOl(k as number, o as number) });
export const useTaminotchiDalil = (k: number, kalit: string) =>
  useQuery({ queryKey: ['taminot-nazorat', 'dalil', k, kalit], ...SOZLAMA, queryFn: () => dalilOl(k, kalit) });

/** Xato matni (tarjima kaliti): funksiya bazada hali yo'q bo'lsa sababi aytiladi. */
export const xulosaXatosi = (e: unknown): string => (e instanceof OgirXato && e.code === 'FUNKSIYA_YOQ' ? 'Ta’minot xulosasi serverda hali yoqilmagan. Narxsiz kirimlar va narx harakati ishlayveradi.'
  : e instanceof Error && e.message ? e.message : 'Ma’lumotni yuklab bo‘lmadi. Birozdan so‘ng qayta urinib ko‘ring.');
