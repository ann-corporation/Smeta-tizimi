/**
 * Joriy «fakt manbasi» tanlovi (xotirada, sahifa ochiq turganda). Faqat Fakt sahifasidagi manba paneli ochiq bo'lganda qo'llanadi:
 * boshqa joylardagi fakt yozuvlari (naryad, storno, AI) tanlovdan ta'sirlanmaydi - ularning manbasi «noma'lum» qoladi (o'ylab topilmaydi).
 * Panel faol va server funksiyasi bor bo'lsa, manbasiz fakt yozilmaydi (`kerak`): har fakt qatori manbali bo'lishi shart.
 */
import type { FaktManba } from './mantiq';

export type ManbaTanlov = { manba: Exclude<FaktManba, 'nomalum'>; kim: string | null };
/** Yozishga tayyor tanlov: qaysi kompaniya/obyektga tegishli ekani bilan. */
export type ManbaYozuv = ManbaTanlov & { kompaniyaId: number };
export type JoriyHolat = { holat: 'yoq' } | { holat: 'kerak' } | { holat: 'bor'; tanlov: ManbaYozuv };

/** Tanlangan, lekin hali to'liq bo'lmagan tanlov (masalan «Kelishilgan» bor, «Kim bilan» bo'sh): xabar aynan yetishmaydigan maydonni aytadi. */
export type ChalaTanlov = { manba: ManbaTanlov['manba'] | null; kim: string };

let faol: { obyektId: number; kompaniyaId: number; tanlov: ManbaTanlov | null; chala?: ChalaTanlov | null } | null = null;
const tinglovchilar = new Set<() => void>();
const bildir = () => tinglovchilar.forEach((f) => f());

/** Panel ochildi (server funksiyasi bor). */
export function panelFaolQil(obyektId: number, kompaniyaId: number): void { if (faol?.obyektId !== obyektId || faol.kompaniyaId !== kompaniyaId) { faol = { obyektId, kompaniyaId, tanlov: null }; bildir(); } }
/** Panel yopildi yoki server funksiyasi yo'q. */
export function panelFaolsizQil(obyektId: number): void { if (faol?.obyektId === obyektId) { faol = null; bildir(); } }
export function tanlovOrnat(obyektId: number, tanlov: ManbaTanlov | null, chala: ChalaTanlov | null = null): void { if (faol?.obyektId === obyektId) { faol = { ...faol, tanlov, chala: tanlov ? null : chala }; bildir(); } }
export function chalaTanlov(obyektId: number): ChalaTanlov | null { return faol?.obyektId === obyektId && !faol.tanlov ? faol.chala ?? null : null; }
export function joriyHolat(obyektId: number): JoriyHolat {
  if (!faol || faol.obyektId !== obyektId) return { holat: 'yoq' };
  return faol.tanlov ? { holat: 'bor', tanlov: { ...faol.tanlov, kompaniyaId: faol.kompaniyaId } } : { holat: 'kerak' };
}
export function tinglash(f: () => void): () => void { tinglovchilar.add(f); return () => { tinglovchilar.delete(f); }; }
