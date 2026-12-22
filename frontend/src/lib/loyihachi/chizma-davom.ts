/**
 * LOYIHACHI davomi (WP-22): sof mantiq, DB va UI dan mustaqil. Yangi hisoblagich yo'q: joriy/eskirgan `chizma-revizya.ts` dan.
 *
 *  - L-01: har varaqda AYNAN BITTA joriy revizya; undan past ruxsatli revizyalar «almashtirilgan» (o'chirilmaydi);
 *  - L-02: revizya almashganda ta'sirlangan smeta qatorlari / АОСР / o'lchovlar ro'yxati (mavjud `t2_chizma_boglanish` va o'lchov to'plamlari);
 *  - L-05: loyihachiga javobsiz savollar — bitta ro'yxat (mavjud murojaat oqimidan, turi `savol`);
 *  - L-06: loyihachi izohi (revizya izohi + smetaga ta'siri, kim va qachon) — varaq ishlatilgan joyda ko'rsatiladi.
 * Pul hisoblanmaydi.
 */
import { joriyRevizyasi } from './chizma-yadro';

type Rev = { id: number; revizya: number; holat: string; ozgarish_izohi?: string | null; taasir_izoh?: string | null; ruxsat_vaqti?: string | null };
type Top = { id: number; marka: string; varaq: string; bosqich: string; egasi_nom?: string | null; revizyalar: readonly Rev[] };

/* ───────────── L-01: bitta joriy ───────────── */
export type VaraqHolati = {
  toplamId: number;
  /** Joriy revizya (ruxsatli eng yuqori); chiqarilmagan bo'lsa null. */
  joriy: number | null;
  /** Doim 0 yoki 1. */
  joriySoni: 0 | 1;
  /** Almashtirilgan (joriydan past ruxsatli) revizya id lari — arxivda, o'chirilmaydi. */
  almashtirilgan: number[];
};

export function varaqHolati(t: Pick<Top, 'id' | 'revizyalar'>): VaraqHolati {
  const j = joriyRevizyasi(t.revizyalar);
  return {
    toplamId: t.id,
    joriy: j ? j.revizya : null,
    joriySoni: j ? 1 : 0,
    almashtirilgan: j ? t.revizyalar.filter((r) => r.holat === 'ruxsat' && r.revizya < j.revizya).map((r) => r.id) : [],
  };
}

/** Revizya id → qaysi revizya almashtirgan (joriy raqami); almashtirilmagan bo'lsa yo'q. */
export function almashtirganRevizya(t: Pick<Top, 'id' | 'revizyalar'>): Map<number, number> {
  const h = varaqHolati(t);
  return new Map(h.almashtirilgan.map((id) => [id, h.joriy as number]));
}

/* ───────────── L-02: ta'sir ro'yxati ───────────── */
export type BoglanishLike = {
  toplam_id: number; ishlatilgan: number; joriy: number | null;
  qator_id: number | null; qator_kod?: string | null; qator_nom?: string | null; aosr_id: number | null; aosr_raqam?: string | null;
};
export type TaasirBandi =
  | { tur: 'qator'; id: number; matn: string; ishlatilgan: number; joriy: number }
  | { tur: 'aosr'; id: number; matn: string; ishlatilgan: number; joriy: number }
  | { tur: 'olchov'; id: number; matn: string; ishlatilgan: number; joriy: number; soni: number };

/**
 * Varaq joriy revizyasi o'zgargach: eski revizyaga tayangan smeta qatorlari va АОСР, hamda eski revizyalardagi o'lchovlar.
 * `olchovSonlari`: revizya id → o'lchovlar soni (mavjud o'lchov to'plamidan). Joriy revizyadagilar kiritilmaydi.
 */
export function taasirRoyxati(t: Pick<Top, 'id' | 'revizyalar'>, boglanishlar: readonly BoglanishLike[], olchovSonlari: Readonly<Record<number, number>> = {}): TaasirBandi[] {
  const h = varaqHolati(t);
  if (h.joriy == null) return [];
  const joriy = h.joriy;
  const out: TaasirBandi[] = [];
  for (const b of boglanishlar) {
    if (b.toplam_id !== t.id || b.ishlatilgan >= (b.joriy ?? joriy)) continue;
    const j = b.joriy ?? joriy;
    if (b.qator_id != null) out.push({ tur: 'qator', id: b.qator_id, matn: [b.qator_kod, b.qator_nom].filter(Boolean).join(' ') || `#${b.qator_id}`, ishlatilgan: b.ishlatilgan, joriy: j });
    else if (b.aosr_id != null) out.push({ tur: 'aosr', id: b.aosr_id, matn: b.aosr_raqam ?? `#${b.aosr_id}`, ishlatilgan: b.ishlatilgan, joriy: j });
  }
  for (const r of t.revizyalar) {
    const soni = olchovSonlari[r.id] ?? 0;
    if (r.holat === 'ruxsat' && r.revizya < joriy && soni > 0) out.push({ tur: 'olchov', id: r.id, matn: `rev. ${r.revizya}`, ishlatilgan: r.revizya, joriy, soni });
  }
  return out;
}

/* ───────────── L-05: javobsiz savollar ───────────── */
export type SavolLike = {
  id: number; turi: string; sarlavha: string; holat: string; muddat: string | null; menga?: boolean; qarshi_nom?: string | null; obyekt_nom?: string | null; kechikkan?: boolean;
};

/** Server javobi massiv emas — oddiy xato (butun sahifa yiqilmaydi, chaqiruvchi ushlaydi). */
export function royxatniTekshir<T>(v: unknown, nom: string): T[] {
  if (!Array.isArray(v)) throw new Error(`${nom}: server javobi noto'g'ri (ro'yxat kutilgan edi)`);
  return v as T[];
}

/** Javobsiz = turi `savol` va holati `ochiq`. Muddati yaqin/o'tgani birinchi; muddatsizlar oxirida. */
export function javobsizSavollar<T extends SavolLike>(royxat: unknown, bugun: string): Array<T & { kechikdi: boolean }> {
  const arr = royxatniTekshir<T>(royxat, 'savollar');
  return arr
    .filter((s) => s && s.turi === 'savol' && s.holat === 'ochiq')
    .map((s) => ({ ...s, kechikdi: s.kechikkan === true || (!!s.muddat && s.muddat < bugun) }))
    .sort((a, b) => (a.muddat ?? '9999-99-99').localeCompare(b.muddat ?? '9999-99-99') || a.id - b.id);
}

/* ───────────── L-06: loyihachi izohi ───────────── */
export type LoyihachiIzohi = { revizya: number; matn: string; kim: string | null; qachon: string | null };

/**
 * Varaqning loyihachi izohi: ko'rsatilgan revizyaniki (yo'q bo'lsa joriyniki): «nima o'zgardi» + «smetaga ta'siri».
 * Kim — varaq egasi (loyihachi kompaniyasi), qachon — ruxsat vaqti. Matn bo'lmasa null.
 */
export function loyihachiIzohi(t: Pick<Top, 'revizyalar' | 'egasi_nom'>, revizya?: number | null): LoyihachiIzohi | null {
  const r = (revizya != null ? t.revizyalar.find((x) => x.revizya === revizya && x.holat !== 'bekor') : null) ?? joriyRevizyasi(t.revizyalar);
  if (!r) return null;
  const bolaklar = [r.ozgarish_izohi, r.taasir_izoh].map((x) => (x ?? '').trim()).filter(Boolean);
  if (!bolaklar.length) return null;
  return { revizya: r.revizya, matn: bolaklar.join(' · '), kim: t.egasi_nom ?? null, qachon: r.ruxsat_vaqti ?? null };
}
