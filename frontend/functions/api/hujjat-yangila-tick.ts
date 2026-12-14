/**
 * POST /api/hujjat-yangila-tick - «Hujjat doim tayyor» ishlovchisi (GitHub Actions: .github/workflows/hujjat-yangila.yml, har 5 daqiqa;
 * qo'shimcha: paket ro'yxati ochilganda `hujjat-maydoni` ushbu ishlovchini fonda ham chaqiradi - GitHub cron kechikishini yopadi).
 * Kirish FAQAT `X-Cron-Kalit` (BILDIRISHNOMA_CRON_KALIT). Avval muddati kelgan navbat, bo'sh navbatda eski F-2 larning bitta partiyasi.
 * Token YECHILMAYDI. Javob: { backfill, natija: { korildi, yangilandi, otkazildi, xato } }.
 */
import { cronKalitTekshir } from './bildirishnoma-yetkaz';
import { hmRpc } from '../_shared/hujjat-maydoni';
import { haqiqiyDeps, navbatniIshla, rpcXatoKodi, type YangilaEnv } from '../_shared/hujjat-yangila';

type Env = YangilaEnv & { BILDIRISHNOMA_CRON_KALIT?: string };

export const onRequestPost: PagesFunction<Env> = async (ctx) => {
  const k = cronKalitTekshir(ctx.request, ctx.env.BILDIRISHNOMA_CRON_KALIT);
  if (k === 'sozlanmagan') return Response.json({ ok: false, code: 'CRON_SOZLANMAGAN' }, { status: 503 });
  if (k === 'rad') return Response.json({ ok: false, code: 'RAD' }, { status: 403 });
  try {
    const b = await ctx.request.json().catch(() => null) as { limit?: number; faqat_navbat?: boolean } | null;
    const limit = Math.min(Math.max(Math.trunc(Number(b?.limit)) || 4, 1), 10);
    const natija = await navbatniIshla(haqiqiyDeps(ctx), { limit, byudjetMs: 20_000 });
    if (natija.xato > 0) console.error(JSON.stringify({ hujjat_yangila: 'xato', soni: natija.xato, xatolar: natija.xatolar.slice(0, 5) }));
    const headers = { 'Cache-Control': 'no-store' };
    // F0: faqat_navbat - navbat bo'sh bo'lsa eski F-2 backfill (og'ir) ishlamaydi.
    if (natija.korildi > 0 || natija.band || b?.faqat_navbat === true) return Response.json({ ok: true, backfill: { qoshildi: 0, keyinga_qoldi: true }, natija }, { headers });

    const bf = await hmRpc(ctx.env, 't2_hujjat_yangila_backfill_v2', { p_oy: 3, p_limit: 24 });
    if (!bf.httpOk || bf.body?.ok !== true) return Response.json({ ok: false, code: 'NAVBAT_BACKFILL_XATO', sabab: rpcXatoKodi(bf.body), natija }, { status: 502 });
    return Response.json({ ok: true, backfill: { qoshildi: bf.body.qoshildi, allaqachon: bf.body.allaqachon === true, davomi_bor: bf.body.davomi_bor === true }, natija }, { headers });
  } catch (e) {
    return Response.json({ ok: false, code: 'YANGILA_XATO', xato: String((e as Error)?.message || e).slice(0, 200) }, { status: 500 });
  }
};
