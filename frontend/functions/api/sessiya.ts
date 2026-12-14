import { cachedAuthority } from '../_shared/permission-policy';
import { tekshir } from '../_shared/auth';
import { sessiyaJavob } from '../_shared/sessiya-javob';
import { roleAuthority, sessiyaYaroqsizmi, yaroqsizSessiyaJavob } from '../_shared/role-authority';

/**
 * Joriy sessiya haqida ma'lumot — sayt kim bo'lib kirganini BILISHI uchun.
 * Bulmasa foydalanuvchi admin panelida turib «Раҳбар режимида ёзиш мумкин эмас»
 * xatosini oladi va sababini tushunmaydi.
 */
export const onRequestGet: PagesFunction<{ SESSIYA_KALIT: string; SUPABASE_URL: string; SUPABASE_KEY: string }> = async (ctx) => {
  const secret = ctx.env.SESSIYA_KALIT;
  let sess = cachedAuthority(ctx) ?? await tekshir(ctx.request.headers.get('Cookie'), secret);
  if (!sess) return Response.json({ ok: false }, { status: 401 });
  const tekshirilgan = sess;
  sess = cachedAuthority(ctx) ?? await roleAuthority(sess, ctx.env);
  if (!sess && sessiyaYaroqsizmi(tekshirilgan)) return yaroqsizSessiyaJavob();
  if (!sess) return Response.json({ ok: false, code: 'AUTHORITY_UNAVAILABLE' }, { status: 503 });

  return Response.json(sessiyaJavob(sess, secret));
};
