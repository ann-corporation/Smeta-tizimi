/**
 * /api/imzo-kod - OCHIQ imzo tekshiruvi QISQA KOD bo'yicha (KIRMASDAN, faqat GET). `/tekshir/:kod` sahifasi shuni chaqiradi.
 * Kod - hujjatda bosilgan «Imzo kodi» (XXXXX-XXXXX, zanjir xeshining 50 biti). QR esa `/t/<token>` (128 bit) ga olib boradi.
 *
 *   GET ?kod=XXXXX-XXXXX -> { ok, tur:'imzo', xulosa, hujjat:{turi,tahrir,sana,kompaniya}, imzolar:[{imzolovchi,rol,kompaniya,vaqt,holat,mazmun_xesh,joriy,...}] }
 *   + qr: QrHolat (src/lib/imzo/qr-holat.ts) - hujjatning hozirgi holati va shu odamning keyingi amali; QR skaner bilan bitta hisobdan.
 *
 * Maxfiylik: SUMMA, ichki id, token, ochiq kalit, imzo baytlari QAYTMAYDI. Topilmasa/shakli noto'g'ri bo'lsa - har doim BIR XIL 404.
 * Tezlik cheklovi (isolate xotirasi; qo'shimcha qatlam - Cloudflare WAF, ADR): IP bo'yicha 30/daqiqa, topilmaganlar 10 ta/10 daqiqa
 * (50 bitli kodni terib topishga urinishni to'xtatadi). no-store: holat har so'rovda yangidan tekshiriladi.
 */
import { imzoRpc, tezlikOmbori } from '../_shared/imzo';
import { imzoOchiqJavob, kodNormallash, NO_STORE } from '../_shared/imzo-ochiq';
import { qrAktor, qrHolatJavobi, type QrEnv } from '../_shared/qr-holat-javob';
import { tokenMi } from '../../src/lib/imzo/yadro';

export const kodUrinish = tezlikOmbori();
export const kodXato = tezlikOmbori();
const KOP = () => Response.json({ ok: false, code: 'KOP_URINISH' }, { status: 429, headers: { ...NO_STORE, 'Retry-After': '60' } });
const TOPILMADI = () => Response.json({ ok: false, code: 'TOPILMADI' }, { status: 404, headers: NO_STORE });

/** QR skanerdagi AYNAN O'SHA xulosa. O'qilmasa maydon qo'shilmaydi: sahifa imzo tekshiruvini ko'rsatadi va hujjat holati tekshirilmaganini aytadi. */
async function qrXulosa(ctx: Parameters<typeof qrAktor>[0], token: string): Promise<{ qr?: Record<string, unknown> }> {
  try {
    const h = await qrHolatJavobi(ctx.env, token, await qrAktor(ctx));
    if (h.status !== 200) return {};
    const { imzolar: _imzolar, ...qr } = h.body;   // imzolar javobda bor
    return { qr };
  } catch { return {}; }
}

export const onRequestGet: PagesFunction<QrEnv> = async (ctx) => {
  const ip = ctx.request.headers.get('CF-Connecting-IP') || 'noma\'lum';
  if (kodUrinish.oshdi('k:' + ip, 30, 60_000)) return KOP();
  const kod = kodNormallash(new URL(ctx.request.url).searchParams.get('kod'));
  const topilmadi = () => (kodXato.oshdi('x:' + ip, 10, 600_000) ? KOP() : TOPILMADI());
  if (!kod) return topilmadi();
  const j = await imzoRpc(ctx.env, 't2_imzo_kod_ochiq_v1', { p_kod: kod });
  if (!j) return Response.json({ ok: false, code: 'SERVER_XATO' }, { status: 500, headers: NO_STORE });
  if (j.code === 'SERVER_YANGILANMAGAN') return Response.json({ ok: false, code: 'SERVER_YANGILANMAGAN' }, { status: 503, headers: NO_STORE });
  if (!j.ok || !Array.isArray(j.imzolar) || !tokenMi(j.token)) return topilmadi();
  const r = await imzoOchiqJavob(j, j.token);
  const joriy = (r.imzolar as Array<{ joriy: boolean; holat: string }>).find((q) => q.joriy);
  return Response.json({ ...r, xulosa: joriy?.holat ?? null, ...(await qrXulosa(ctx, j.token)) }, { headers: NO_STORE });
};
