/**
 * /api/qr-holat - QR HOLATI (faqat GET): skaner qilingan qog'oz haqiqiymi, amaldami va AYNAN SHU odamdan nima kutilmoqda. Sayt (/t/<token>) va Android bitta javobni oladi.
 *
 *   GET ?token=<22 belgi>  -> QrHolat (src/lib/imzo/qr-holat.ts) + imzolar[]; shakl: docs/HUJJAT_ISHONCH.md
 *
 * Sessiya IXTIYORIY: kim ekanini va nima ko'rishini SERVER hal qiladi (cookie -> yangi vakolat -> SQL `t2_nashr_holat_v1`), mijoz bayrog'i yo'q.
 * Kirmagan/begona odamga: xulosa, tur, qog'ozdagi raqam/sana, tomon nomlari, mazmun xeshi, imzolar. Summa hech kimga qaytmaydi; ichki id - faqat tomonga, amal havolasida.
 * Topilmagan va shakli noto'g'ri token - bir xil 404. Server xatosi «topilmadi» deb ko'rsatilmaydi (500/503). IP bo'yicha 30/daqiqa. no-store.
 */
import { tezlikOmbori } from '../_shared/imzo';
import { NO_STORE } from '../_shared/imzo-ochiq';
import { qrAktor, qrHolatJavobi, type QrEnv } from '../_shared/qr-holat-javob';
import { tokenMi } from '../../src/lib/imzo/yadro';

export const holatUrinish = tezlikOmbori();
const json = (b: unknown, status = 200, h: Record<string, string> = {}) => Response.json(b, { status, headers: { ...NO_STORE, ...h } });

export const onRequestGet: PagesFunction<QrEnv> = async (ctx) => {
  const ip = ctx.request.headers.get('CF-Connecting-IP') || 'noma\'lum';
  if (holatUrinish.oshdi('q:' + ip, 30, 60_000)) return json({ ok: false, code: 'KOP_URINISH' }, 429, { 'Retry-After': '60' });
  const token = new URL(ctx.request.url).searchParams.get('token');
  const r = await qrHolatJavobi(ctx.env, token, tokenMi(token) ? await qrAktor(ctx) : null);
  return json(r.body, r.status);
};
