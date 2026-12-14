/** GET /api/tolov/holat?sorov=ID — to'lov qaytish sahifasi uchun buyurtma holati (ETag/304). Mantiq: _shared/tolov-veb.ts. */
import { buyurtmaHolat } from '../../_shared/tolov-veb';
import type { TolovEnv } from '../../_shared/tolov-provayder';

export const onRequestGet: PagesFunction<TolovEnv> = (ctx) => buyurtmaHolat(ctx.request, ctx.env);
