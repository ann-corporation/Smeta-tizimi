/**
 * hujjat-nazorat.ts — SMETA/F2/NAKOPITELNIY document-control gateway.
 * session -> actor -> Supabase canonical RPCs. No Drive/Sheets/GAS.
 *
 *   GET  /api/hujjat-nazorat?amal=workbench&obyekt_id=<n>[&davr=YYYY-MM-01][&limit=<n>]
 *   GET  /api/hujjat-nazorat?amal=nakopitelniy&obyekt_id=<n>[&davr=][&limit=][&offset=][&faqat_faol=0|1]
 *        (t2_nakopitelniy_v2: sahifa ≤ 5000, javobda keyingi_offset — mijoz
 *         null bo'lguncha o'qiydi; egasi qarori Q4, 2026-09-25)
 *   GET  /api/hujjat-nazorat?amal=closeout&obyekt_id=<n>
 *   GET  /api/hujjat-nazorat?amal=pto-nazorat&kompaniya_id=<n>&obyekt_id=<n>[&limit=<1..200>]
 *        (t2_pto_nazorat_v1: FAQAT O'QISH hisobot — F-2≠reestr, F-2>fakt, yetim reestr, narxsiz, dublikat gumon; a'zolik bazada)
 *   GET  /api/hujjat-nazorat?amal=pto-qarz&kompaniya_id=<n>[&obyekt_id=<n>]  (t2_kesh_pto_qarz_v1) | amal=obyekt-sinonim&kompaniya_id=<n>
 *   POST /api/hujjat-nazorat   { amal: 'juft-belgi'|'obyekt-sinonim-yoz', ... }
 *   GET  /api/hujjat-nazorat?amal=pto-qarz&kompaniya_id=<n>[&obyekt_id=<n>]  (t2_kesh_pto_qarz_v1) | amal=obyekt-sinonim&kompaniya_id=<n>
 *   POST /api/hujjat-nazorat   { amal: 'juft-belgi'|'obyekt-sinonim-yoz', ... }
 *   GET  /api/hujjat-nazorat?amal=ozgarish-royxat&obyekt_id=<n>[&limit=<n>]
 *   GET  /api/hujjat-nazorat?amal=forma3-royxat&obyekt_id=<n>[&loyiha_id=<n>]
 *   GET  /api/hujjat-nazorat?amal=forma3-shartnoma-aktlar&shartnoma_id=<n>&davr_boshi=YYYY-MM-DD&davr_oxiri=YYYY-MM-DD
 *   POST /api/hujjat-nazorat   { amal: 'ozgarish-yarat'|'ozgarish-tasdiqlash'|'ozgarish-qaytar'
 *                                     |'forma3-yarat'|'forma3-qoida', ... }
 *
 * Every RPC is membership-checked server-side (t2_actor_kompaniya_azo_tekshir);
 * this gateway only resolves the actor from the session and forwards.
 */
import { cachedAuthority } from '../_shared/permission-policy';
import { tekshir } from '../_shared/auth';
import { supabaseBaseUrl } from '../_shared/supabase-url';
import { xavfsizUpstream, xavfsizXato } from '../_shared/xato';
import { forma3YaratTekshir } from '../_shared/forma3-skop';
import { HISOBLANMOQDA, keshNavbatga } from '../_shared/kesh-navbat';

type Env = { SUPABASE_URL: string; SUPABASE_KEY: string; SESSIYA_KALIT: string };

const num = (v: string | null) => (v == null || v === '' ? null : Number(v));

/**
 * RPC chaqiruvi — vaqt chegarasi bilan. Prod 2026-12-08: t2_nakopitelniy_v2 katta obyektda (26k qator) ~60 s (hatto limit=1),
 * PostgREST 30 s statement_timeout bilan uzadi, mijoz 2 marta qayta uringach javob 44-102 s dan keyin 502 bo'lib qaytdi.
 * Endi: Worker 25 s da kutishni to'xtatadi va ANIQ 504 (code TIMEOUT) qaytaradi; bir xil o'qish (GET) bir vaqtda BITTA RPC ga birlashadi
 * (bir xil obyekt uchun parallel nusxalar bazani yana ko'proq to'ydirmasin).
 */
export const RPC_CHEGARA_MS = 25_000;
const yoldaRpc = new Map<string, Promise<{ httpOk: boolean; status: number; j: any; text: string }>>();

async function rpcBir(env: Env, name: string, body: Record<string, unknown>) {
  let r: Response;
  try {
    r = await fetch(supabaseBaseUrl(env.SUPABASE_URL) + '/rest/v1/rpc/' + name, {
      method: 'POST',
      headers: { apikey: env.SUPABASE_KEY, Authorization: 'Bearer ' + env.SUPABASE_KEY, 'Content-Type': 'application/json' },
      body: JSON.stringify(body),
      signal: AbortSignal.timeout(RPC_CHEGARA_MS),
    });
  } catch (e: any) {
    if (e?.name === 'TimeoutError' || e?.name === 'AbortError') return { httpOk: false, status: 504, j: { ok: false, code: 'TIMEOUT' }, text: 'timeout' };
    throw e;
  }
  const text = await r.text();
  let j: any = null;
  try { j = JSON.parse(text); } catch { /* keep raw */ }
  return { httpOk: r.ok, status: r.status, j, text };
}

async function rpc(env: Env, name: string, body: Record<string, unknown>) {
  // Faqat o'qish: operation_id yo'q va yozmaydigan (p_yoz != true) so'rovlar birlashadi.
  const birlash = body.p_operation_id === undefined && body.p_yoz !== true && !/(_yarat|_tasdiqlash|_qaytar|_belgila|_holat|_id)_vd+$/.test(name) ;
  if (!birlash) return rpcBir(env, name, body);
  const kalit = name + ':' + JSON.stringify(body);
  const bor = yoldaRpc.get(kalit);
  if (bor) return bor;
  const p = rpcBir(env, name, body).finally(() => { yoldaRpc.delete(kalit); });
  yoldaRpc.set(kalit, p);
  return p;
}

function reply(_name: string, res: { httpOk: boolean; status: number; j: any; text: string }, failCode: string) {
  const { httpOk, status: upstreamStatus, j, text } = res;
  if (upstreamStatus === 504 && j?.code === 'TIMEOUT') {
    return Response.json({ ok: false, code: 'TIMEOUT', xato: 'Hisob juda uzoq davom etdi (25 soniyadan oshdi). Birozdan so‘ng qayta urinib ko‘ring.' }, { status: 504, headers: { 'Cache-Control': 'no-store' } });
  }
  if (!httpOk || !j || j.ok !== true) {
    const code = (j && j.code) || failCode;
    const status = /42501|a'zo|azo|membership|DENIED/i.test(code + text) ? 403
      : /does not exist|PGRST202|not applied/i.test(text) ? 501
      : httpOk && j?.ok === false && j.code ? 409 // server javob berdi, biznes qoidasi rad etdi: «yuklab bo'lmadi» (502) emas
      : 502;
    const safe = xavfsizUpstream(upstreamStatus, j || text, status);
    return safe;
  }
  return Response.json(j);
}

async function actorFrom(ctx: Parameters<PagesFunction<Env>>[0]) {
  if (!ctx.env.SUPABASE_URL || !ctx.env.SUPABASE_KEY || !ctx.env.SESSIYA_KALIT) {
    return { err: Response.json({ ok: false, code: 'CONFIG' }, { status: 500 }) };
  }
  const sess = cachedAuthority(ctx) ?? await tekshir(ctx.request.headers.get('Cookie'), ctx.env.SESSIYA_KALIT);
  const actorId = sess && (sess as any).foydalanuvchi_id;
  if (actorId == null) return { err: Response.json({ ok: false, code: 'AUTH_REQUIRED' }, { status: 401 }) };
  return { actorId: Number(actorId) };
}

export const onRequestGet: PagesFunction<Env> = async (ctx) => {
  try {
    const a = await actorFrom(ctx);
    if (a.err) return a.err;
    const actorId = a.actorId!;
    const u = new URL(ctx.request.url);
    const amal = u.searchParams.get('amal') || 'workbench';
    const obyektId = num(u.searchParams.get('obyekt_id'));
    const loyihaId = num(u.searchParams.get('loyiha_id'));
    const davr = u.searchParams.get('davr') || null;
    const limit = num(u.searchParams.get('limit'));

    if (amal === 'forma3-royxat') {
      if (obyektId == null && loyihaId == null) return Response.json({ ok: false, code: 'SCOPE_REQUIRED' }, { status: 400 });
      return reply('t2_forma3_royxat_v1', await rpc(ctx.env, 't2_forma3_royxat_v1',
        { p_loyiha_id: loyihaId, p_obyekt_id: obyektId, p_actor_id: actorId }), 'FORMA3_LIST_FAILED');
    }
    if (amal === 'forma3-shartnoma-aktlar') {
      // Shartnoma rejimi (20261211300000): shartnomaning barcha faol obyektlari tasdiqlangan F2 aktlari + band belgisi.
      const shartnomaId = num(u.searchParams.get('shartnoma_id'));
      const boshi = u.searchParams.get('davr_boshi') || '';
      const oxiri = u.searchParams.get('davr_oxiri') || '';
      if (shartnomaId == null || !Number.isInteger(shartnomaId) || shartnomaId <= 0 || !/^\d{4}-\d{2}-\d{2}$/.test(boshi) || !/^\d{4}-\d{2}-\d{2}$/.test(oxiri))
        return Response.json({ ok: false, code: 'PARAMS' }, { status: 400 });
      return reply('t2_forma3_shartnoma_aktlar_v1', await rpc(ctx.env, 't2_forma3_shartnoma_aktlar_v1',
        { p_shartnoma_id: shartnomaId, p_actor_id: actorId, p_davr_boshi: boshi, p_davr_oxiri: oxiri }), 'FORMA3_SHARTNOMA_AKTLAR_FAILED');
    }
    if (amal === 'forma3-shartnoma-royxat') {
      // P4 ESF: shartnomaning mavjud Forma 3 lari (ESF bo'limi har biri uchun ochiladi).
      const shartnomaId = num(u.searchParams.get('shartnoma_id'));
      if (shartnomaId == null || !Number.isInteger(shartnomaId) || shartnomaId <= 0) return Response.json({ ok: false, code: 'PARAMS' }, { status: 400 });
      return reply('t2_forma3_shartnoma_royxat_v2', await rpc(ctx.env, 't2_forma3_shartnoma_royxat_v2',
        { p_shartnoma_id: shartnomaId, p_actor_id: actorId }), 'FORMA3_SHARTNOMA_ROYXAT_FAILED');
    }
    if (amal === 'forma3-dastlabki') {
      // Faqat o'qish: rasmiy (tasdiqlangan F-2) va dastlabki (tasdiqlangan + qoralama F-2) jami ALOHIDA; dastlabki hech qachon saqlanmaydi.
      const forma3Id = num(u.searchParams.get('forma3_id'));
      if (forma3Id == null || !Number.isSafeInteger(forma3Id) || forma3Id <= 0) return Response.json({ ok: false, code: 'PARAMS' }, { status: 400 });
      const r = await rpc(ctx.env, 't2_forma3_dastlabki_v1', { p_forma3_id: forma3Id, p_actor_id: actorId });
      if (r.httpOk && r.j?.ok === false) return Response.json(r.j, { status: r.j.code === 'FORMA3_DENIED' ? 403 : r.j.code === 'FORMA3_TOPILMADI' ? 404 : 409 });
      return reply('t2_forma3_dastlabki_v1', r, 'FORMA3_DASTLABKI_FAILED');
    }
    if (amal === 'forma3-shartnoma-smeta') {
      const shartnomaId = num(u.searchParams.get('shartnoma_id'));
      if (shartnomaId == null || !Number.isSafeInteger(shartnomaId) || shartnomaId <= 0) return Response.json({ ok: false, code: 'PARAMS' }, { status: 400 });
      return reply('t2_forma3_shartnoma_smeta_ol_v1', await rpc(ctx.env, 't2_forma3_shartnoma_smeta_ol_v1',
        { p_shartnoma_id: shartnomaId, p_actor_id: actorId }), 'FORMA3_SMETA_FAILED');
    }
    if (amal === 'pto-qarz' || amal === 'obyekt-sinonim') {
      // PTO nazorati (hujjat qarzi, shubhali juft, akt<->fakt) va obyektning hujjatdagi boshqa nomlari; FAQAT O'QISH, a'zolik + smeta.read bazada.
      const kompaniyaId = num(u.searchParams.get('kompaniya_id'));
      const obyektQ = num(u.searchParams.get('obyekt_id'));
      if (kompaniyaId == null || !Number.isSafeInteger(kompaniyaId) || kompaniyaId <= 0 || (obyektQ != null && (!Number.isSafeInteger(obyektQ) || obyektQ <= 0)))
        return Response.json({ ok: false, code: 'PARAMS' }, { status: 400 });
      if (amal === 'obyekt-sinonim')
        return reply('t2_obyekt_sinonim_royxat_v1', await rpc(ctx.env, 't2_obyekt_sinonim_royxat_v1',
          { p_actor_id: actorId, p_kompaniya_id: kompaniyaId }), 'OBYEKT_SINONIM_FAILED');
      return reply('t2_kesh_pto_qarz_v1', await rpc(ctx.env, 't2_kesh_pto_qarz_v1',
        { p_kompaniya_id: kompaniyaId, p_actor_id: actorId, p_obyekt_id: obyektQ }), 'PTO_QARZ_FAILED');
    }
    if (amal === 'pto-qarz' || amal === 'obyekt-sinonim') {
      // PTO nazorati (hujjat qarzi, shubhali juft, akt<->fakt) va obyektning hujjatdagi boshqa nomlari; FAQAT O'QISH, a'zolik + smeta.read bazada.
      const kompaniyaId = num(u.searchParams.get('kompaniya_id'));
      const obyektQ = num(u.searchParams.get('obyekt_id'));
      if (kompaniyaId == null || !Number.isSafeInteger(kompaniyaId) || kompaniyaId <= 0 || (obyektQ != null && (!Number.isSafeInteger(obyektQ) || obyektQ <= 0)))
        return Response.json({ ok: false, code: 'PARAMS' }, { status: 400 });
      if (amal === 'obyekt-sinonim')
        return reply('t2_obyekt_sinonim_royxat_v1', await rpc(ctx.env, 't2_obyekt_sinonim_royxat_v1',
          { p_actor_id: actorId, p_kompaniya_id: kompaniyaId }), 'OBYEKT_SINONIM_FAILED');
      return reply('t2_kesh_pto_qarz_v1', await rpc(ctx.env, 't2_kesh_pto_qarz_v1',
        { p_kompaniya_id: kompaniyaId, p_actor_id: actorId, p_obyekt_id: obyektQ }), 'PTO_QARZ_FAILED');
    }

    if (amal === 'raqam-nazorat') {
      // Raqamlar nazorati (FAQAT O'QISH): kompaniya bo'yicha keshdan, obyekt berilsa — shu obyektning batafsil natijasi.
      const kompaniyaId = num(u.searchParams.get('kompaniya_id'));
      const obyektQ = num(u.searchParams.get('obyekt_id'));
      if (kompaniyaId == null || !Number.isSafeInteger(kompaniyaId) || kompaniyaId <= 0 || (obyektQ != null && (!Number.isSafeInteger(obyektQ) || obyektQ <= 0)))
        return Response.json({ ok: false, code: 'PARAMS' }, { status: 400 });
      return reply('t2_kesh_raqam_nazorat_v1', await rpc(ctx.env, 't2_kesh_raqam_nazorat_v1',
        { p_kompaniya_id: kompaniyaId, p_actor_id: actorId, p_obyekt_id: obyektQ }), 'RAQAM_NAZORAT_FAILED');
    }
    if (amal === 'raqam-hisob') {
      // Aktning hisob yo'li (qatorlar -> kategoriyalar -> ustama -> QQS); FAQAT O'QISH.
      const kompaniyaId = num(u.searchParams.get('kompaniya_id'));
      const aktQ = num(u.searchParams.get('akt_id'));
      if (kompaniyaId == null || !Number.isSafeInteger(kompaniyaId) || kompaniyaId <= 0 || aktQ == null || !Number.isSafeInteger(aktQ) || aktQ <= 0)
        return Response.json({ ok: false, code: 'PARAMS' }, { status: 400 });
      return reply('t2_raqam_hisob_izoh_v1', await rpc(ctx.env, 't2_raqam_hisob_izoh_v1',
        { p_kompaniya_id: kompaniyaId, p_actor_id: actorId, p_akt_id: aktQ }), 'RAQAM_HISOB_FAILED');
    }
    if (amal === 'akt-rekvizit') {
      // Akt rekvizitlari + manbalar + tizim jami bilan qog'oz jami farqi (FAQAT O'QISH; a'zolik + f2.read bazada). Funksiya yo'q bo'lsa — 501.
      const kompaniyaId = num(u.searchParams.get('kompaniya_id'));
      const aktQ = num(u.searchParams.get('akt_id'));
      if (kompaniyaId == null || !Number.isSafeInteger(kompaniyaId) || kompaniyaId <= 0 || aktQ == null || !Number.isSafeInteger(aktQ) || aktQ <= 0)
        return Response.json({ ok: false, code: 'PARAMS' }, { status: 400 });
      return reply('t2_akt_rekvizit_ol_v1', await rpc(ctx.env, 't2_akt_rekvizit_ol_v1',
        { p_kompaniya_id: kompaniyaId, p_actor_id: actorId, p_akt_id: aktQ }), 'AKT_REKVIZIT_FAILED');
    }
    if (amal === 'reestr-bekor-korish') {
      // Aktning faol reestr qatorlari + qo'lda yopish mumkinligi (FAQAT O'QISH; a'zolik + f2.read bazada). Funksiya yo'q bo'lsa — 501.
      const kompaniyaId = num(u.searchParams.get('kompaniya_id'));
      const aktQ = num(u.searchParams.get('akt_id'));
      if (kompaniyaId == null || !Number.isSafeInteger(kompaniyaId) || kompaniyaId <= 0 || aktQ == null || !Number.isSafeInteger(aktQ) || aktQ <= 0)
        return Response.json({ ok: false, code: 'PARAMS' }, { status: 400 });
      return reply('t2_f2_reestr_bekor_korish_v1', await rpc(ctx.env, 't2_f2_reestr_bekor_korish_v1',
        { p_kompaniya_id: kompaniyaId, p_actor_id: actorId, p_akt_id: aktQ }), 'REESTR_BEKOR_KORISH_FAILED');
    }
    if (obyektId == null) return Response.json({ ok: false, code: 'OBYEKT_REQUIRED' }, { status: 400 });

    switch (amal) {
      case 'workbench':
        // Exact F2 source amounts must survive the boundary. The additive
        // wrapper keeps old deployments readable while the new migration is
        // applied; it never derives certified_amount from quantity*price.
        return reply('t2_workbench_exact_v1', await rpc(ctx.env, 't2_workbench_exact_v1',
          { p_obyekt_id: obyektId, p_actor_id: actorId, p_davr: davr, p_limit: limit ?? 800 }), 'WORKBENCH_FAILED');
      case 'nakopitelniy':
        {
          const nakArgs = { p_obyekt_id: obyektId, p_actor_id: actorId, p_davr: davr, p_limit: limit ?? 500,
            p_faqat_faol: u.searchParams.get('faqat_faol') !== '0', p_offset: num(u.searchParams.get('offset')) ?? 0 };
          const nakRes = await rpc(ctx.env, 't2_kesh_nakopitelniy_v1', nakArgs);
          // Hisob uzildi (25 s TIMEOUT yoki 5xx): fon navbatiga yozamiz (alohida chaqiruv) va 502/504 o'rniga hisoblanmoqda qaytaramiz.
          if (nakRes.status === 504 || nakRes.status >= 500) {
            await keshNavbatga(ctx.env, { obyektId, actorId, davr: nakArgs.p_davr, limit: nakArgs.p_limit, faqatFaol: nakArgs.p_faqat_faol, offset: nakArgs.p_offset }, supabaseBaseUrl);
            // 25 s TIMEOUT (504) eski shartnoma bo'yicha aniq 504 bo'lib qoladi (yozuv navbatda: keyingi ochilish hisoblanmoqda/eskirgan beradi).
            if (nakRes.status !== 504) return Response.json(HISOBLANMOQDA, { headers: { 'Cache-Control': 'no-store' } });
          }
          return reply('t2_nakopitelniy_v2', nakRes, 'NAKOPITELNIY_FAILED');
        }
      case 'pto-nazorat': {
        const kompaniyaId = num(u.searchParams.get('kompaniya_id'));
        if (kompaniyaId == null || !Number.isSafeInteger(kompaniyaId) || kompaniyaId <= 0 || !Number.isSafeInteger(obyektId) || obyektId <= 0)
          return Response.json({ ok: false, code: 'PARAMS' }, { status: 400 });
        const lim = limit == null ? 50 : Math.min(Math.max(Math.trunc(limit) || 50, 1), 200);
        return reply('t2_pto_nazorat_v1', await rpc(ctx.env, 't2_pto_nazorat_v1',
          { p_kompaniya_id: kompaniyaId, p_actor_id: actorId, p_obyekt_id: obyektId, p_limit: lim }), 'PTO_NAZORAT_FAILED');
      }
      case 'closeout':
        return reply('t2_obyekt_yakunlash_v1', await rpc(ctx.env, 't2_obyekt_yakunlash_v1',
          { p_obyekt_id: obyektId, p_actor_id: actorId }), 'CLOSEOUT_FAILED');
      case 'ozgarish-royxat':
        return reply('t2_smeta_ozgarish_royxat_v1', await rpc(ctx.env, 't2_smeta_ozgarish_royxat_v1',
          { p_obyekt_id: obyektId, p_actor_id: actorId, p_limit: limit ?? 200 }), 'OZGARISH_LIST_FAILED');
      default:
        return Response.json({ ok: false, code: 'AMAL_INVALID', amal }, { status: 400 });
    }
  } catch (err: any) {
    return xavfsizXato('HUJJAT_NAZORAT_FAILED', 500, err?.message || String(err));
  }
};

export const onRequestPost: PagesFunction<Env> = async (ctx) => {
  try {
    const a = await actorFrom(ctx);
    if (a.err) return a.err;
    const actorId = a.actorId!;
    const b = (await ctx.request.json().catch(() => ({}))) as Record<string, any>;
    const amal = String(b.amal || '');
    const opId = b.operation_id || crypto.randomUUID();

    switch (amal) {
      case 'juft-belgi':
      case 'obyekt-sinonim-yoz': {
        // Yangi ma'lumot faqat belgi/sinonim jadvaliga; fakt va smeta o'zgarmaydi. Ruxsat (fakt.write / smeta.write) bazada ham tekshiriladi.
        const butun = (v: unknown) => (Number.isSafeInteger(Number(v)) && Number(v) > 0 ? Number(v) : null);
        const kompaniyaId = butun(b.kompaniya_id), obyektId = butun(b.obyekt_id);
        const juft = amal === 'juft-belgi';
        const qa = butun(b.qator_a), qb = butun(b.qator_b), ochirId = butun(b.ochir_id);
        const nom = typeof b.nom === 'string' ? b.nom.slice(0, 201) : null;
        if (kompaniyaId == null || obyektId == null || (juft ? qa == null || qb == null : ochirId == null && !nom?.trim()))
          return Response.json({ ok: false, code: 'PARAMS' }, { status: 400 });
        const fn = juft ? 't2_juft_fakt_belgi_v1' : 't2_obyekt_sinonim_yoz_v1';
        const r = await rpc(ctx.env, fn, juft
          ? { p_actor_id: actorId, p_kompaniya_id: kompaniyaId, p_obyekt_id: obyektId, p_qator_a: qa, p_qator_b: qb,
              p_izoh: b.izoh == null ? null : String(b.izoh).slice(0, 501), p_belgi: b.belgi !== false, p_operation_id: opId }
          : { p_actor_id: actorId, p_kompaniya_id: kompaniyaId, p_obyekt_id: obyektId, p_nom: nom, p_ochir_id: ochirId, p_operation_id: opId });
        if (r.httpOk && r.j?.ok === false) return Response.json(r.j, { status: 409 });
        return reply(fn, r, juft ? 'JUFT_BELGI_FAILED' : 'OBYEKT_SINONIM_FAILED');
      }
      case 'juft-belgi':
      case 'obyekt-sinonim-yoz': {
        // Yangi ma'lumot faqat belgi/sinonim jadvaliga; fakt va smeta o'zgarmaydi. Ruxsat (fakt.write / smeta.write) bazada ham tekshiriladi.
        const butun = (v: unknown) => (Number.isSafeInteger(Number(v)) && Number(v) > 0 ? Number(v) : null);
        const kompaniyaId = butun(b.kompaniya_id), obyektId = butun(b.obyekt_id);
        const juft = amal === 'juft-belgi';
        const qa = butun(b.qator_a), qb = butun(b.qator_b), ochirId = butun(b.ochir_id);
        const nom = typeof b.nom === 'string' ? b.nom.slice(0, 201) : null;
        if (kompaniyaId == null || obyektId == null || (juft ? qa == null || qb == null : ochirId == null && !nom?.trim()))
          return Response.json({ ok: false, code: 'PARAMS' }, { status: 400 });
        const fn = juft ? 't2_juft_fakt_belgi_v1' : 't2_obyekt_sinonim_yoz_v1';
        const r = await rpc(ctx.env, fn, juft
          ? { p_actor_id: actorId, p_kompaniya_id: kompaniyaId, p_obyekt_id: obyektId, p_qator_a: qa, p_qator_b: qb,
              p_izoh: b.izoh == null ? null : String(b.izoh).slice(0, 501), p_belgi: b.belgi !== false, p_operation_id: opId }
          : { p_actor_id: actorId, p_kompaniya_id: kompaniyaId, p_obyekt_id: obyektId, p_nom: nom, p_ochir_id: ochirId, p_operation_id: opId });
        if (r.httpOk && r.j?.ok === false) return Response.json(r.j, { status: 409 });
        return reply(fn, r, juft ? 'JUFT_BELGI_FAILED' : 'OBYEKT_SINONIM_FAILED');
      }
      case 'ozgarish-yarat':
        if (!b.obyekt_id || !b.tur || !Array.isArray(b.qatorlar)) return Response.json({ ok: false, code: 'PARAMS' }, { status: 400 });
        return reply('t2_smeta_ozgarish_yarat_v1', await rpc(ctx.env, 't2_smeta_ozgarish_yarat_v1', {
          p_obyekt_id: Number(b.obyekt_id), p_actor_id: actorId, p_tur: b.tur, p_sabab: b.sabab ?? null,
          p_qatorlar: b.qatorlar, p_raqam: b.raqam ?? null, p_operation_id: opId,
          p_effective_oy: b.effective_oy ?? null, p_kind: b.kind ?? null,
          p_evidence_hujjat_id: b.evidence_hujjat_id ?? null, p_evidence_izoh: b.evidence_izoh ?? null,
        }), 'OZGARISH_YARAT_FAILED');
      case 'ozgarish-tasdiqlash':
        if (!b.ozgarish_id) return Response.json({ ok: false, code: 'PARAMS' }, { status: 400 });
        // v2 = v1 + signal yangilash oxirida bir marta (30 s chegarasi; 20261101091000).
        return reply('t2_smeta_ozgarish_tasdiqlash_v2', await rpc(ctx.env, 't2_smeta_ozgarish_tasdiqlash_v2', {
          p_ozgarish_id: Number(b.ozgarish_id), p_actor_id: actorId,
          p_kutilgan_versiya: b.kutilgan_versiya ?? null, p_operation_id: opId,
        }), 'OZGARISH_TASDIQLASH_FAILED');
      case 'ozgarish-qaytar':
        if (!b.ozgarish_id) return Response.json({ ok: false, code: 'PARAMS' }, { status: 400 });
        return reply('t2_smeta_ozgarish_qaytar_v1', await rpc(ctx.env, 't2_smeta_ozgarish_qaytar_v1', {
          p_ozgarish_id: Number(b.ozgarish_id), p_actor_id: actorId, p_sabab: b.sabab ?? null, p_operation_id: opId,
        }), 'OZGARISH_QAYTAR_FAILED');
      case 'forma3-yarat': {
        // Obyekt rejimi (obyekt_id) YOKI shartnoma rejimi (obyekt_id yo'q + shartnoma_id): bitta F3, shartnomaning barcha obyektlari.
        const t = forma3YaratTekshir(b);
        if (!t.ok) return Response.json({ ok: false, code: t.code }, { status: 400 });
        const f3 = await rpc(ctx.env, 't2_forma3_yarat_v1', {
          p_actor_id: actorId, p_loyiha_id: t.p.loyihaId, p_obyekt_id: t.p.obyektId,
          p_shartnoma_id: t.p.shartnomaId, p_davr_boshi: t.p.davrBoshi, p_davr_oxiri: t.p.davrOxiri,
          p_akt_ids: t.p.aktIds, p_raqam: b.raqam ?? null, p_operation_id: opId,
        });
        /* 20270216100000: F-3 raqami shartnoma ichida takrorlanmaydi (trigger) — sababi ekranga aniq chiqadi. */
        if (!f3.httpOk && f3.text.includes('FORMA3_RAQAM_TAKROR')) return Response.json({ ok: false, code: 'FORMA3_RAQAM_TAKROR', xato: 'Shu shartnomada bunday raqamli F-3 bor. Boshqa raqam kiriting.' }, { status: 409 });
        return reply('t2_forma3_yarat_v1', f3, 'FORMA3_YARAT_FAILED');
      }
      case 'forma3-qoida':
        if (!b.forma3_id || !b.qoida_manba) return Response.json({ ok: false, code: 'PARAMS' }, { status: 400 });
        return reply('t2_forma3_qoida_belgila_v1', await rpc(ctx.env, 't2_forma3_qoida_belgila_v1', {
          p_forma3_id: Number(b.forma3_id), p_actor_id: actorId, p_qoida_manba: String(b.qoida_manba), p_operation_id: opId,
        }), 'FORMA3_QOIDA_FAILED');
      case 'forma3-qayta-hisobla': {
        const forma3Id = Number(b.forma3_id), kompaniyaId = Number(b.kompaniya_id), versiya = Number(b.kutilgan_versiya);
        const yoz = b.dry_run === false;
        if (![forma3Id, kompaniyaId].every((n) => Number.isSafeInteger(n) && n > 0)
          || (yoz && (b.tasdiq !== true || !Number.isSafeInteger(versiya) || versiya <= 0 || !/^[a-f0-9]{32}$/.test(b.manba_xesh ?? '')))) {
          return Response.json({ ok: false, code: 'PARAMS' }, { status: 400 });
        }
        const r = await rpc(ctx.env, 't2_forma3_qayta_hisobla_v1', { p_forma3_id: forma3Id, p_kompaniya_id: kompaniyaId, p_actor_id: actorId,
          p_kutilgan_versiya: yoz ? versiya : null, p_manba_xesh: yoz ? b.manba_xesh : null, p_yoz: yoz });
        if (r.httpOk && r.j?.ok === false) {
          const status = r.j.code === 'FORMA3_DENIED' ? 403 : r.j.code === 'FORMA3_TOPILMADI' ? 404 : 409;
          return Response.json(r.j, { status });
        }
        return reply('t2_forma3_qayta_hisobla_v1', r, 'FORMA3_HISOB_FAILED');
      }
      case 'shartnoma-esf-id': {
        // P4 ESF tayyorlash: shartnomaning my3 / kapital.imv / kadastr ID maydonlari (20261215300000).
        const turi = b.id_turi == null || b.id_turi === '' ? null : String(b.id_turi);
        if (!Number.isInteger(Number(b.shartnoma_id)) || Number(b.shartnoma_id) <= 0 || (turi != null && !['my3', 'kapital', 'kadastr'].includes(turi)))
          return Response.json({ ok: false, code: 'PARAMS' }, { status: 400 });
        const s = (v: unknown) => (v == null ? null : String(v).slice(0, 64));
        return reply('t2_shartnoma_esf_id_v1', await rpc(ctx.env, 't2_shartnoma_esf_id_v1', {
          p_actor_id: actorId, p_shartnoma_id: Number(b.shartnoma_id), p_id_turi: turi,
          p_my3: s(b.my3), p_kapital: s(b.kapital), p_kadastr: s(b.kadastr),
        }), 'SHARTNOMA_ESF_ID_FAILED');
      }
      case 'esf-kod-ol': {
        // ESF IKPU/birlik kodi xotirasi (20270212010000): kompaniya + nom bo'yicha saqlangan kodlar (taklif; hech qachon taxmin emas).
        const nomlar = Array.isArray(b.nomlar) ? b.nomlar.map((x: unknown) => String(x ?? '').slice(0, 300)).slice(0, 500) : null;
        if (!Number.isInteger(Number(b.kompaniya_id)) || Number(b.kompaniya_id) <= 0 || !nomlar)
          return Response.json({ ok: false, code: 'PARAMS' }, { status: 400 });
        return reply('t2_esf_kod_ol_v1', await rpc(ctx.env, 't2_esf_kod_ol_v1', {
          p_actor_id: actorId, p_kompaniya_id: Number(b.kompaniya_id), p_nomlar: nomlar,
        }), 'ESF_KOD_OL_FAILED');
      }
      case 'esf-kod-saqla': {
        const qatorlar = Array.isArray(b.qatorlar) ? b.qatorlar.slice(0, 500).map((q: Record<string, unknown>) => ({
          nom: String(q?.nom ?? '').slice(0, 300), ikpu: q?.ikpu == null ? null : String(q.ikpu).slice(0, 32),
          birlik_kodi: q?.birlik_kodi == null ? null : String(q.birlik_kodi).slice(0, 16),
        })) : null;
        if (!Number.isInteger(Number(b.kompaniya_id)) || Number(b.kompaniya_id) <= 0 || !qatorlar)
          return Response.json({ ok: false, code: 'PARAMS' }, { status: 400 });
        return reply('t2_esf_kod_saqla_v1', await rpc(ctx.env, 't2_esf_kod_saqla_v1', {
          p_actor_id: actorId, p_kompaniya_id: Number(b.kompaniya_id), p_qatorlar: qatorlar, p_operation_id: String(opId).slice(0, 64),
        }), 'ESF_KOD_SAQLA_FAILED');
      }
      case 'forma3-esf-holat': {
        const holat = b.holat == null || b.holat === '' ? null : String(b.holat);
        if (!Number.isInteger(Number(b.forma3_id)) || Number(b.forma3_id) <= 0 || (holat != null && !['tayyor', 'yuborildi', 'qabul', 'rad'].includes(holat)))
          return Response.json({ ok: false, code: 'PARAMS' }, { status: 400 });
        return reply('t2_forma3_esf_holat_v1', await rpc(ctx.env, 't2_forma3_esf_holat_v1', {
          p_actor_id: actorId, p_forma3_id: Number(b.forma3_id), p_holat: holat,
          p_tashqi_id: b.tashqi_id == null ? null : String(b.tashqi_id).slice(0, 128),
        }), 'FORMA3_ESF_HOLAT_FAILED');
      }
      default:
        return Response.json({ ok: false, code: 'AMAL_INVALID', amal }, { status: 400 });
    }
  } catch (err: any) {
    return xavfsizXato('HUJJAT_NAZORAT_FAILED', 500, err?.message || String(err));
  }
};
