/**
 * GET /api/faollik-ochir?u=<foydalanuvchi_id>&k=<imzo> — faollashtirish eslatmalarini o'chirish (xat/Telegram xabaridagi havola).
 * Imzo (HMAC, SESSIYA_KALIT) noto'g'ri bo'lsa hech narsa o'zgarmaydi. Idempotent. Sessiya shart emas (xatdan bir bosishda).
 */
import { tgRpc, type TgEnv } from '../_shared/telegram';
import { ochirImzoTogri } from '../_shared/faollik-nudge';

const sahifa = (matn: string, status = 200) => new Response(
  `<!doctype html><html lang="uz"><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><title>QURAI</title>` +
  `<body style="font-family:system-ui,sans-serif;max-width:32rem;margin:4rem auto;padding:0 1rem"><p>${matn}</p></body></html>`,
  { status, headers: { 'Content-Type': 'text/html; charset=utf-8', 'Cache-Control': 'no-store' } });

export const onRequestGet: PagesFunction<TgEnv> = async (ctx) => {
  const url = new URL(ctx.request.url);
  const u = Number(url.searchParams.get('u'));
  const k = url.searchParams.get('k') || '';
  if (!Number.isSafeInteger(u) || u <= 0 || !k || !(await ochirImzoTogri(ctx.env, u, k))) {
    return sahifa('Havola noto‘g‘ri yoki eskirgan. / Ссылка недействительна.', 400);
  }
  const r = await tgRpc<{ ok?: boolean }>(ctx.env, 't2_faollik_nudge_ochir_v1', { p_foydalanuvchi_id: u });
  if (!r?.ok) return sahifa('Hozir bajarib bo‘lmadi, keyinroq urinib ko‘ring. / Не удалось, попробуйте позже.', 502);
  return sahifa('Eslatmalar o‘chirildi. Endi sizga bunday xabar yuborilmaydi. / Напоминания отключены.');
};
