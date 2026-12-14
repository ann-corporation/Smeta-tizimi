/** POST /api/tolov/click/complete — Click SHOP API «Complete» (action=1). Kabinetdagi Complete URL. Mantiq: _shared/tolov-provayder.ts. */
import { clickIshla, type TolovEnv } from '../../../_shared/tolov-provayder';

export const onRequest: PagesFunction<TolovEnv> = (ctx) => clickIshla(ctx.request, ctx.env, 'complete');
