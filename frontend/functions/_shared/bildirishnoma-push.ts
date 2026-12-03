/**
 * bildirishnoma-push.ts — t2_bildirishnoma → push (FCM) yetkazuvchisi. Telegram yetkazuvchisi bilan bir xil holat mashinasi
 * (t2_bildirishnoma_push_navbat_v1 → yetkazPush → t2_bildirishnoma_push_natija_v1) va BIR XIL qayta yubormaslik qoidasi.
 * Matn: PII-minimal — faqat qat'iy i18n jumla (hujjat raqami, muddat, summa YO'Q: push qulflangan ekranda ko'rinadi).
 * Bir bildirishnoma — bir nechta qurilma: kamida bittasiga yetsa «yuborildi»; hech biriga yetmagani aniq bo'lsa «xato» (backoff, max urinish);
 * natija noma'lum qurilma bo'lsa «nomalum» (qayta yuborilmaydi).
 */
import { bildirishnomaHavolasi, bildirishnomaMatnKaliti } from '../../src/lib/bildirishnoma-matn';
import { tgTarjima, type NatijaHolat, type TgTil } from './bildirishnoma-yetkaz';
import type { FcmMijoz } from './fcm';

export type PushQurilma = { token: string; til?: TgTil | null };
export type PushQator = { id: number; foydalanuvchi_id: number; mavzu: string; parametrlar?: Record<string, unknown> | null; urinish?: number; qurilmalar?: PushQurilma[] };
export type PushNatija = { id: number; holat: NatijaHolat; xato?: string; yaroqsiz?: string[] };

export function pushSarlavhasi(mavzu: string, til: TgTil): string | null {
  const kalit = bildirishnomaMatnKaliti(mavzu);
  return kalit ? tgTarjima(kalit, til) : null;
}

/** Bitta qatorni yetkazadi. Hech qachon tashlamaydi. */
export async function bittaPush(q: PushQator, fcm: FcmMijoz): Promise<PushNatija> {
  if (!Number.isSafeInteger(q.id) || q.id <= 0) return { id: q.id, holat: 'otkazildi', xato: 'ID' };
  const qurilmalar = (Array.isArray(q.qurilmalar) ? q.qurilmalar : []).filter((d) => typeof d?.token === 'string' && d.token.length >= 20).slice(0, 5);
  if (!qurilmalar.length) return { id: q.id, holat: 'otkazildi', xato: 'QURILMA_YOQ' };
  if (!bildirishnomaMatnKaliti(q.mavzu)) return { id: q.id, holat: 'otkazildi', xato: 'MAVZU_NOMALUM' };
  const havola = bildirishnomaHavolasi({ mavzu: q.mavzu, parametrlar: q.parametrlar });
  let ok = 0; let vaqtincha = 0; let nomalum = 0; const yaroqsiz: string[] = []; let oxirgi = '';
  for (const d of qurilmalar) {
    const til: TgTil = d.til === 'ru' || d.til === 'en' ? d.til : 'uz';
    const sarlavha = pushSarlavhasi(q.mavzu, til) as string;
    let r: Awaited<ReturnType<FcmMijoz['yubor']>>;
    try { r = await fcm.yubor(d.token, { sarlavha, havola }); } catch { r = { holat: 'nomalum', kod: 'ISTISNO' }; }
    if (r.kod) oxirgi = r.kod.replace(/[^\w.:-]/g, '').slice(0, 60);
    if (r.holat === 'ok') ok += 1;
    else if (r.holat === 'yaroqsiz') yaroqsiz.push(d.token);
    else if (r.holat === 'vaqtincha') vaqtincha += 1;
    else if (r.holat === 'nomalum') nomalum += 1;
  }
  const qosh = yaroqsiz.length ? { yaroqsiz } : {};
  if (ok > 0) return { id: q.id, holat: 'yuborildi', ...qosh };
  if (nomalum > 0) return { id: q.id, holat: 'nomalum', xato: oxirgi || 'NOMALUM', ...qosh };
  if (vaqtincha > 0) return { id: q.id, holat: 'xato', xato: oxirgi || 'VAQTINCHA', ...qosh };
  return { id: q.id, holat: 'otkazildi', xato: oxirgi || 'QURILMA_YAROQSIZ', ...qosh };
}

export async function yetkazPush(qatorlar: PushQator[], fcm: FcmMijoz): Promise<PushNatija[]> {
  const natija: PushNatija[] = []; const korilgan = new Set<number>();
  for (const q of qatorlar) {
    if (korilgan.has(q.id)) continue;
    korilgan.add(q.id);
    natija.push(await bittaPush(q, fcm));
  }
  return natija;
}
