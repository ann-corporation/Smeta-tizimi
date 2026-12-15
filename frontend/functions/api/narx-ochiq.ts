/** GET /api/narx-ochiq — ochiq /narx sahifasi uchun token paketlari (kirishsiz). Mantiq: _shared/narx-ochiq.ts. */
import { narxOchiq, type NarxOchiqEnv } from '../_shared/narx-ochiq';

export const onRequestGet: PagesFunction<NarxOchiqEnv> = (ctx) => narxOchiq(ctx.env);
