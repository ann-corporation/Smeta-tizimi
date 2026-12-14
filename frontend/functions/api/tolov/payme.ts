/** POST /api/tolov/payme — Payme Merchant API (JSON-RPC 2.0). Kabinetdagi Endpoint URL: https://<sayt>/api/tolov/payme. Mantiq: _shared/tolov-provayder.ts. */
import { paymeIshla, type TolovEnv } from '../../_shared/tolov-provayder';

export const onRequest: PagesFunction<TolovEnv> = (ctx) => paymeIshla(ctx.request, ctx.env);
