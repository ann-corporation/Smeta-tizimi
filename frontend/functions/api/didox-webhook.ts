/**
 * /api/didox-webhook — ESF operatori holat webhooki (yo'l nomi tarixiy; ichi provayderdan mustaqil: functions/_shared/esf/webhook.ts).
 * Sukut holat: ESF_PROVIDER / ESF_WEBHOOK_SECRET o'rnatilmagan → 501 ESF_NOT_CONFIGURED, hech narsa yozilmaydi.
 * Ulanganda: imzo + vaqt tekshiruvi, idempotent yozuv (t2_esf_webhook_qabul_v1), Forma 3 ESF holatiga bog'lash.
 */
import { esfWebhookDepsEnv, esfWebhookQabul } from '../_shared/esf/webhook';
import type { EsfEnv } from '../_shared/esf/provayder';

type Env = EsfEnv & { SUPABASE_URL?: string; SUPABASE_KEY?: string };

export const onRequestPost: PagesFunction<Env> = async (ctx) => esfWebhookQabul(ctx.request, esfWebhookDepsEnv(ctx.env));
