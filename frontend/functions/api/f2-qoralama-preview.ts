/**
 * f2-qoralama-preview.ts - SAQLANMAGAN F-2 qoralama jami, faqat O'QISH (egasi 2026-11-17: «F2 oynasi: saqlanmagan qoralama ham server dvigatelidan»).
 *
 *   POST /api/f2-qoralama-preview  { obyekt_id, akt_id?, qatorlar: [{ qatorId, certifiedQuantity, certifiedUnitPrice?, certifiedAmount?, priceIntentionallyAbsent?, rawSnapshot? }] }
 *     -> { ok: true, natija: <t2_f2_qoralama_preview_v1 javobi> }
 *
 * Nega alohida fayl: `/api/sb` — «faqat GET, yozmaydi» o'qish eshigi (testlar/t2_kompaniya.test.cjs); qatorlar URL ga sig'maydi, shuning uchun
 * POST kerak. POST shu yerda, `sb.ts` ga tegilmaydi. Bu handler FAQAT bitta RPC ni chaqiradi (`t2_f2_qoralama_preview_v1`: `stable`, bazaga
 * yozmaydi, statement_timeout 10 s, a'zolik + f2.read RPC ichida takror tekshiriladi) va `Prefer: tx=rollback` qo'shimcha kafolat.
 * Actor FAQAT sessiyadan (mijozdagi p_actor_id e'tiborga olinmaydi); obyekt kompaniyasi sessiya a'zoligida bo'lishi shart; ruxsat f2.read
 * (`_middleware` + `permission-policy` SCOPED_APIS, handler ichida takror). Foydalanuvchi bo'yicha tezlik chegarasi (jarayon ichida).
 */
import { cachedAuthority } from '../_shared/permission-policy';
import { tekshir } from '../_shared/auth';
import { roleAuthority, sessiyaYaroqsizmi, yaroqsizSessiyaJavob } from '../_shared/role-authority';
import { azoKompaniyalar } from '../_shared/tenant-oqish';
import { otaKompaniyasi } from '../_shared/ota-kompaniya';
import { supabaseBaseUrl } from '../_shared/supabase-url';

type Env = { SUPABASE_URL: string; SUPABASE_KEY: string; SESSIYA_KALIT: string };
const NO_STORE = { 'Cache-Control': 'no-store' };
const xato = (status: number, code: string, error: string, extra?: Record<string, string>) =>
  Response.json({ ok: false, code, error }, { status, headers: { ...NO_STORE, ...extra } });

export const MAX_QATOR = 20000;
export const MAX_BODY_BAYT = 8 * 1024 * 1024;
export const TEZLIK_OYNA_MS = 60_000;
export const TEZLIK_MAKS = 60;
const tezlik = new Map<number, number[]>();
export function tezlikTozala(): void { tezlik.clear(); }
/** Foydalanuvchi bo'yicha sirpanuvchi oyna; true = ruxsat. */
function tezlikOtdi(uid: number, hozir = Date.now()): boolean {
  const arr = (tezlik.get(uid) ?? []).filter((t) => hozir - t < TEZLIK_OYNA_MS);
  if (arr.length >= TEZLIK_MAKS) { tezlik.set(uid, arr); return false; }
  arr.push(hozir); tezlik.set(uid, arr);
  if (tezlik.size > 5000) for (const [k, v] of tezlik) if (!v.some((t) => hozir - t < TEZLIK_OYNA_MS)) tezlik.delete(k);
  return true;
}

type Qator = Record<string, unknown>;
/** Mijoz qatorlarini RPC shakliga keltiradi; yaroqsiz bo'lsa null. Noma'lum narx/summa null (0 emas). */
export function qatorlarTozala(xom: unknown): Qator[] | null {
  if (!Array.isArray(xom) || xom.length > MAX_QATOR) return null;
  const num = (v: unknown) => (v == null ? null : typeof v === 'number' && Number.isFinite(v) ? v : NaN);
  const out: Qator[] = [];
  for (const r of xom as Array<Record<string, unknown>>) {
    const id = Number(r?.qatorId ?? r?.qator_id);
    const miqdor = num(r?.certifiedQuantity ?? r?.certified_quantity), narx = num(r?.certifiedUnitPrice ?? r?.certified_unit_price), summa = num(r?.certifiedAmount ?? r?.certified_amount);
    if (!Number.isSafeInteger(id) || id <= 0 || miqdor == null || Number.isNaN(miqdor) || Number.isNaN(narx) || Number.isNaN(summa)) return null;
    /* Storno belgilari saqlash bilan bir xil o'tadi: usiz storno va yangi hajm bir ishda «takror qator» bo'lib ko'rinardi. */
    const raw = (r?.rawSnapshot ?? r?.raw_snapshot) as { stornoOf?: unknown; source?: unknown; manba_akt_qator_id?: unknown } | null | undefined;
    out.push({ qator_id: id, certified_quantity: miqdor, certified_unit_price: narx, certified_amount: summa,
      price_intentionally_absent: (r?.priceIntentionallyAbsent ?? r?.price_intentionally_absent) === true,
      ...(raw && raw.stornoOf != null ? { raw_snapshot: { stornoOf: String(raw.stornoOf), ...(raw.source === 'storno' ? { source: 'storno' } : {}),
        ...(raw.manba_akt_qator_id != null ? { manba_akt_qator_id: String(raw.manba_akt_qator_id) } : {}) } } : {}) });
  }
  return out;
}

export const onRequestPost: PagesFunction<Env> = async (ctx) => {
  try {
    const env = ctx.env;
    let sess = cachedAuthority(ctx) ?? await tekshir(ctx.request.headers.get('Cookie'), env.SESSIYA_KALIT);
    if (!sess) return xato(401, 'AUTH_REQUIRED', 'Kirish talab qilinadi');
    if (!env.SUPABASE_URL || !env.SUPABASE_KEY) return xato(503, 'SOZLANMAGAN', 'Supabase sozlanmagan');
    const tekshirilgan = sess;
    sess = cachedAuthority(ctx) ?? await roleAuthority(sess, env);
    if (!sess && sessiyaYaroqsizmi(tekshirilgan)) return yaroqsizSessiyaJavob();
    if (!sess) return xato(503, 'AUTHORITY_UNAVAILABLE', 'Joriy ruxsatlarni tekshirib bo\'lmadi');
    const actor = sess.foydalanuvchi_id;
    if (!Number.isSafeInteger(actor) || (actor as number) <= 0) return xato(401, 'AUTH_REQUIRED', 'Sessiyada foydalanuvchi yo\'q');
    if (!Array.isArray(sess.kompaniyalar)) return xato(401, 'SESSION_STALE', 'Sessiyani yangilang');

    if (!tezlikOtdi(actor as number)) return xato(429, 'RATE_LIMITED', 'So\'rovlar juda tez-tez', { 'Retry-After': String(Math.ceil(TEZLIK_OYNA_MS / 1000)) });

    const uzunlik = Number(ctx.request.headers.get('Content-Length') ?? 0);
    if (uzunlik > MAX_BODY_BAYT) return xato(413, 'BODY_TOO_LARGE', 'So\'rov juda katta');
    let body: Record<string, unknown>;
    try {
      const matn = await ctx.request.text();
      if (matn.length > MAX_BODY_BAYT) return xato(413, 'BODY_TOO_LARGE', 'So\'rov juda katta');
      const p = JSON.parse(matn);
      if (!p || typeof p !== 'object' || Array.isArray(p)) return xato(400, 'BODY_INVALID', 'Tana noto\'g\'ri');
      body = p as Record<string, unknown>;
    } catch { return xato(400, 'BODY_INVALID', 'Tana noto\'g\'ri'); }

    const obyektId = Number(body.obyekt_id);
    if (!Number.isSafeInteger(obyektId) || obyektId <= 0) return xato(400, 'OBYEKT_ID', 'obyekt_id noto\'g\'ri');
    let aktId: number | null = null;
    if (body.akt_id != null && body.akt_id !== '') {
      aktId = Number(body.akt_id);
      if (!Number.isSafeInteger(aktId) || aktId <= 0) return xato(400, 'AKT_ID', 'akt_id noto\'g\'ri');
    }
    const qatorlar = qatorlarTozala(body.qatorlar);
    if (!qatorlar) return xato(400, 'QATORLAR', 'qatorlar noto\'g\'ri (massiv, <= 20000, qator_id/miqdor to\'g\'ri bo\'lishi kerak)');

    let kid: number | null;
    try { kid = await otaKompaniyasi(env, 't2_obyekt', obyektId); }
    catch { return xato(502, 'TENANT_CHECK_FAILED', 'Obyekt tegishliligini tekshirib bo\'lmadi'); }
    if (kid == null || !azoKompaniyalar(sess).includes(kid)) return xato(403, 'TENANT_FORBIDDEN', 'Bu obyektga ruxsat yo\'q');
    if (sess.rol !== 'superadmin') {
      if (!sess.permissionsByCompany) return xato(503, 'AUTHORITY_SCHEMA_REQUIRED', 'Ruxsatlar xaritasi yo\'q');
      const bor = sess.permissionsByCompany[kid] ?? [];
      if (!bor.includes('company.read') || !bor.includes('f2.read')) return xato(403, 'PERMISSION_DENIED', 'Ruxsat yetarli emas');
    }

    const rr = await fetch(supabaseBaseUrl(env.SUPABASE_URL) + '/rest/v1/rpc/t2_f2_qoralama_preview_v1', {
      method: 'POST',
      headers: { apikey: env.SUPABASE_KEY, Authorization: 'Bearer ' + env.SUPABASE_KEY, 'Content-Type': 'application/json', Prefer: 'tx=rollback' },
      body: JSON.stringify({ p_obyekt_id: obyektId, p_akt_id: aktId, p_actor_id: actor, p_qatorlar: qatorlar }),
    });
    if (!rr.ok) {
      let kod = ''; try { kod = String(((await rr.json()) as { code?: unknown }).code ?? ''); } catch { /* javob JSON emas */ }
      return kod === '42501' ? xato(403, 'PERMISSION_DENIED', 'Ruxsat yetarli emas') : xato(502, 'PREVIEW_XATO', 'F2 server hisobi olinmadi');
    }
    const natija = await rr.json();
    return Response.json({ ok: true, natija }, { headers: NO_STORE });
  } catch (err: unknown) {
    return xato(502, 'PREVIEW_XATO', err instanceof Error ? err.message.slice(0, 160) : 'Hisoblab bo\'lmadi');
  }
};
