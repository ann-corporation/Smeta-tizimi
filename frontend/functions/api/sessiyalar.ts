/**
 * /api/sessiyalar — o'z-o'ziga xizmat: foydalanuvchining O'ZINING faol qurilma-sessiyalari (Android/Windows ilova).
 *
 * GET  → { ok, sessiyalar:[{ device_id, platforma, qurilma_nomi, os, ilova_versiya, yaratildi, oxirgi_kirish, tugaydi, joriy }] }
 * POST { amal:'bekor', device_id, operation_id }        → bitta qurilmani yopish (joriysini emas)
 * POST { amal:'boshqalar_bekor', operation_id }         → joriydan boshqa hammasini yopish
 *
 * Actor FAQAT sessiya cookie'sidan (BFF'da qurilma bearer'i → server cookie). Tanadan actor olinmaydi. "Joriy" qurilma BFF tomonidan
 * bog'lanadi (bffDeviceId — soxtalashtirib bo'lmaydi). Token/hash/IP hech qachon qaytmaydi (bazada IP saqlanmaydi).
 * Begona yoki yo'q qurilma bir xil DEVICE_NOT_FOUND. RPC'lar: migratsiya 20270203000900. Audit: t2_desktop_audit.
 */
import { cachedAuthority } from '../_shared/permission-policy';
import { tekshir } from '../_shared/auth';
import { roleAuthority, sessiyaYaroqsizmi, yaroqsizSessiyaJavob } from '../_shared/role-authority';
import { bffDeviceId, desktopRpc, positiveId, uuid, type DesktopEnv } from '../_shared/desktop-device';

const json = (b: unknown, status = 200) => Response.json(b, { status, headers: { 'Cache-Control': 'no-store' } });
const STATUS: Record<string, number> = { CURRENT_DEVICE: 409, CURRENT_DEVICE_INVALID: 409, DEVICE_NOT_FOUND: 404, OPERATION_ID_REQUIRED: 400 };

async function actor(ctx: { request: Request; env: DesktopEnv; data?: unknown }): Promise<number | Response> {
  const verified = await tekshir(ctx.request.headers.get('Cookie'), ctx.env.SESSIYA_KALIT);
  if (!verified || !positiveId(verified.foydalanuvchi_id)) return json({ ok: false, code: 'SESSIYA_YOQ' }, 401);
  const sess = cachedAuthority(ctx) ?? await roleAuthority(verified, ctx.env);
  if (!sess && sessiyaYaroqsizmi(verified)) return yaroqsizSessiyaJavob();
  if (!sess || !positiveId(sess.foydalanuvchi_id)) return json({ ok: false, code: 'AUTHORITY_UNAVAILABLE' }, 503);
  return sess.foydalanuvchi_id;
}

export const onRequestGet: PagesFunction<DesktopEnv> = async ctx => {
  const id = await actor(ctx);
  if (id instanceof Response) return id;
  try {
    const r = await desktopRpc(ctx.env, 't2_desktop_sessiyalar_v1', { p_actor_id: id, p_joriy_device_id: bffDeviceId(ctx.request) });
    if (r.ok !== true || !Array.isArray(r.sessiyalar)) return json({ ok: false, code: 'SERVER_XATO' }, 500);
    return json({ ok: true, sessiyalar: r.sessiyalar });
  } catch { return json({ ok: false, code: 'SERVER_XATO' }, 503); }
};

export const onRequestPost: PagesFunction<DesktopEnv> = async ctx => {
  const origin = ctx.request.headers.get('Origin');
  if (ctx.request.headers.get('Sec-Fetch-Site') === 'cross-site' || (origin && origin !== new URL(ctx.request.url).origin)) return json({ ok: false, code: 'ORIGIN_INVALID' }, 403);
  const id = await actor(ctx);
  if (id instanceof Response) return id;
  let b: Record<string, unknown>;
  try { const p = await ctx.request.json(); if (!p || typeof p !== 'object' || Array.isArray(p)) throw 0; b = p as Record<string, unknown>; }
  catch { return json({ ok: false, code: 'BODY_INVALID' }, 400); }
  if (!uuid(b.operation_id)) return json({ ok: false, code: 'OPERATION_ID_REQUIRED' }, 400);
  const joriy = bffDeviceId(ctx.request);
  try {
    let r: Record<string, unknown>;
    if (b.amal === 'bekor') {
      if (!uuid(b.device_id)) return json({ ok: false, code: 'DEVICE_ID_INVALID' }, 400);
      r = await desktopRpc(ctx.env, 't2_desktop_sessiya_bekor_v1', { p_actor_id: id, p_joriy_device_id: joriy, p_device_id: b.device_id, p_operation_id: b.operation_id });
    } else if (b.amal === 'boshqalar_bekor') {
      r = await desktopRpc(ctx.env, 't2_desktop_sessiya_boshqalar_bekor_v1', { p_actor_id: id, p_joriy_device_id: joriy, p_operation_id: b.operation_id });
    } else return json({ ok: false, code: 'TALAB_NOTOGRI' }, 400);
    if (r.ok !== true) { const code = typeof r.code === 'string' && r.code in STATUS ? r.code : 'SERVER_XATO'; return json({ ok: false, code }, STATUS[code] ?? 500); }
    return json({ ok: true, soni: typeof r.soni === 'number' ? r.soni : 0, takror: r.takror === true });
  } catch { return json({ ok: false, code: 'SERVER_XATO' }, 503); }
};
