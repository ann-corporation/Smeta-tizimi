/**
 * Ta'minot nazorati xulosasi, material kartasi, arzon yopilgan F-2 qatorlari va F-2 narx signali — o'qish (POST /api/kesh).
 * Hisob SERVERDA bir marta bajariladi (20270219120000_t2_taminot_nazorat_v1), ilovalar ham shu natijani o'qiydi: brauzerda ikkinchi hisob yo'q.
 * Javob shu yerda tekshiriladi: kutilgan ro'yxat bo'lmasa — oddiy xato (bo'sh ro'yxat yoki 0 deb ko'rsatilmaydi). null = noma'lum. QQS siz.
 */
import { useQuery } from '@tanstack/react-query';
import { OGIR_QUERY, OGIR_USTUVOR, OgirXato, ogirRpc } from '../lib/og-ir-rpc-navbat';
import type { Daraja, Material, Nazorat, SolishKirim } from '../lib/taminot-nazorat/hisob';
import type { NarxsizSabab } from '../lib/taminot-nazorat/narxsiz-sabab';
import type { TortNarx, TortXulosa, YopishTahlil } from '../lib/taminot-nazorat/solishtirma';
import type { Davr } from '../lib/taminot-nazorat/statistika';
import { keshOl, qayta } from './t2-pul-va-zarar';

type OxirgiNarx = { sana: string; narx: number; taminotchi: string | null };
/** Ro'yxatdagi material: kirimlari va oylik jadvali yo'q (ular `materialOl` da). */
export type MaterialQator = Omit<Material, 'kirimlar' | 'taminotchilar' | 'oylik' | 'tarqoqlik' | 'oxirgi'> & { taminotchiSoni: number; oxirgi: OxirgiNarx | null };
/** To'liq material; `kirimlar` yangisidan, ko'pi bilan 200 ta. */
export type MaterialToliq = MaterialQator & Pick<Material, 'oylik' | 'tarqoqlik' | 'taminotchilar'> & { kirimlar: SolishKirim[]; tort: TortNarx; tortXulosa: TortXulosa[] };
export type TaminotXulosasi = Omit<Nazorat, 'materiallar'> & { narxRuxsat: boolean; materiallar: MaterialQator[]; materialSoni: number; taminotchiSoni: number; darajalar: Record<Daraja, number>; chetda: number; nomalum: number; taxminiy: number; sabab: NarxsizSabab };
export type YopishNatija = YopishTahlil & { narxBor: boolean };
export type KatalogTopilma = { narx: number; chorak: string };
export type F2NarxQator = { ref: number; nomi: string; birligi: string | null; hajm: number; narx: number | null; tur: string | null; kat: string | null };

const obyektmi = (x: unknown): x is Record<string, unknown> => !!x && typeof x === 'object' && !Array.isArray(x);
const xato = () => new OgirXato('Server javobi kutilgan shaklda emas.', 'SHAKL');
const sonlar = (x: Record<string, unknown>, k: readonly string[]) => k.every((y) => typeof x[y] === 'number');
const materialmi = (m: unknown): m is Record<string, unknown> => obyektmi(m) && typeof m.kalit === 'string' && typeof m.nomi === 'string' && sonlar(m, ['kirimSoni', 'narxliSoni', 'taminotchiSoni']) && obyektmi(m.xulosa) && Array.isArray(m.xulosa.sabablar);

export function taminotTekshir(x: unknown): TaminotXulosasi {
  if (!obyektmi(x) || x.ok !== true || typeof x.narxRuxsat !== 'boolean' || !Array.isArray(x.materiallar) || !x.materiallar.every(materialmi) || !Array.isArray(x.taminotchilar)
    || !x.taminotchilar.every((s) => obyektmi(s) && obyektmi(s.xulosa) && Array.isArray(s.yagona)) || !obyektmi(x.darajalar) || !obyektmi(x.ortiqcha) || !obyektmi(x.sabab)
    || !sonlar(x, ['kirimSoni', 'narxliSoni', 'tashlangan', 'chetda', 'nomalum', 'taxminiy', 'materialSoni', 'taminotchiSoni'])) throw xato();
  return x as unknown as TaminotXulosasi;
}
export function materialTekshir(x: unknown): MaterialToliq {
  if (obyektmi(x) && x.code === 'TOPILMADI') throw new OgirXato('Bu material tanlangan davrda topilmadi. Ro‘yxatga qayting.', 'TOPILMADI');
  const m = obyektmi(x) && x.ok === true ? x.material : null;
  if (!materialmi(m) || !['kirimlar', 'taminotchilar', 'oylik', 'tarqoqlik', 'tortXulosa'].every((k) => Array.isArray(m[k])) || !obyektmi(m.tort)) throw xato();
  return m as unknown as MaterialToliq;
}
export function yopishTekshir(x: unknown): YopishNatija {
  if (!obyektmi(x) || x.ok !== true || typeof x.narxBor !== 'boolean' || !sonlar(x, ['tekshirildi', 'nomalum'])) throw xato();
  for (const r of [x.arzon, x.qimmat]) if (!Array.isArray(r) || !r.every((s) => obyektmi(s) && obyektmi(s.real) && sonlar(s, ['ref', 'zarar', 'foiz']))) throw xato();
  return x as unknown as YopishNatija;
}

const oqi = <T,>(rpc: string, k: number, tekshir: (x: unknown) => T, qosh: Record<string, unknown>) =>
  ogirRpc(`${rpc}:${k}:${JSON.stringify(qosh)}`, async () => tekshir(await keshOl(rpc, k, qosh)), { ustuvor: OGIR_USTUVOR.rahbar, ttlMs: 0 });
const obyektga = (o: number | null) => (o == null ? {} : { obyekt_id: o });
export const taminotOl = (k: number, davr: Davr, o: number | null) => oqi('t2_kesh_pul_taminot_v1', k, taminotTekshir, { davr, ...obyektga(o) });
export const materialOl = (k: number, kalit: string, davr: Davr, o: number | null, katalog: readonly KatalogTopilma[]) =>
  oqi('t2_kesh_pul_taminot_material_v1', k, materialTekshir, { kalit, davr, ...obyektga(o), ...(katalog.length ? { katalog: katalog.slice(0, 200) } : {}) });
export const yopilganOl = (k: number, o: number | null) => oqi('t2_kesh_pul_yopilgan_narx_v1', k, yopishTekshir, obyektga(o));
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

/** Xato matni (tarjima kaliti): funksiya bazada hali yo'q bo'lsa sababi aytiladi. */
export const xulosaXatosi = (e: unknown): string => (e instanceof OgirXato && e.code === 'FUNKSIYA_YOQ' ? 'Ta’minot xulosasi serverda hali yoqilmagan. Narxsiz kirimlar va narx harakati ishlayveradi.'
  : e instanceof Error && e.message ? e.message : 'Ma’lumotni yuklab bo‘lmadi. Birozdan so‘ng qayta urinib ko‘ring.');
