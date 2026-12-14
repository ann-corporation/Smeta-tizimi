/** POST /api/tolov/buyurtma — token paketi buyurtmasi + Payme/Click checkout URL (sessiya aktori). Mantiq: _shared/tolov-veb.ts. */
import { buyurtmaYarat } from '../../_shared/tolov-veb';
import type { TolovEnv } from '../../_shared/tolov-provayder';

export const onRequestPost: PagesFunction<TolovEnv> = (ctx) => buyurtmaYarat(ctx.request, ctx.env);
