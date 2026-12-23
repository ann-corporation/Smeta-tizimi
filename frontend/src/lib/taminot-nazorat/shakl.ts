/**
 * Ta'minot nazorati server javoblari (20270219120000_t2_taminot_nazorat_v1) — turlar va chegara tekshiruvi: sahifa (api/t2-taminot-xulosa.ts) va yordamchi uchun bitta.
 * Chala javob — xato: bo'sh ro'yxat yoki 0 deb ko'rsatilmaydi. null = noma'lum. Hamma pul QQS siz.
 */
import type { Daraja, Material, Nazorat, SolishKirim } from './hisob';
import type { NarxsizSabab } from './narxsiz-sabab';
import type { TortNarx, TortXulosa, YopishTahlil } from './solishtirma';

type OxirgiNarx = { sana: string; narx: number; taminotchi: string | null };
/** Ro'yxatdagi material: kirimlari va oylik jadvali yo'q (ular `MaterialToliq` da). */
export type MaterialQator = Omit<Material, 'kirimlar' | 'taminotchilar' | 'oylik' | 'tarqoqlik' | 'oxirgi'> & { taminotchiSoni: number; oxirgi: OxirgiNarx | null };
/** To'liq material; `kirimlar` yangisidan, ko'pi bilan 200 ta. */
export type MaterialToliq = MaterialQator & Pick<Material, 'oylik' | 'tarqoqlik' | 'taminotchilar'> & { kirimlar: SolishKirim[]; tort: TortNarx; tortXulosa: TortXulosa[] };
export type TaminotXulosasi = Omit<Nazorat, 'materiallar'> & { narxRuxsat: boolean; materiallar: MaterialQator[]; materialSoni: number; taminotchiSoni: number; darajalar: Record<Daraja, number>; chetda: number; nomalum: number; taxminiy: number; sabab: NarxsizSabab };
export type YopishNatija = YopishTahlil & { narxBor: boolean };
/** Yetkazib beruvchining bitta solishtirilgan kirimi: `boshqalar` — shu oyda shu materialni bergan boshqalar narxi medianasi (20270219180000). */
export type Dalil = { id: number; sana: string; nomi: string; birligi: string; narx: number; boshqalar: number; foiz: number; ortiqcha: number | null; hujjat: string | null };
/** `dalil` — eng qimmatidan, ko'pi bilan 200 ta; `jami` — hammasi nechta. */
export type TaminotchiDalil = { kalit: string; dan: string; jami: number; dalil: Dalil[] };

const obyektmi = (x: unknown): x is Record<string, unknown> => !!x && typeof x === 'object' && !Array.isArray(x);
const sonlar = (x: Record<string, unknown>, k: readonly string[]) => k.every((y) => typeof x[y] === 'number');
const materialmi = (m: unknown): m is Record<string, unknown> => obyektmi(m) && typeof m.kalit === 'string' && typeof m.nomi === 'string' && sonlar(m, ['kirimSoni', 'narxliSoni', 'taminotchiSoni']) && obyektmi(m.xulosa) && Array.isArray(m.xulosa.sabablar);

export const taminotShaklmi = (x: unknown): x is TaminotXulosasi => obyektmi(x) && x.ok === true && typeof x.narxRuxsat === 'boolean' && Array.isArray(x.materiallar) && x.materiallar.every(materialmi)
  && Array.isArray(x.taminotchilar) && x.taminotchilar.every((s) => obyektmi(s) && obyektmi(s.xulosa) && Array.isArray(s.yagona)) && obyektmi(x.darajalar) && obyektmi(x.ortiqcha) && obyektmi(x.sabab)
  && sonlar(x, ['kirimSoni', 'narxliSoni', 'tashlangan', 'chetda', 'nomalum', 'taxminiy', 'materialSoni', 'taminotchiSoni']);
export const materialToliqmi = (x: unknown): x is { ok: true; material: MaterialToliq } => {
  const m = obyektmi(x) && x.ok === true ? x.material : null;
  return materialmi(m) && ['kirimlar', 'taminotchilar', 'oylik', 'tarqoqlik', 'tortXulosa'].every((k) => Array.isArray(m[k])) && obyektmi(m.tort);
};
export const dalilShaklmi = (x: unknown): x is TaminotchiDalil => obyektmi(x) && x.ok === true && typeof x.dan === 'string' && typeof x.jami === 'number'
  && Array.isArray(x.dalil) && x.dalil.every((d) => obyektmi(d) && typeof d.sana === 'string' && typeof d.nomi === 'string' && sonlar(d, ['id', 'narx', 'boshqalar', 'foiz']));
export const yopishShaklmi = (x: unknown): x is YopishNatija => obyektmi(x) && x.ok === true && typeof x.narxBor === 'boolean' && sonlar(x, ['tekshirildi', 'nomalum'])
  && [x.arzon, x.qimmat].every((r) => Array.isArray(r) && r.every((s) => obyektmi(s) && obyektmi(s.real) && sonlar(s, ['ref', 'zarar', 'foiz'])));
