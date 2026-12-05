/**
 * f2-bayroq-yordam.ts — F-2 qizil bayroq paneli uchun sof yordamchilar (DOM/fetch yo'q).
 * Manba: `t2_nazorat_f2_tekshiruv_v1` xulosasi; yangi hisob yo'q, faqat sanoq o'qiladi.
 */
import type { TaqdimQisqa } from '../../api/t2-tomon';
import type { F2Tekshiruv } from '../../api/t2-nazorat';

/** Bir sahifada nechta taqdim tekshiriladi (har biri alohida so'rov). */
export const F2_BAYROQ_CHEGARA = 10;

export type BayroqHisob = { akt_yoq: number; akt_kutmoqda: number; hajm_oshgan: number | null; fakt_korinadi: boolean; jami: number };

/** Qaror kutayotgan (yuborilgan / ko'rilmoqda) F-2 taqdimlari, eng yangisi birinchi, chegaragacha. */
export function f2KutayotganTaqdimlar(royxat: readonly TaqdimQisqa[], chegara = F2_BAYROQ_CHEGARA): TaqdimQisqa[] {
  return royxat
    .filter((x) => x.resurs === 'f2' && (x.holat === 'yuborilgan' || x.holat === 'ko_rilmoqda'))
    .slice()
    .sort((a, b) => (a.taqdim_vaqti < b.taqdim_vaqti ? 1 : a.taqdim_vaqti > b.taqdim_vaqti ? -1 : b.id - a.id))
    .slice(0, chegara);
}

/** Server xulosasidan bayroq sanog'i. Fakt yopiq bo'lsa `hajm_oshgan` noma'lum (null), 0 emas. */
export function bayroqHisob(d: Pick<F2Tekshiruv, 'xulosa'>): BayroqHisob {
  const x = d.xulosa;
  const son = (v: unknown) => (typeof v === 'number' && Number.isFinite(v) && v > 0 ? v : 0);
  const hajm = x.fakt_korinadi && x.hajm_oshgan != null ? son(x.hajm_oshgan) : null;
  return { akt_yoq: son(x.akt_yoq), akt_kutmoqda: son(x.akt_kutmoqda), hajm_oshgan: hajm, fakt_korinadi: !!x.fakt_korinadi, jami: son(x.akt_yoq) + son(x.akt_kutmoqda) + (hajm ?? 0) };
}
