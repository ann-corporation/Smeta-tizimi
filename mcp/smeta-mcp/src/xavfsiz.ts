/**
 * MCP xavfsizlik qatlami (v0.7.0) — lokal stdio server ham, masofaviy Worker ham BIR XIL ishlatadi (fork yo'q).
 *
 * 1. Yozish siyosati: har yozuvchi tool sukut bo'yicha PREVIEW (dry_run:true, ROLLBACK). Haqiqiy yozish faqat `dry_run:false` + `tasdiq:true`;
 *    preview rejimi yo'q toolda (dry_run maydoni yo'q) — faqat `tasdiq:true` bilan.
 * 2. Aniq xato kodlari (`KOD — matn`): TASDIQ_KERAK, OPERATION_ID_BOSHQA, JAVOB_KATTA (belgi, xato emas).
 * 3. Javob hajmi: chegaradan oshsa JIM qirqilmaydi — `toliq_emas:true` bayrog'li konvert qaytadi.
 * 4. `ixchamla`: katta massivlarni cheklaydi, qaysi massiv to'liq emasligini `<kalit>_toliq_emas` / `<kalit>_jami_soni` bilan aytadi.
 *
 * Pul arifmetikasi yo'q: faqat massiv uzunligi va matn hajmi bilan ishlaydi.
 */
import { createHash } from 'node:crypto';
import { z } from 'zod';
import type { ToolTarif } from './tool';

export const tasdiqS = z.boolean().optional().describe('Haqiqiy yozish uchun MAJBURIY: true + dry_run:false. Bo\'lmasa — faqat preview (dry_run, ROLLBACK).');
export const operationIdS = z.string().uuid().optional().describe('Takrorlanmas amal id (uuid). Bir xil id + bir xil argument bilan qayta chaqirilsa — qayta yozilmaydi, avvalgi natija qaytadi (shu sessiyada); ulanish uzilganda ham shu id bilan qayta yuborish xavfsiz.');
export const timeoutMsS = z.number().int().min(1000).max(30000).optional().describe('shu chaqiruv uchun SQL vaqt chegarasi, ms (1000–30000). Oshsa — VAQT_OSHDI xatosi va keyingi qadam ko\'rsatmasi.');

/** Javob matni chegarasi (belgi). SMETA_JAVOB_MAX muhit o'zgaruvchisi bilan o'zgartiriladi (10 000 … 2 000 000). */
export const JAVOB_MAX_STANDART = 200_000;
export function javobMax(env: Record<string, string | undefined> = process.env): number {
  const n = Number(env.SMETA_JAVOB_MAX);
  return Number.isFinite(n) && n >= 10_000 && n <= 2_000_000 ? Math.floor(n) : JAVOB_MAX_STANDART;
}

const bor = (t: Pick<ToolTarif, 'kirish'>, k: string) => Object.prototype.hasOwnProperty.call(t.kirish, k);

/** Tool o'z `dry_run` / `tasdiq` / `operation_id` maydonlariga egami. */
export const dryRunBor = (t: Pick<ToolTarif, 'kirish'>) => bor(t, 'dry_run');
export const tasdiqOzida = (t: Pick<ToolTarif, 'kirish'>) => bor(t, 'tasdiq');
export const operationIdOzida = (t: Pick<ToolTarif, 'kirish'>) => bor(t, 'operation_id');

/** Yozuvchi toolga `tasdiq` va `operation_id` qo'shilgan kirish sxemasi (o'qish toollari o'zgarmaydi). */
export function yozishKirish(t: Pick<ToolTarif, 'kirish' | 'yozadi'>): z.ZodRawShape {
  if (!t.yozadi) return t.kirish;
  return {
    ...t.kirish,
    ...(tasdiqOzida(t) ? {} : { tasdiq: tasdiqS }),
    ...(operationIdOzida(t) ? {} : { operation_id: operationIdS }),
  };
}

export type YozishNatija = { args: Record<string, unknown>; haqiqiy: boolean } | { xato: string; kod: 'TASDIQ_KERAK' };

/**
 * Yozish argumentlari: `dry_run` sukut true; haqiqiy yozish faqat `dry_run:false` + `tasdiq:true`.
 * Preview rejimi yo'q toolda — faqat `tasdiq:true`. Tool o'zining `tasdiq` maydoniga ega bo'lsa, u saqlanadi.
 */
export function yozishSiyosati(t: Pick<ToolTarif, 'nom' | 'kirish'>, a: Record<string, unknown>): YozishNatija {
  const { tasdiq, ...qolgan } = a;
  const out: Record<string, unknown> = tasdiqOzida(t) ? { ...qolgan, tasdiq } : qolgan;
  if (!dryRunBor(t)) {
    if (tasdiq !== true) return { kod: 'TASDIQ_KERAK', xato: `TASDIQ_KERAK — ${t.nom}: preview rejimi yo'q — bajarish uchun tasdiq:true kerak (foydalanuvchi roziligi bilan).` };
    return { args: out, haqiqiy: true };
  }
  if (a.dry_run === false) {
    if (tasdiq !== true) return { kod: 'TASDIQ_KERAK', xato: `TASDIQ_KERAK — ${t.nom}: dry_run:false uchun tasdiq:true majburiy. Avval dry_run bilan preview qiling va foydalanuvchi roziligini oling.` };
    return { args: { ...out, dry_run: false }, haqiqiy: true };
  }
  return { args: { ...out, dry_run: true }, haqiqiy: false };
}

/** Argumentlar imzosi (operation_id takrorini tekshirish uchun; operation_id/tasdiq hisobga olinmaydi). */
export function argImzo(a: Record<string, unknown>): string {
  const { operation_id: _o, tasdiq: _t, ...r } = a;
  const tartib = (v: unknown): unknown => Array.isArray(v) ? v.map(tartib)
    : v && typeof v === 'object' ? Object.fromEntries(Object.entries(v as Record<string, unknown>).sort(([x], [y]) => (x < y ? -1 : 1)).map(([k, x]) => [k, tartib(x)]))
    : v;
  return createHash('sha256').update(JSON.stringify(tartib(r))).digest('hex');
}

export type JavobKonvert = { toliq_emas: true; javob_belgi: number; chegara_belgi: number; maslahat: string; boshi: string };

/** Javob chegaradan oshsa — JIM qirqilmaydi: `toliq_emas:true` bayrog'li JSON konvert (boshi + hajmlar + nima qilish kerak). */
export function javobCheklash(text: string, max: number = javobMax()): { text: string; toliq_emas: boolean } {
  if (text.length <= max) return { text, toliq_emas: false };
  const konv: JavobKonvert = {
    toliq_emas: true,
    javob_belgi: text.length,
    chegara_belgi: max,
    maslahat: 'JAVOB_KATTA — natija to\'liq emas (chegaradan oshdi). limit/offset, filtr yoki ixcham rejim bilan toraytiring; quyidagi `boshi` faqat boshlanishi.',
    boshi: text.slice(0, Math.max(0, max - 1000)),
  };
  return { text: JSON.stringify(konv), toliq_emas: true };
}

type Obj = Record<string, unknown>;
const obj = (v: unknown): v is Obj => !!v && typeof v === 'object' && !Array.isArray(v);

/**
 * Massivlarni `maxMassiv` tagacha qisqartiradi; qisqargan har massiv uchun `<kalit>_toliq_emas:true` va `<kalit>_jami_soni`.
 * Natija `maxBelgi` dan oshsa — massiv chegarasi 10 → 5 → 3 → 1 ga tushiriladi; baribir oshsa ildizga `toliq_emas:true` qo'yiladi.
 * Raqamlar va matnlar o'zgarmaydi.
 */
export function ixchamla<T>(qiymat: T, maxBelgi = 9_000, maxMassiv = 10): T {
  const qirq = (v: unknown, n: number): unknown => {
    if (Array.isArray(v)) return v.slice(0, n).map((x) => qirq(x, n));
    if (!obj(v)) return v;
    const out: Obj = {};
    for (const [k, x] of Object.entries(v)) {
      if (Array.isArray(x) && x.length > n) {
        out[k] = x.slice(0, n).map((y) => qirq(y, n));
        out[`${k}_toliq_emas`] = true;
        out[`${k}_jami_soni`] = x.length;
      } else out[k] = qirq(x, n);
    }
    return out;
  };
  let n = maxMassiv;
  let r = qirq(qiymat, n);
  for (const keyingi of [5, 3, 1]) {
    if (JSON.stringify(r).length <= maxBelgi) return r as T;
    n = keyingi;
    r = qirq(qiymat, n);
  }
  if (JSON.stringify(r).length > maxBelgi && obj(r)) return { ...r, toliq_emas: true, izoh: 'ixcham rejimda ham katta — filtr (obyekt_id, davr) bilan toraytiring yoki ixcham:false' } as T;
  return r as T;
}
