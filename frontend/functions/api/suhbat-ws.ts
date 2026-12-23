/**
 * GET /api/suhbat-ws — messenger real vaqt ulanishi (WebSocket). Auth `/api/suhbat` bilan bir xil (suhbat.ts):
 * aktor sessiyadan, faol kompaniyalar yangi DB vakolatidan; ulanish foydalanuvchining SuhbatUser DO'siga uzatiladi.
 * Brauzer WebSocket'ida cookie ketadi — shuning uchun Origin qat'iy tekshiriladi (cross-site WebSocket hijacking).
 */
import { faollikYoz, ichkiSorov, json, originYaroqli, suhbatAktor, type SuhbatEnv } from './suhbat';

export const onRequestGet: PagesFunction<SuhbatEnv> = async (ctx) => {
  if (!ctx.env.SUHBAT) return json({ ok: false, code: 'SUHBAT_OCHIQ_EMAS' }, 503);
  if (ctx.request.headers.get('Upgrade')?.toLowerCase() !== 'websocket') return json({ ok: false, code: 'UPGRADE_KERAK' }, 426);
  if (!originYaroqli(ctx.request)) return json({ ok: false, code: 'ORIGIN_INVALID' }, 403);
  const aktor = await suhbatAktor(ctx.request, ctx.env);
  if (aktor instanceof Response) return aktor;
  await faollikYoz(ctx.env, aktor.u);
  return ctx.env.SUHBAT.fetch(ichkiSorov(aktor, new URL(ctx.request.url).searchParams.get('x') === '1' ? '/v1/ws?x=1' : '/v1/ws', { headers: { Upgrade: 'websocket' } }));
};
