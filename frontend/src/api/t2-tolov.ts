/**
 * Token onlayn to'lov (Payme / Click) — veb mijozi. Server: functions/api/tolov/{sozlama,buyurtma,holat}.ts (functions/_shared/tolov-veb.ts).
 * Summa/token mijozdan YUBORILMAYDI: faqat paket kodi va usul; narx serverda (t2_token_paket). Sirlar mijozga hech qachon kelmaydi.
 */
import { yangiOperationId } from './supabase';
import { tilOl } from '../i18n/til';

export type TolovProvayder = 'payme' | 'click';
export type TolovSozlama = { payme: boolean; click: boolean; sinov: boolean; paketlar: { kod: string; placeholder: boolean }[] };
export type TolovHolat = { sorov_id: number; holat: 'kutilmoqda' | 'tasdiqlandi' | 'rad' | 'bekor'; usul: string; token: number; summa_som: number; tranzaksiya_holat: string | null; balans: number };

const JSON_SARL = { 'Content-Type': 'application/json' };

/** Qaysi provayderlar yoqilgan (sozlanmaganlari UIda yashiriladi). Xatoda — hech biri. */
export async function tolovSozlamaOl(): Promise<TolovSozlama> {
  try {
    const r = await fetch('/api/tolov/sozlama', { credentials: 'same-origin' });
    const j = await r.json() as Partial<TolovSozlama> & { ok?: boolean };
    if (j.ok) return { payme: !!j.payme, click: !!j.click, sinov: !!j.sinov, paketlar: Array.isArray(j.paketlar) ? j.paketlar : [] };
  } catch { /* tarmoq xatosi — onlayn to'lov ko'rsatilmaydi */ }
  return { payme: false, click: false, sinov: false, paketlar: [] };
}

export type BuyurtmaNatija = { ok: true; sorovId: number; url: string } | { ok: false; code: string; xabar: string };

/** Buyurtma yaratadi (idempotent: operationId) va provayder checkout manzilini qaytaradi. */
export async function tolovBuyurtma(p: { kompaniyaId: number; paketKod: string; usul: TolovProvayder; operationId?: string }): Promise<BuyurtmaNatija> {
  try {
    const til = tilOl() === 'ru' ? 'ru' : tilOl() === 'en' ? 'en' : 'uz';
    const r = await fetch('/api/tolov/buyurtma', { method: 'POST', credentials: 'same-origin', headers: JSON_SARL,
      body: JSON.stringify({ kompaniya_id: p.kompaniyaId, paket_kod: p.paketKod, usul: p.usul, operation_id: p.operationId ?? yangiOperationId(), til }) });
    const j = await r.json() as { ok?: boolean; sorov_id?: number; url?: string; code?: string; error?: string };
    if (j.ok && j.url && Number.isSafeInteger(j.sorov_id) && /^https:\/\//.test(j.url)) return { ok: true, sorovId: Number(j.sorov_id), url: j.url };
    return { ok: false, code: String(j.code ?? 'XATO'), xabar: j.error ?? '' };
  } catch (e) { return { ok: false, code: 'TARMOQ', xabar: e instanceof Error ? e.message : '' }; }
}

/** Buyurtma holati (server ETag/304 beradi; brauzer o'zi qayta tasdiqlaydi). null — vaqtinchalik xato (qayta uriniladi). */
export async function tolovHolatOl(sorovId: number): Promise<TolovHolat | null> {
  try {
    const r = await fetch('/api/tolov/holat?sorov=' + encodeURIComponent(String(sorovId)), { credentials: 'same-origin' });
    if (!r.ok) return null;
    const j = await r.json() as { ok?: boolean } & TolovHolat;
    return j.ok ? j : null;
  } catch { return null; }
}
