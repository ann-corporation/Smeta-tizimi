/** GET /api/tolov/sozlama — qaysi to'lov provayderlari yoqilgan (sirlarsiz). Mantiq: _shared/tolov-veb.ts. */
import { tolovSozlama } from '../../_shared/tolov-veb';
import type { TolovEnv } from '../../_shared/tolov-provayder';

export const onRequestGet: PagesFunction<TolovEnv> = (ctx) => tolovSozlama(ctx.request, ctx.env);
