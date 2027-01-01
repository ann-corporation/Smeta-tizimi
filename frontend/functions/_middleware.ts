import { eskiHostYonlantir } from './_shared/eski-host';
import { apiYolNotogri, dbGuardBilanOt, himoyaTekshir, type HimoyaEnv } from './_shared/bot-himoya';

type Env = { PUBLIC_ORIGIN?: string; ESKI_HOST_YONLANTIRISH?: string } & HimoyaEnv;

/** Bot himoyasi (2026-12-04, docs/ops/BOT_HIMOYA.md): /api/* uchun hajm + token-bucket + DB guard — bazaga yetmasdan. Statik fayllarga tegmaydi. */
const himoya: PagesFunction<Env> = async (ctx) => {
  /* BOT_HIMOYA_OFF ga bog'liq emas: bu chegara emas, ruxsat qatlamining to'g'ri ishlash sharti. */
  if (apiYolNotogri(new URL(ctx.request.url).pathname)) return Response.json({ ok: false, code: 'YOL_TOPILMADI' }, { status: 404 });
  const rad = himoyaTekshir(ctx.request, ctx.env);
  if (rad) return rad;
  return dbGuardBilanOt(ctx.request, ctx.env, () => ctx.next());
};

/** Domen ko'chishi: eski hostdagi brauzer sahifalari → qurai.uz (301); qolgan hamma narsa o'zgarmaydi. Qoidalar: _shared/eski-host.ts. */
const eskiHost: PagesFunction<Env> = async (ctx) => eskiHostYonlantir(ctx.request, ctx.env) ?? ctx.next();

export const onRequest: PagesFunction<Env>[] = [himoya, eskiHost];
