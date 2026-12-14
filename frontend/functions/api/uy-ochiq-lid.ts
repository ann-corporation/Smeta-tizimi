/**
 * /api/uy-ochiq-lid (POST) — xaridorning so'rovi (telefon yoki Telegram) ochiq sahifadan. KIRMASDAN.
 * Himoya qatlamlari: tana hajmi + IP chegarasi (bot-himoya, 'ochiq' sinfi), cross-site rad, honeypot, ixtiyoriy Turnstile (TURNSTILE_SECRET),
 * RPC ichida telefon (5/sutka) va loyiha (300/soat) chegarasi, rozilik majburiy, operation_id bilan idempotent.
 * RPC: t2_sotuv_ochiq_lid_v1 (mijoz + bitim 'lid', manba sayt|telegram, outbox 'sotuv.lid'). Javobda ichki ID/telefon YO'Q.
 */
import { lidYuk, lidYubor, LID_XATO, type UyEnv } from '../_shared/uy-ochiq';
import { turnstileTekshir, turnstileXabar, turnstileYoqilgan } from '../_shared/turnstile';

const NO = { 'Cache-Control': 'no-store' };
let ogohlantirildi = false;
const xato = (code: string, status: number, error?: string) =>
  Response.json({ ok: false, code, error: error ?? LID_XATO[code]?.xabar }, { status, headers: NO });

export const onRequestPost: PagesFunction<UyEnv> = async (ctx) => {
  const req = ctx.request;
  if (req.headers.get('Sec-Fetch-Site') === 'cross-site') return xato('RAD', 403);
  if (!/application\/json/i.test(req.headers.get('Content-Type') || '')) return xato('TALAB_NOTOGRI', 400);
  let tana: unknown;
  try { tana = await req.json(); } catch { return xato('TALAB_NOTOGRI', 400); }
  const y = lidYuk(tana);
  if (!y.ok) {
    if (y.code === 'BOT') return Response.json({ ok: true }, { headers: NO }); // honeypot: bot muvaffaqiyat deb o'ylaydi, hech narsa yozilmaydi
    return xato(y.code, LID_XATO[y.code]?.status ?? 400);
  }
  // Prodda CAPTCHA'siz ishlash jim bo'lmasin (isolate boshiga bir marta jurnalga yoziladi; localhost/dev'da emas).
  if (!ogohlantirildi && !turnstileYoqilgan(ctx.env) && !/^(localhost|127\.0\.0\.1|\[::1\])$/.test(new URL(req.url).hostname)) {
    ogohlantirildi = true;
    console.warn(JSON.stringify({ t: 'uy-ochiq-lid', ogohlantirish: 'TURNSTILE_SECRET_YOQ', izoh: 'ochiq sorov formasi CAPTCHA siz ishlayapti' }));
  }
  const ts = await turnstileTekshir(ctx.env, (tana as Record<string, unknown>).turnstile_token, req.headers.get('CF-Connecting-IP'));
  if (!ts.ok) return xato(ts.code, ts.code === 'TURNSTILE_XIZMAT' ? 503 : 400, turnstileXabar(ts.code));
  const r = await lidYubor(ctx.env, y.slug, y.p, y.op);
  return Response.json(r.tana, { status: r.status, headers: NO });
};
