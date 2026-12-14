/**
 * POST /api/telegram/botlar — F6 xizmat botlarining kunlik fon ishi (GitHub Actions, .github/workflows/botlar-kunlik.yml; soatiga bir marta).
 *
 *  • Kirish FAQAT `X-Cron-Kalit` (BILDIRISHNOMA_CRON_KALIT, kamida 24 belgi) — telegram/kunlik bilan bir xil sir; sozlanmagan → 503, noto'g'ri → 403.
 *  • Hisob bazada (t2_bot_navbat_v1 / t2_bot_ish_v1): kuniga BIR marta, SQL, LLMsiz, token yechilmaydi; bu yerda faqat YETKAZISH:
 *      1) suhbatga: mavjud Worker (service binding SUHBAT) — bot aktor sifatida `/v1/dm` + `/v1/suhbat/:id/xabar` (yangi polling/WS yo'q: oqim F3 yadrosi);
 *      2) Telegramga: faqat foydalanuvchi bog'lagan va botda «Telegramga ham» yoqqan bo'lsa (xabarYubor).
 *  • Idempotent: karta bir marta hisoblanadi (unique foydalanuvchi+bot+sana); klient_id kartadan olinadi, qayta urinish bir xil xabar.
 *  • Partiyalab: har chaqiruvda ≤ 4 (foydalanuvchi, bot) — Cloudflare tashqi so'rov byudjeti; javobda `keyingi`. Javobda faqat sonlar.
 */
import { type TgEnv, saytUrl, tgRpc, tokenBormi, xabarYubor } from '../../_shared/telegram';
import { botDmId, botKlientId } from '../../_shared/bot-katalog';
import { type SuhbatEnv, ichkiSorov } from '../suhbat';
import { cronKalitTekshir } from '../bildirishnoma-yetkaz';

type Env = TgEnv & Partial<Pick<SuhbatEnv, 'SUHBAT'>> & { BILDIRISHNOMA_CRON_KALIT?: string };
export const BOT_PARTIYA = 4;
const javob = (d: unknown, status = 200) => Response.json(d, { status, headers: { 'Cache-Control': 'no-store' } });

type Karta = { id: number; bot_id: number; bot_nom: string; sarlavha: string; matn: string; yol: string; suhbatga: boolean; telegram: { yuborish?: boolean; chat_id?: number; til?: string | null } };

/** Bot nomidan odamga 1:1 suhbatga karta yozadi. Worker ok:true qaytarsa true. */
export async function suhbatgaYubor(env: Pick<Env, 'SUHBAT'>, k: Karta, odamId: number, matn: string): Promise<boolean> {
  if (!env.SUHBAT) return false;
  const aktor = { u: k.bot_id, k: [] as number[] };
  try {
    const dm = await env.SUHBAT.fetch(ichkiSorov(aktor, '/v1/dm', { method: 'POST', body: { hamroh: odamId } }));
    const d = (await dm.json().catch(() => null)) as { ok?: boolean } | null;
    if (!d || d.ok !== true) return false;
    const r = await env.SUHBAT.fetch(ichkiSorov(aktor, `/v1/suhbat/${botDmId(k.bot_id, odamId)}/xabar`, { method: 'POST', body: { klient_id: botKlientId(k.id), matn } }));
    const x = (await r.json().catch(() => null)) as { ok?: boolean } | null;
    return x?.ok === true;
  } catch { return false; }
}

export const onRequestPost: PagesFunction<Env> = async (ctx) => {
  const env = ctx.env;
  const k = cronKalitTekshir(ctx.request, env.BILDIRISHNOMA_CRON_KALIT);
  if (k === 'sozlanmagan') return javob({ ok: false, code: 'SOZLANMAGAN' }, 503);
  if (k === 'rad') return javob({ ok: false, code: 'RAD' }, 403);
  if (!env.SUPABASE_URL || !env.SUPABASE_KEY) return javob({ ok: false, code: 'SERVER_SOZLANMAGAN' }, 503);
  let b: { keyin_id?: unknown } = {};
  try { b = await ctx.request.json(); } catch { b = {}; }
  const keyin = Number.isSafeInteger(Number(b.keyin_id)) && Number(b.keyin_id) > 0 ? Number(b.keyin_id) : 0;

  const n = await tgRpc<{ ok?: boolean; royxat?: { foydalanuvchi_id: number; bot_kod: string }[]; keyingi?: number | null; ozi_ochdi?: number }>(env, 't2_bot_navbat_v1', { p_limit: BOT_PARTIYA, p_keyin_id: keyin });
  if (!n?.ok || !Array.isArray(n.royxat)) return javob({ ok: false, code: 'NAVBAT_XATO' }, 502);

  const tg = tokenBormi(env);
  let karta = 0; let suhbatga = 0; let telegramga = 0; let xato = 0;
  for (const it of n.royxat.slice(0, BOT_PARTIYA)) {
    if (!Number.isSafeInteger(it.foydalanuvchi_id) || it.foydalanuvchi_id <= 0 || typeof it.bot_kod !== 'string') { xato++; continue; }
    const r = await tgRpc<{ ok?: boolean; xabar?: Karta | null }>(env, 't2_bot_ish_v1', { p_user: it.foydalanuvchi_id, p_bot: it.bot_kod });
    if (!r?.ok) { xato++; continue; }
    const x = r.xabar;
    if (!x) continue;
    karta++;
    const matn = `${x.matn}\n\n${saytUrl(env)}${x.yol}`;
    const sOk = x.suhbatga ? await suhbatgaYubor(env, x, it.foydalanuvchi_id, matn) : false;
    let tOk = false;
    if (x.telegram?.yuborish && Number.isSafeInteger(x.telegram.chat_id) && tg) tOk = await xabarYubor(env, x.telegram.chat_id as number, `${x.bot_nom}\n${matn}`);
    if (sOk) suhbatga++;
    if (tOk) telegramga++;
    if ((x.suhbatga && !sOk) || (x.telegram?.yuborish && !tOk)) xato++;
    if (sOk || tOk) await tgRpc(env, 't2_bot_yuborildi_v1', { p_xabar_id: x.id, p_suhbat: sOk, p_telegram: tOk });
  }
  return javob({ ok: true, karta, suhbatga, telegramga, xato, ozi_ochdi: n.ozi_ochdi ?? 0, keyingi: n.keyingi ?? null });
};
