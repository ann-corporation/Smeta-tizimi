/**
 * bildirishnoma-tinch.ts — foydalanuvchi sozlamasi (kanal o'chirgichlari + tinch soat) ni yetkazishga qo'llaydi.
 * Ilova ichidagi bildirishnoma HAR DOIM yoziladi (bu modul unga tegmaydi); bu yerda faqat push va Telegram.
 *
 * Oqim (tg/push bilan bir xil): navbatdan olingan partiya → BITTA so'rovda barcha foydalanuvchilar sozlamasi (qator boshiga so'rov YO'Q)
 * → rejaTuz(): har qator uchun «yubor» | «kanal o'chiq (otkazildi)» | «ushla (tinch soat tugaguncha, yo'qotilmaydi)».
 * Ushlangan qator bazada «navbat» holatida keyingi_urinish = tinch soat oxiri bilan qoladi; yangi cron kerak emas, shu 15 daqiqalik tik oladi.
 * Tinch soat tugagach bir foydalanuvchining 2+ ushlangan qatori BITTA umumiy xabar bo'ladi.
 * Sozlamani o'qib bo'lmasa (null) — hamma narsa bugungidek yuboriladi.
 */
import jamlamaMatnlar from '../../src/i18n/lugat/qism/bildirishnoma-sozlama.json';
import { sozlamaniOqi, qarorChiqar, type Kanal, type Sozlama } from '../../src/lib/bildirishnoma-sozlama';
import { doimiyRadmi, vaqtinchalikmi, type Bogliqlik, type Natija, type NatijaHolat, type TgTil } from './bildirishnoma-yetkaz';
import type { PushNatija, PushQator } from './bildirishnoma-push';
import type { FcmMijoz } from './fcm';
import { tgRpc, type TgEnv } from './telegram';

export type Ushlandi = { id: number; holat: 'ushlandi'; qadar: string };
export type QatorTaglik = { id: number; foydalanuvchi_id: number; mavzu: string; parametrlar?: Record<string, unknown> | null; ushlangan?: boolean };
export type Jamlama<Q> = { foydalanuvchi_id: number; qatorlar: Q[] };
export type Reja<Q, N> = { yubor: Q[]; jamlama: Jamlama<Q>[]; oldindan: (N | Ushlandi)[] };

const LUG = jamlamaMatnlar as Record<string, { ru: string; en: string }>;
export const JAMLAMA_KALIT = 'Tinch soat vaqtida {soni} ta yangi bildirishnoma keldi. Ilovada koʻring.';
export function jamlamaMatni(soni: number, til: TgTil): string {
  const s = til === 'ru' || til === 'en' ? (LUG[JAMLAMA_KALIT]?.[til] ?? JAMLAMA_KALIT) : JAMLAMA_KALIT;
  return s.replace('{soni}', String(soni));
}

/** Partiyadagi foydalanuvchilar sozlamasi (BITTA so'rov). null — o'qib bo'lmadi (RPC yo'q/baza xatosi): chaqiruvchi bugungidek yuboradi. */
export async function sozlamalarOl(env: TgEnv, foydalanuvchilar: number[]): Promise<Map<number, Sozlama> | null> {
  const idlar = [...new Set(foydalanuvchilar.filter((x) => Number.isSafeInteger(x) && x > 0))].slice(0, 400);
  if (!idlar.length) return new Map();
  const r = await tgRpc<{ ok?: boolean; qatorlar?: unknown }>(env, 't2_bildirishnoma_sozlama_toplam_v1', { p_users: idlar });
  if (!r?.ok || !Array.isArray(r.qatorlar)) return null;
  const m = new Map<number, Sozlama>();
  for (const x of r.qatorlar) {
    const id = Number((x as Record<string, unknown> | null)?.foydalanuvchi_id);
    const s = sozlamaniOqi(x);
    if (Number.isSafeInteger(id) && id > 0 && s) m.set(id, s);
  }
  return m;
}

export function rejaTuz<Q extends QatorTaglik>(qatorlar: Q[], sozlamalar: Map<number, Sozlama> | null, kanal: Kanal, hozir: Date): Reja<Q, Natija> {
  const yubor: Q[] = []; const oldindan: (Natija | Ushlandi)[] = []; const ushlanganlar = new Map<number, Q[]>();
  for (const q of qatorlar) {
    const qaror = qarorChiqar(q, kanal, sozlamalar?.get(q.foydalanuvchi_id) ?? null, hozir);
    if (qaror.amal === 'otkaz') oldindan.push({ id: q.id, holat: 'otkazildi', xato: qaror.sabab });
    else if (qaror.amal === 'ushla') oldindan.push({ id: q.id, holat: 'ushlandi', qadar: qaror.qadar.toISOString() });
    else if (q.ushlangan === true) { const a = ushlanganlar.get(q.foydalanuvchi_id) ?? []; a.push(q); ushlanganlar.set(q.foydalanuvchi_id, a); }
    else yubor.push(q);
  }
  const jamlama: Jamlama<Q>[] = [];
  for (const [foydalanuvchi_id, a] of ushlanganlar) {
    if (a.length >= 2) jamlama.push({ foydalanuvchi_id, qatorlar: a });
    else yubor.push(...a);
  }
  return { yubor, jamlama, oldindan };
}

/** Telegram umumiy xabari: bitta xabar, guruhdagi barcha qatorlarga bir xil natija. Hech qachon tashlamaydi. */
export async function jamlamaTelegram(guruhlar: Jamlama<QatorTaglik>[], dep: Bogliqlik): Promise<Natija[]> {
  const out: Natija[] = [];
  for (const g of guruhlar) {
    const hammasiga = (holat: NatijaHolat, xato?: string) => { for (const q of g.qatorlar) out.push(xato ? { id: q.id, holat, xato } : { id: q.id, holat }); };
    let m: Awaited<ReturnType<Bogliqlik['manzil']>>;
    try { m = await dep.manzil(g.foydalanuvchi_id); } catch { m = null; }
    if (m === null) { hammasiga('xato', 'MANZIL_ANIQLANMADI'); continue; }
    if (!m.yuborish || !Number.isSafeInteger(m.chat_id)) { hammasiga('otkazildi', 'ULANMAGAN_YOKI_ROZI_EMAS'); continue; }
    const til: TgTil = m.til === 'ru' || m.til === 'en' ? m.til : 'uz';
    let r: Awaited<ReturnType<Bogliqlik['yubor']>>;
    try { r = await dep.yubor(m.chat_id as number, jamlamaMatni(g.qatorlar.length, til), til, null); } catch { r = { ok: false, description: 'ISTISNO' }; }
    const qisqa = String(r.description || 'NOMALUM').replace(/[^\w .:-]/g, '').slice(0, 120) || 'NOMALUM';
    if (r.ok) hammasiga('yuborildi');
    else if (r.yetdi === false) hammasiga('xato', qisqa);
    else if (doimiyRadmi(r.description)) hammasiga('otkazildi', qisqa);
    else if (vaqtinchalikmi(r.description)) hammasiga('xato', qisqa);
    else hammasiga('nomalum', qisqa);
  }
  return out;
}

/** Push umumiy xabari (bittaPush bilan bir xil natija qoidasi). */
export async function jamlamaPush(guruhlar: Jamlama<PushQator>[], fcm: FcmMijoz): Promise<PushNatija[]> {
  const out: PushNatija[] = [];
  for (const g of guruhlar) {
    const qurilmalar = (g.qatorlar.find((q) => Array.isArray(q.qurilmalar) && q.qurilmalar.length)?.qurilmalar ?? [])
      .filter((d) => typeof d?.token === 'string' && d.token.length >= 20).slice(0, 5);
    const hammasiga = (holat: NatijaHolat, xato?: string, yaroqsiz?: string[]) => g.qatorlar.forEach((q, i) => {
      out.push({ id: q.id, holat, ...(xato ? { xato } : {}), ...(i === 0 && yaroqsiz?.length ? { yaroqsiz } : {}) });
    });
    if (!qurilmalar.length) { hammasiga('otkazildi', 'QURILMA_YOQ'); continue; }
    let ok = 0; let vaqtincha = 0; let nomalum = 0; let oxirgi = ''; const yaroqsiz: string[] = [];
    for (const d of qurilmalar) {
      const til: TgTil = d.til === 'ru' || d.til === 'en' ? d.til : 'uz';
      let r: Awaited<ReturnType<FcmMijoz['yubor']>>;
      try { r = await fcm.yubor(d.token, { sarlavha: jamlamaMatni(g.qatorlar.length, til), havola: null }); } catch { r = { holat: 'nomalum', kod: 'ISTISNO' }; }
      if (r.kod) oxirgi = r.kod.replace(/[^\w.:-]/g, '').slice(0, 60);
      if (r.holat === 'ok') ok += 1; else if (r.holat === 'yaroqsiz') yaroqsiz.push(d.token); else if (r.holat === 'vaqtincha') vaqtincha += 1; else if (r.holat === 'nomalum') nomalum += 1;
    }
    if (ok > 0) hammasiga('yuborildi', undefined, yaroqsiz);
    else if (nomalum > 0) hammasiga('nomalum', oxirgi || 'NOMALUM', yaroqsiz);
    else if (vaqtincha > 0) hammasiga('xato', oxirgi || 'VAQTINCHA', yaroqsiz);
    else hammasiga('otkazildi', oxirgi || 'QURILMA_YAROQSIZ', yaroqsiz);
  }
  return out;
}

/** Natijalarni ajratadi: yetkazilganlar (xulosa uchun) va ushlanganlar soni. */
export function ushlanganSoni(n: ReadonlyArray<{ holat: string }>): number { return n.filter((x) => x.holat === 'ushlandi').length; }
export function yetkazilganlar<T extends { holat: string }>(n: Array<T | Ushlandi>): T[] { return n.filter((x) => x.holat !== 'ushlandi') as T[]; }
