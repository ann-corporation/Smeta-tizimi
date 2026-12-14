/** POST /api/tolov/click/prepare — Click SHOP API «Prepare» (action=0). Kabinetdagi Prepare URL. Mantiq: _shared/tolov-provayder.ts. */
import { clickIshla, type TolovEnv } from '../../../_shared/tolov-provayder';

export const onRequest: PagesFunction<TolovEnv> = (ctx) => clickIshla(ctx.request, ctx.env, 'prepare');
