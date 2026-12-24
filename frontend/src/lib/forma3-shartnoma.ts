/**
 * forma3-shartnoma.ts — Forma 3 SHARTNOMA rejimi: toza yordamchilar (UI siz).
 * Hujjat hisobi/Excel — `forma3-export.ts` (`forma3ShartnomaHujjat`); server — `t2_forma3_yarat_v1` / `t2_forma3_shartnoma_aktlar_v1`.
 * Qoida (egasi): shartnoma + davr → shartnomaning BARCHA obyektlari tasdiqlangan F2 aktlari, boshqa (bekor qilinmagan) F3 da
 * bo'lmaganlari oldindan belgilanadi → bitta F3.
 */
import type { Forma3ShartnomaAkt } from '../api/t2-document-control';
import { ayirma2 } from './hisob-yadro';

/** «YYYY-MM» → shu oyning birinchi va oxirgi kuni («YYYY-MM-DD»). Noto'g'ri oy — null. */
export function f3OyChegarasi(oy: string): { boshi: string; oxiri: string } | null {
  const m = /^(\d{4})-(0[1-9]|1[0-2])$/.exec(oy || '');
  if (!m) return null;
  const kun = new Date(Date.UTC(Number(m[1]), Number(m[2]), 0)).getUTCDate();
  return { boshi: `${m[1]}-${m[2]}-01`, oxiri: `${m[1]}-${m[2]}-${String(kun).padStart(2, '0')}` };
}

/**
 * Shartnomaning OLDINGI Forma 3 sanasi — real hujjatdagi «Отчетный период: с» (egasi 2026-11-13: davr oy boshidan emas,
 * oldingi F-3 dan boshlanadi). Tizimda F-3 ning alohida «tuzilgan sana»si yo'q — uning davr oxiri olinadi. Hisobot davri
 * boshidan OLDIN tugagan, bekor qilinmagan F-3 lar ichidan eng kechkisi; yo'q bo'lsa null (birinchi F-3 — shartnoma sanasidan).
 */
export function f3OldingiSana(f3lar: ReadonlyArray<{ davr_oxiri?: string | null; holat?: string | null }>, davrBoshi: string): string | null {
  let eng: string | null = null;
  for (const f of f3lar) {
    if (f.holat === 'bekor') continue;
    const s = String(f.davr_oxiri ?? '').slice(0, 10);
    if (!/^\d{4}-\d{2}-\d{2}$/.test(s) || s >= davrBoshi) continue;
    if (eng == null || s > eng) eng = s;
  }
  return eng;
}
export interface F3AktTanlov {
  /** Oldindan belgilanadigan aktlar: tasdiqlangan, hech bir bekor qilinmagan F3 ga kirmagan. */
  tanlangan: number[];
  /** Boshqa F3 ga allaqachon kirgan aktlar — ro'yxatda ko'rinadi, lekin belgilanmaydi va yuborilmaydi. */
  band: Forma3ShartnomaAkt[];
  /** Obyekt bo'yicha guruhlangan (obyekt nomi tartibida) ro'yxat. */
  guruhlar: Array<{ obyekt_id: number; nom: string; aktlar: Forma3ShartnomaAkt[] }>;
}

/** Server ro'yxatidan UI tanlovi: band aktlar chiqarib tashlanadi, qolgani oldindan belgilanadi. */
export function f3AktTanlov(aktlar: ReadonlyArray<Forma3ShartnomaAkt>): F3AktTanlov {
  const tanlangan = aktlar.filter((a) => !a.band).map((a) => a.akt_id);
  const band = aktlar.filter((a) => a.band);
  const byOb = new Map<number, { obyekt_id: number; nom: string; aktlar: Forma3ShartnomaAkt[] }>();
  for (const a of aktlar) {
    const g = byOb.get(a.obyekt_id) ?? { obyekt_id: a.obyekt_id, nom: a.obyekt_nom ?? `#${a.obyekt_id}`, aktlar: [] };
    g.aktlar.push(a);
    byOb.set(a.obyekt_id, g);
  }
  return { tanlangan, band, guruhlar: [...byOb.values()].sort((x, y) => x.nom.localeCompare(y.nom)) };
}

/** Yuboriladigan akt idlari: faqat ro'yxatdagi, band bo'lmagan va foydalanuvchi belgilagan aktlar (begona id o'tmaydi). */
export function f3YuboriladiganAktlar(aktlar: ReadonlyArray<Forma3ShartnomaAkt>, belgilangan: ReadonlySet<number>): number[] {
  return aktlar.filter((a) => !a.band && belgilangan.has(a.akt_id)).map((a) => a.akt_id);
}

/** F-2 tasdiqlanganmi; holati kelmagan (eski javob) akt tasdiqlangan deb olinadi, avvalgidek. */
export const f2Tasdiqlanmagan = (a: { holat?: string | null }): boolean => a.holat != null && a.holat !== 'tasdiqlangan';

type F2Nom = { akt_id: number; raqam: string | null; obyekt_nom: string | null };
/** Forma 3 ichidagi tasdiqlanmagan F-2 lar: serverdan; eski bazada — shu oy ro'yxatidan. */
export function f3TasdiqlanmaganF2(f: { aktlar: ReadonlyArray<number>; tasdiqlanmagan?: ReadonlyArray<F2Nom> }, oyAktlari: ReadonlyArray<Forma3ShartnomaAkt>): ReadonlyArray<F2Nom> {
  return f.tasdiqlanmagan ?? oyAktlari.filter((a) => f.aktlar.includes(a.akt_id) && f2Tasdiqlanmagan(a));
}
/** «№ 12 (Garaj), № 13 (Asosiy bino)» — ekranda ham, hujjatda ham bir xil. */
export const f2Nomlari = (aktlar: ReadonlyArray<F2Nom>): string => aktlar.map((a) => `№ ${a.raqam ?? a.akt_id}${a.obyekt_nom ? ` (${a.obyekt_nom})` : ''}`).join(', ');

/**
 * Egasi 2026-11-22: F-3 tasdiqlanmagan F-2 tufayli BLOKLANMAYDI (zanjir uzilmaydi) — faqat ogohlantiriladi.
 * Tanlangan aktlardan holati «tasdiqlangan» bo'lmaganlari — F-3 xizmat varag'i («Замечания») uchun qatorlar.
 */
export function f3TasdiqlanmaganOgoh(aktlar: ReadonlyArray<Forma3ShartnomaAkt>, tanlangan: ReadonlySet<number>): Array<{ nom: string; sabab: string }> {
  return aktlar
    .filter((a) => tanlangan.has(a.akt_id) && a.holat != null && a.holat !== 'tasdiqlangan')
    .map((a) => ({ nom: `Акт Ф-2 № ${a.raqam ?? a.akt_id} (${a.obyekt_nom ?? '#' + a.obyekt_id})`, sabab: 'акт Ф-2 ещё не утверждён (статус: ' + String(a.holat) + ') — включён в Ф-3 по выбору пользователя; суммы могут измениться после утверждения' }));
}

/**
 * M-04: qurilish boshidan bajarilgan (QQS bilan) shartnoma summasidan (QQS bilan) oshsa — farq; aks holda null.
 * Summa noma'lum bo'lsa null (0 emas, ogohlantirish to'qilmaydi). 1 so'mgacha farq yaxlitlash.
 */
export function f3ShartnomadanOshdi(jamiQqsBilan: number | null | undefined, shartnomaQqsBilan: number | string | null | undefined): number | null {
  const s = shartnomaQqsBilan == null || shartnomaQqsBilan === '' ? null : Number(shartnomaQqsBilan);
  if (jamiQqsBilan == null || s == null || !Number.isFinite(s) || s <= 0) return null;
  const farq = ayirma2(jamiQqsBilan, s);
  return farq != null && farq > 1 ? farq : null;
}