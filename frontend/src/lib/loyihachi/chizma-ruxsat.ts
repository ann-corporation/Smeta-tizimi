/**
 * Buyurtmachi tasdig'i bilan ishga ruxsat («В производство работ»): sof ko'rinish mantig'i (DB va UI dan mustaqil).
 * Zanjir uch qadam: Buyurtmachida → Ishga ruxsat → Pudratchiga. Server maydonlari yo'q bo'lsa (eski server) — avvalgi xulq.
 */
import type { TaqdimHolatiK } from './chizma-yadro';

export type RuxsatRevizya = {
  holat: string;
  taqdim_holat?: TaqdimHolatiK | null;
  ruxsat_kerak?: boolean;
  zanjir?: { holat: TaqdimHolatiK; pudratchilar: ReadonlyArray<{ holat: TaqdimHolatiK | null }> } | null;
};

/** Revizya ishga ruxsat olganmi: tasdiq so'ralgan, lekin hali «qabul» bo'lmagan revizya amalda emas. */
export function amaldami(r: RuxsatRevizya, egasi: boolean): boolean {
  if (r.holat !== 'ruxsat') return false;
  if (egasi) return !r.zanjir || r.zanjir.holat === 'qabul';
  return !r.ruxsat_kerak || r.taqdim_holat === 'qabul';
}

/** Joriy / eskirgan hisobi uchun: tasdiqlanmagan revizya «qoralama» sanaladi (ko'rsatishda asl qator ishlatiladi). */
export function amalToplam<R extends RuxsatRevizya, T extends { egasi: boolean; revizyalar: R[] }>(x: T): T {
  if (x.revizyalar.every((r) => r.holat !== 'ruxsat' || amaldami(r, x.egasi))) return x;
  return { ...x, revizyalar: x.revizyalar.map((r) => (r.holat === 'ruxsat' && !amaldami(r, x.egasi) ? { ...r, holat: 'qoralama' } : r)) };
}

export const ZANJIR_QADAMLARI = ['Buyurtmachida', 'Ishga ruxsat', 'Pudratchiga'] as const;
export type ZanjirHolati = {
  /** Hozirgi qadam: 0..2. 3 — hammasi tugagan (pudratchi ko'rdi). */
  qadam: 0 | 1 | 2 | 3;
  tur: 'kutilmoqda' | 'qaytarildi' | 'almashtirildi' | 'ruxsat' | 'yetdi' | 'korildi';
};

export function zanjirHolati(z: NonNullable<RuxsatRevizya['zanjir']>): ZanjirHolati {
  if (z.holat === 'tuzatish' || z.holat === 'rad') return { qadam: 0, tur: 'qaytarildi' };
  if (z.holat === 'qaytarilgan') return { qadam: 0, tur: 'almashtirildi' };
  if (z.holat !== 'qabul') return { qadam: 0, tur: 'kutilmoqda' };
  const p = Array.isArray(z.pudratchilar) ? z.pudratchilar : [];
  if (p.length === 0 || p.some((x) => x.holat == null)) return { qadam: 2, tur: 'ruxsat' };
  if (p.some((x) => x.holat !== 'yuborilgan' && x.holat !== 'qaytarilgan')) return { qadam: 3, tur: 'korildi' };
  return { qadam: 2, tur: 'yetdi' };
}

export type BuyurtmachiLike = { aloqa_id: number; bogliq: boolean };
/** Kalit sukut bo'yicha YONIQ — obyektga bog'liq faol buyurtmachi bo'lsa; tanlov — birinchi bog'liq, aks holda birinchisi. */
export function buyurtmachiSukut(royxat: readonly BuyurtmachiLike[]): { yoniq: boolean; aloqaId: number | null } {
  const b = royxat.find((x) => x.bogliq);
  return { yoniq: !!b, aloqaId: (b ?? royxat[0])?.aloqa_id ?? null };
}

/** Kalit yoniq bo'lsa buyurtmachi aloqalari qabul qiluvchilardan chiqariladi (ular avval tasdiqlaydi). */
export function yetkaziladiganlar(tanlangan: readonly number[], buyurtmachilar: readonly BuyurtmachiLike[], yoniq: boolean): number[] {
  if (!yoniq) return [...tanlangan];
  const bm = new Set(buyurtmachilar.map((x) => x.aloqa_id));
  return tanlangan.filter((x) => !bm.has(x));
}
