/**
 * hujjat-ol.ts — FILE-TRUTH-001 CANONICAL DOCUMENT DOWNLOAD
 * ═══════════════════════════════════════════════════════════════════
 * UI -> Cloudflare -> authorization -> R2. Never Drive. If the Drive
 * replica is gone the document still downloads from R2.
 *
 *   GET /api/hujjat-ol?id=<document_id>     (session cookie)
 *   ...&korish=1  — rasm ekranda ochiladi (inline). Faqat rasm turlari; boshqa hammasi avvalgidek yuklab olinadi.
 */
import { cachedAuthority } from '../_shared/permission-policy';
import { tekshir } from '../_shared/auth';
import { supabaseBaseUrl } from '../_shared/supabase-url';
import { hujjatTuri, legacyHujjatmi, pullikTurmi, tolovDalili, tolovRad } from '../_shared/hujjat-tolov';
import { mazmunXeshi } from '../../src/api/mazmun-xesh';
import { dalachimi, dalaHujjatlari } from '../_shared/dala-doira';

/** Mazmun xeshi uchun baytlarni xotiraga o'qish chegarasi (hujjat-yukla CANONICAL_HASH_INLINE_LIMIT bilan bir xil). */
const MAZMUN_CHEGARA = 25 * 1024 * 1024;

/** Brauzerda ochish xavfsiz bo'lgan rastr rasmlar. SVG va HTML ataylab yo'q: ular bizning domenimizda skript ishga tushira oladi. */
const KORISH_TURLARI = new Set(['image/jpeg', 'image/png', 'image/webp', 'image/gif']);

type Env = { SUPABASE_URL: string; SUPABASE_KEY: string; SESSIYA_KALIT: string; R2_CANONICAL: R2Bucket; HUJJAT_TOLOV_MAJBURIY_SANA?: string };

async function rpc(env: Env, name: string, args: Record<string, unknown>) {
  const r = await fetch(supabaseBaseUrl(env.SUPABASE_URL) + '/rest/v1/rpc/' + name, {
    method: 'POST',
    headers: { apikey: env.SUPABASE_KEY, Authorization: 'Bearer ' + env.SUPABASE_KEY, 'Content-Type': 'application/json' },
    body: JSON.stringify(args),
  });
  const text = await r.text();
  let j: any = null;
  try { j = JSON.parse(text); } catch { /* keep raw */ }
  return { httpOk: r.ok, body: j, raw: text };
}

export const onRequestGet: PagesFunction<Env> = async (ctx) => {
  try {
    const sess = cachedAuthority(ctx) ?? await tekshir(ctx.request.headers.get('Cookie'), ctx.env.SESSIYA_KALIT);
    if (!sess) return Response.json({ ok: false, code: 'AUTH_REQUIRED' }, { status: 401 });
    const actorId = (sess as any).foydalanuvchi_id;
    if (actorId == null) return Response.json({ ok: false, code: 'AUTH_REQUIRED' }, { status: 401 });

    const id = Number(new URL(ctx.request.url).searchParams.get('id'));
    if (!id) return Response.json({ ok: false, code: 'DOCUMENT_CONTEXT_REQUIRED' }, { status: 400 });

    // Authorization + canonical row (RLS-equivalent check inside the RPC).
    let res = await rpc(ctx.env, 't2_document_canonical_get_v1', { p_actor_id: actorId, p_document_id: id });
    // DALA ODAMI (usta, brigadir): a'zolikning o'zi yetmaydi - faqat o'zi yuklagan fayl yoki o'z obyektidagi ish surati. Quyidagi aniq hujjatga berilgan yo'llar ochiq qoladi.
    if (res.httpOk && res.body?.ok === true && dalachimi(sess, Number(res.body.kompaniya_id))) {
      const ruxsat = await dalaHujjatlari(ctx.env, Number(actorId), [id]);
      if (!ruxsat) return Response.json({ ok: false, code: 'SCOPE_UNAVAILABLE', xato: 'Server vaqtincha javob bermadi.' }, { status: 503 });
      if (!ruxsat.has(id)) res = { httpOk: true, body: { ok: false, code: 'DOCUMENT_FORBIDDEN' }, raw: '' };
    }
    // T2-ZAKAZCHIK-TOMON-001: hujjat egasi bo'lmagan, lekin unga TAQDIM qilingan hujjatning qabul qiluvchisi (faol aloqa) —
    // faqat shu aniq hujjat. Egalik tekshiruvi o'zgarmaydi: avval canonical yo'l, u rad etsagina tomon yo'li.
    if ((!res.httpOk || !res.body || res.body.ok !== true) && (!res.body || !['DOCUMENT_NOT_FOUND', 'CANONICAL_BINARY_MISSING'].includes(res.body.code))) {
      const tomon = await rpc(ctx.env, 't2_tomon_hujjat_ol_v1', { p_actor_id: actorId, p_document_id: id });
      if (tomon.httpOk && tomon.body && tomon.body.ok === true) res = tomon;
    }
    // HUJJAT-AYLANISH-001: tasdiq zanjiri qatnashchisi yoki xat qabul qiluvchisi — faqat shu aniq hujjat.
    if ((!res.httpOk || !res.body || res.body.ok !== true) && (!res.body || res.body.code !== 'CANONICAL_BINARY_MISSING')) {
      const aylanish = await rpc(ctx.env, 't2_hujjat_aylanish_hujjat_ol_v1', { p_actor_id: actorId, p_document_id: id });
      if (aylanish.httpOk && aylanish.body && aylanish.body.ok === true) res = aylanish;
    }
    // LOYIHACHI: chizma revizyasi faylini egasi yoki unga chiqarilgan taqdim qabul qiluvchisi (faol aloqa) yuklab oladi.
    if ((!res.httpOk || !res.body || res.body.ok !== true) && (!res.body || res.body.code !== 'CANONICAL_BINARY_MISSING')) {
      const chizma = await rpc(ctx.env, 't2_chizma_fayl_ol_v1', { p_actor_id: actorId, p_document_id: id });
      if (chizma.httpOk && chizma.body && chizma.body.ok === true) res = chizma;
    }
    // SHAXSIY IMZO / MANBA QR: nashr nusxasi yoki imzolangan hujjat - obyektga TOMON GRANTI bo'lgan kompaniya a'zosi (t2_tomon_ruxsat_bor), faqat shu aniq hujjat.
    if ((!res.httpOk || !res.body || res.body.ok !== true) && (!res.body || res.body.code !== 'CANONICAL_BINARY_MISSING')) {
      const nashr = await rpc(ctx.env, 't2_nashr_hujjat_ol_v1', { p_actor_id: actorId, p_document_id: id });
      if (nashr.httpOk && nashr.body && nashr.body.ok === true) res = nashr;
    }
    // ULASHILGAN FOTO-DALIL: obyektga amaldagi «foto» ruxsati bor kompaniya a'zosi, faqat shu foto (20270301200000).
    if ((!res.httpOk || !res.body || res.body.ok !== true) && (!res.body || res.body.code !== 'CANONICAL_BINARY_MISSING')) {
      const foto = await rpc(ctx.env, 't2_foto_dalil_hujjat_ol_v1', { p_actor_id: actorId, p_document_id: id });
      if (foto.httpOk && foto.body && foto.body.ok === true) res = foto;
    }
    if (!res.httpOk || !res.body || res.body.ok !== true) {
      const code = (res.body && res.body.code) || 'DOCUMENT_FORBIDDEN';
      const status = code === 'DOCUMENT_NOT_FOUND' ? 404 : code === 'CANONICAL_BINARY_MISSING' ? 502 : 403;
      return Response.json({ ok: false, code, xato: (res.body && res.body.message) || res.raw?.slice(0, 200) }, { status });
    }

    const row = res.body;

    /* P0 (ekotizim): pullik arxiv hujjat (paket ZIP, F2/F3) P0 dan keyin saqlangan bo'lsa - to'langan token dalili shart
       (bir xil mazmun xeshi bir marta to'langan bo'lsa qayta yuklash bepul). P0 dan oldingi hujjatlar avvalgidek beriladi.
       Reyestr turini o'qib bo'lmasa - avvalgi xulq (faqat a'zolik tekshiruvi): bu yerda yangi to'siq qo'yilmaydi. */
    const reg = await hujjatTuri(ctx.env, id);
    const blobKey = row.blob_key || row.r2_key;
    let oldindanBuf: ArrayBuffer | null = null;
    if (reg && pullikTurmi(reg.document_type) && !legacyHujjatmi(ctx.env, reg.created_at)) {
      let holat = await tolovDalili(ctx.env, reg.kompaniya_id, { turi: reg.document_type as string, sha256: reg.sha256 || row.sha256 || '', obyektId: reg.obyekt_id });
      /* Reyestrdagi sha256 — xom bayt xeshi; mijoz/server tokenga esa MAZMUN xeshini (ichki fayllar, docProps'siz) yozadi.
         xlsx/zip uchun ular farq qiladi — xom xesh bilan dalil topilmay, to'langan hujjat ham 402 berardi. Shuning uchun
         xom xesh topmasa (F2 dan tashqari) baytlarning mazmun xeshi bilan qayta tekshiriladi (faqat inline chegaragacha). */
      if (holat === 'yoq' && reg.document_type !== 'f2_hujjat') {
        const o = await ctx.env.R2_CANONICAL.get(blobKey);
        if (o && o.size > 0 && o.size <= MAZMUN_CHEGARA) {
          oldindanBuf = await o.arrayBuffer();
          holat = await tolovDalili(ctx.env, reg.kompaniya_id, { turi: reg.document_type as string, sha256: await mazmunXeshi(new Uint8Array(oldindanBuf)), obyektId: reg.obyekt_id });
        }
      }
      const rad = tolovRad(holat);
      if (rad) return rad;
    }
    // blob_key — jismoniy obyekt (mazmun boshqa hujjat bilan baham ko'rilgan bo'lsa); aks holda r2_key ning o'zi.
    const obj = oldindanBuf ? { body: oldindanBuf } : await ctx.env.R2_CANONICAL.get(blobKey);
    if (!obj) {
      // Never fall back to Drive silently.
      return Response.json({ ok: false, code: 'CANONICAL_BINARY_MISSING', document_id: id, r2_key: row.r2_key }, { status: 502 });
    }

    const headers = new Headers();
    headers.set('Content-Type', row.mime_type || 'application/octet-stream');
    const inline = new URL(ctx.request.url).searchParams.get('korish') === '1' && KORISH_TURLARI.has(String(row.mime_type).toLowerCase());
    headers.set('X-Content-Type-Options', 'nosniff');
    headers.set('Content-Disposition', (inline ? 'inline' : 'attachment') + '; filename*=UTF-8\'\'' + encodeURIComponent(row.original_filename || ('document-' + id)));
    if (row.size_bytes) headers.set('Content-Length', String(row.size_bytes));
    if (row.sha256) headers.set('X-Canonical-Sha256', row.sha256);
    headers.set('X-Canonical-Source', 'r2');
    headers.set('Cache-Control', 'private, max-age=60');
    return new Response(obj.body, { headers });
  } catch (err: any) {
    return Response.json({ ok: false, code: 'DOWNLOAD_FAILED', xato: String(err?.message || err) }, { status: 500 });
  }
};
