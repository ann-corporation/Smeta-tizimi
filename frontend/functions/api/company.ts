/**
 * company.ts — COMPANY / AUTH / DIRECTOR canonical transport.
 * session -> actor -> Supabase RPC. Actor id ALWAYS from the verified session.
 *
 *   GET  /api/company?me=1                      -> t2_men_v1 (identity + memberships)
 *   GET  /api/company?profile=<kompaniya_id>     -> t2_kompaniya profile row (membership-checked)
 *   GET  /api/company?authorize=1&permission=P
 *        [&kompaniya_id=&loyiha_id=&obyekt_id=]  -> t2_effective_authorization_v1 passthrough
 *        (T2-COMPANY-CONTROL-CLOSEOUT: Direct URL guard — the frontend calls
 *        this before rendering a protected route, so a forged/stale company
 *        context or a revoked membership is rejected server-side, not just
 *        hidden from the menu.)
 *   POST /api/company { action, ... }           -> audited onboarding command
 *        action: create | member_add | member_role | member_remove |
 *                member_password_set | profile_update | bolim_yarat | bolim_nom | bolim_ochir | bolim_azo | bolim_shablon
 *   GET  /api/company?bolimlar=<kompaniya_id> -> t2_kompaniya_bolim_royxat_v1
 *   GET  /api/company?audit=<kompaniya_id>[&limit=&offset=&modul=] -> t2_kompaniya_audit_v1
 *   GET  /api/company?audit_jurnal=<kompaniya_id>[&obyekt=&modul=&kim=&hujjat=&dan=&gacha=&limit=&oldin_vaqt=&oldin_id=] -> t2_audit_jurnal_v1
 *   (eski ro'yxat:) member_password_set | profile_update
 *
 * No Drive/Sheets/GAS. No fake subscription/payment.
 */
import { cachedAuthority } from '../_shared/permission-policy';
import { tekshir } from '../_shared/auth';
import { vakolatKeshTozala } from '../_shared/role-authority';
import { supabaseBaseUrl } from '../_shared/supabase-url';
import { xavfsizXato } from '../_shared/xato';
import { meBirUchish, stirBelgilari } from '../_shared/men-oqish';
import { menToraytir } from '../_shared/azolik-doira';

type Env = { SUPABASE_URL: string; SUPABASE_KEY: string; SESSIYA_KALIT: string };

const RPC = {
  me: 't2_men_v1',
  azolik_ruxsat_set:'t2_azolik_ruxsat_set_v2',
  /* T2-COMPANY-CREATE-GATE-001: to'g'ridan-to'g'ri yaratish endi FAQAT
     platforma superadmini uchun (RPC o'zi tekshiradi). Oddiy foydalanuvchi
     `royxat_soraw` orqali so'rov yuboradi -- kompaniya/a'zolik superadmin
     tasdiqlagandan keyingina paydo bo'ladi. */
  create: 't2_kompaniya_yarat_v1',
  /* 2026-11-13 (L0): oddiy foydalanuvchi o'z (birinchi) kompaniyasini DARHOL ochadi va unda boss bo'ladi (tasdiqsiz, 1 ta; STIR ixtiyoriy,
     band STIR rad). Qo'shimcha kompaniyalar — eski royxat_soraw oqimi (superadmin tasdig'i). Cheklovlar RPC ichida (20261217210000). */
  ozi_och: 't2_kompaniya_ozi_och_v1',
  /* 2026-11-17 (egasi): yangi foydalanuvchi 1000 token bilan sinov ish joyini bir tugmada boshlaydi (20270102000000); demo namuna - faqat so'ralganda. */
  sinov_boshlash: 't2_sinov_boshlash_v1',
  sinov_demo: 't2_sinov_demo_v1',
  royxat_soraw: 't2_kompaniya_royxat_soraw_v1',
  /* 2026-12-08 (egasi): STIR ni kiritish/qayta tekshiruvga yuborish; tasdiqni faqat superadmin beradi (/api/boshqaruv stir_qaror). */
  stir_yubor: 't2_kompaniya_stir_yubor_v1',
  royxat_royxat: 't2_kompaniya_royxat_royxat_v1',
  royxat_tasdiqla: 't2_kompaniya_royxat_tasdiqla_v1',
  royxat_rad_et: 't2_kompaniya_royxat_rad_et_v1',
  member_add: 't2_azolik_qosh_v1',
  /* USERNAME-V1: @username / telefon / email (aniq) bo'yicha KUTILADIGAN taklif — maqsad foydalanuvchi qabul qilmaguncha a'zo emas
     (qabul: /api/profil taklif_javob). `member_` prefiksi -> company.member.manage; direktor tekshiruvi RPC ichida. */
  member_invite: 't2_kompaniya_taklif_yubor_v1',
  member_role: 't2_azolik_rol_ozgartir_v1',
  member_remove: 't2_azolik_ochir_v1',
  /* T2-AUTH-PASSWORD-MIGRATION-001: director issues/resets a bcrypt password
     for a member of their own company. Dual-check with the legacy GAS
     _XODIMLAR sheet -- see frontend/functions/api/kirish.ts. */
  member_password_set: 't2_parol_belgila_v1',
  profile_update: 't2_kompaniya_yangila_v1',
  /* T2-RUXSAT-QOSHIMCHA-001: a'zoning rolini o'zgartirmasdan, unga
     qo'shimcha (rolining qattiq to'plamidan tashqari) ruxsat berish/
     olib tashlash. Faqat t2_effective_authorization_v1 orqali o'tadigan
     tekshiruvlarga ta'sir qiladi -- boshqa yozish RPC'lariga emas. */
  azolik_ruxsat_royxat: 't2_azolik_ruxsat_qoshimcha_royxat_v1',
  azolik_ruxsat_ber: 't2_azolik_ruxsat_qoshimcha_ber_v1',
  azolik_ruxsat_olib_tashla: 't2_azolik_ruxsat_qoshimcha_olib_tashla_v1',
  /* 2026-12-08 (egasi): haqiqiy bo'limlar (PTO, ombor, moliya...). O'qish — har bir faol a'zo (GET ?bolimlar=); yozish — boss/admin (RPC ichida + `bolim_` -> company.member.manage). */
  bolim_royxat: 't2_kompaniya_bolim_royxat_v1',
  /* 2026-12-08 (TOZALASH): kompaniya audit jurnali (t2_audit_log, kompaniya_id bo'yicha, sahifalab) — GET ?audit=<kompaniya_id>; boss/admin RPC ichida. */
  audit_royxat: 't2_kompaniya_audit_v1',
  /* 2026-12-17 (egasi: «kim, nima, qachon, nima uchun»): birlashgan Audit jurnali — GET ?audit_jurnal=<kompaniya_id>; faqat o'qish, boss/admin RPC ichida. */
  audit_jurnal: 't2_audit_jurnal_v1',
  bolim_yarat: 't2_kompaniya_bolim_yarat_v1',
  bolim_nom: 't2_kompaniya_bolim_yangila_v1',
  bolim_ochir: 't2_kompaniya_bolim_ochir_v1',
  bolim_azo: 't2_kompaniya_bolim_azo_v1',
  bolim_shablon: 't2_kompaniya_bolim_shablon_v1',
} as const;

const AUTHZ_PERMISSIONS = new Set([
  'f2.read','f2.import','f2.prepare','f2.approve','f2.cancel','f2.correct','smeta.read','smeta.write','fakt.read','fakt.write','narx.read','narx.write',
  'company.read', 'company.profile.update', 'company.member.manage',
  'control.company.read', 'control.company.write', 'control.global.read', 'control.global.write',
  'project.read', 'project.write', 'object.read', 'object.write',
  'document.read', 'document.write', 'financial.read', 'financial.write',
]);

async function callRpc(env: Env, name: string, body: unknown) {
  const r = await fetch(supabaseBaseUrl(env.SUPABASE_URL) + '/rest/v1/rpc/' + name, {
    method: 'POST',
    headers: { apikey: env.SUPABASE_KEY, Authorization: 'Bearer ' + env.SUPABASE_KEY, 'Content-Type': 'application/json' },
    body: JSON.stringify(body),
  });
  const text = await r.text();
  let j: any = null;
  try { j = JSON.parse(text); } catch { /* keep raw */ }
  return { r, j, text };
}

function statusFor(code: string, raw: string): number {
  if (code === 'ACTOR_NOT_FOUND' || code === 'COMPANY_NOT_FOUND' || code === 'MEMBERSHIP_NOT_FOUND' || code === 'REQUEST_NOT_FOUND' || code === 'AZOLIK_TOPILMADI') return 404;
  if (code === 'AUTHORIZATION_DENIED' || code === 'SUPERADMIN_REQUIRED' || code === 'MANAGE_ROLE_REQUIRED' || /42501|direktor|a'zo|azo|membership|PERMISSION/i.test(code + raw)) return 403;
  if (['PROTECTED_AUTHORITY','ROLE_RANK_LIMIT','MANAGEMENT_ROLE_REQUIRED','ACCOUNT_OWNER_REQUIRED'].includes(code)) return 403;
  if (code === 'OPERATION_ID_REQUIRED' || code === 'PAROL_QISQA' || code === 'RUXSAT_NOTOGRI' || /INVALID|REQUIRED/.test(code)) return 400;
  if (code === 'OZI_OCHILGAN' || code === 'INN_BAND' || code === 'SINOV_KERAKMAS') return 409;
  if (code === 'SINOV_YOQ' || code === 'DEMO_YOQ') return 404;
  if (code === 'ALREADY_MEMBER' || code === 'LAST_DIRECTOR' || code === 'STALE_VERSION') return 409;
  if (code === 'TOPILMADI') return 404;
  if (code === 'MANAGEMENT_ROLE_REQUIRED' || code === 'SHAXSIY_BOLIMSIZ') return 403;
  if (code === 'NOM_BAND' || code === 'BOLIM_TOPSHIRIQ_BOR') return 409;
  if (code === 'LIMIT' || code === 'KOMPANIYA_LIMIT') return 429;
  if (code === 'RUXSAT_YOQ') return 403;
  if(code==='OPERATION_CONFLICT') return 409;
  if(code==='LAST_SUPERADMIN') return 409;
  // T2-COMPANY-CREATE-GATE-001: so'rov allaqachon ko'rib chiqilgan (qayta tasdiqlash/rad etish).
  if (code === 'REQUEST_NOT_PENDING') return 409;
  return 502;
}

async function actor(ctx: any): Promise<{ id: number; doira?: 'azolik' } | Response> {
  const sess = cachedAuthority(ctx) ?? await tekshir(ctx.request.headers.get('Cookie'), ctx.env.SESSIYA_KALIT);
  if (!sess) return Response.json({ ok: false, code: 'AUTH_REQUIRED' }, { status: 401 });
  const id = (sess as any).foydalanuvchi_id;
  if (id == null) return Response.json({ ok: false, code: 'AUTH_REQUIRED', xato: 'Sessiyada foydalanuvchi yo‘q — qayta kiring' }, { status: 401 });
  if (!ctx.env.SUPABASE_URL || !ctx.env.SUPABASE_KEY) return Response.json({ ok: false, code: 'CONFIG' }, { status: 500 });
  return { id, doira: sess.doira };
}

export const onRequestGet: PagesFunction<Env> = async (ctx) => {
  try {
    const a = await actor(ctx);
    if (a instanceof Response) return a;
    const url = new URL(ctx.request.url);

    // ── Direct URL guard: server-verified effective authorization ──
    if (url.searchParams.get('authorize') === '1') {
      const permission = url.searchParams.get('permission') || '';
      if (!AUTHZ_PERMISSIONS.has(permission)) {
        return Response.json({ ok: false, code: 'PERMISSION_UNKNOWN' }, { status: 400 });
      }
      const kompaniyaId = url.searchParams.get('kompaniya_id');
      const loyihaId = url.searchParams.get('loyiha_id');
      const obyektId = url.searchParams.get('obyekt_id');
      const { r, j, text } = await callRpc(ctx.env, 't2_effective_authorization_v1', {
        p_actor_id: a.id,
        p_kompaniya_id: kompaniyaId ? Number(kompaniyaId) : null,
        p_loyiha_id: loyihaId ? Number(loyihaId) : null,
        p_obyekt_id: obyektId ? Number(obyektId) : null,
        p_permission: permission,
        p_capability_kod: null,
      });
      if (!r.ok || !j) {
        console.error('[company authorize] t2_effective_authorization_v1', r.status, text.slice(0, 300));
        return Response.json({ ok: false, code: 'CONFIG' }, { status: 502 });
      }
      return Response.json(j);
    }

    // ── Sinov holati (balans, demo, boshlash mumkinmi) — faqat o'qish, actor sessiyadan ──
    if (url.searchParams.get('sinov') === '1') {
      const { r, j, text } = await callRpc(ctx.env, 't2_sinov_holat_v1', { p_actor_id: a.id });
      if (!r.ok || !j || j.ok !== true) {
        console.error('[company sinov] t2_sinov_holat_v1', r.status, text.slice(0, 300));
        return Response.json({ ok: false, code: 'CONFIG' }, { status: 502 });
      }
      return Response.json(j);
    }

    // ── Kompaniya so'rovlari (T2-COMPANY-CREATE-GATE-001): superadmin —
    // hammasi; oddiy foydalanuvchi — faqat o'zinikilar (RPC ichida ajratiladi). ──
    if (url.searchParams.get('royxatlar') === '1') {
      const { r, j, text } = await callRpc(ctx.env, RPC.royxat_royxat, { p_actor_id: a.id });
      if (!r.ok || !j || j.ok !== true) {
        console.error('[company royxatlar] t2_kompaniya_royxat_royxat_v1', r.status, text.slice(0, 300));
        return Response.json({ ok: false, code: 'CONFIG' }, { status: 502 });
      }
      return Response.json(j);
    }

    // ── T2-RUXSAT-QOSHIMCHA-001: kompaniya a'zolari + ularning qo'shimcha
    // ruxsatlari ro'yxati ("Rollar va Ruxsatlar" tabining boshqaruvchi qismi). ──
    const ruxsatKompId = url.searchParams.get('azolik_ruxsatlari');
    if (ruxsatKompId) {
      const kompaniyaId = Number(ruxsatKompId);
      if (!Number.isFinite(kompaniyaId) || kompaniyaId <= 0) {
        return Response.json({ ok: false, code: 'REQUEST_INVALID' }, { status: 400 });
      }
      const { r, j, text } = await callRpc(ctx.env, RPC.azolik_ruxsat_royxat, { p_actor_id: a.id, p_kompaniya_id: kompaniyaId });
      if (!r.ok || !j) {
        console.error('[company azolik_ruxsatlari]', r.status, text.slice(0, 300));
        return Response.json({ ok: false, code: 'CONFIG' }, { status: 502 });
      }
      if (j.ok !== true) return Response.json(j, { status: statusFor(j.code || '', text) });
      return Response.json(j);
    }

    // ── Bo'limlar: ro'yxat + a'zolari (har bir faol a'zo; a'zolik RPC ichida) ──
    const bolimKompId = url.searchParams.get('bolimlar');
    if (bolimKompId) {
      const kompaniyaId = Number(bolimKompId);
      if (!Number.isSafeInteger(kompaniyaId) || kompaniyaId <= 0) return Response.json({ ok: false, code: 'REQUEST_INVALID' }, { status: 400 });
      const { r, j, text } = await callRpc(ctx.env, RPC.bolim_royxat, { p_actor_id: a.id, p_kompaniya_id: kompaniyaId });
      if (!r.ok || !j) {
        const yoq = /42501/.test(text.slice(0, 300));
        return Response.json({ ok: false, code: yoq ? 'AUTHORIZATION_DENIED' : 'CONFIG' }, { status: yoq ? 403 : 502 });
      }
      return Response.json(j, { headers: { 'Cache-Control': 'no-store' } });
    }

    // ── Kompaniya audit jurnali (kompaniya_id bo'yicha, eng yangisi birinchi, sahifalab) ──
    const auditKompId = url.searchParams.get('audit');
    if (auditKompId) {
      const kompaniyaId = Number(auditKompId);
      if (!Number.isSafeInteger(kompaniyaId) || kompaniyaId <= 0) return Response.json({ ok: false, code: 'REQUEST_INVALID' }, { status: 400 });
      const limit = Math.min(Math.max(Math.trunc(Number(url.searchParams.get('limit') ?? 50)) || 50, 1), 200);
      const offset = Math.max(Math.trunc(Number(url.searchParams.get('offset') ?? 0)) || 0, 0);
      const modulQ = (url.searchParams.get('modul') || '').slice(0, 40);
      const { r, j, text } = await callRpc(ctx.env, RPC.audit_royxat, { p_actor_id: a.id, p_kompaniya_id: kompaniyaId, p_limit: limit, p_offset: offset, p_modul: modulQ || null });
      if (!r.ok || !j) {
        const yoq = /42501/.test(text.slice(0, 300));
        return Response.json({ ok: false, code: yoq ? 'AUTHORIZATION_DENIED' : 'CONFIG' }, { status: yoq ? 403 : 502 });
      }
      if (j.ok !== true) return Response.json(j, { status: statusFor(j.code || '', text) });
      return Response.json(j, { headers: { 'Cache-Control': 'no-store' } });
    }

    // ── Audit jurnali: kim / nima / qachon / nima uchun (keyset-sahifalash; boss/admin RPC ichida) ──
    const jurnalKompId = url.searchParams.get('audit_jurnal');
    if (jurnalKompId) {
      const kompaniyaId = Number(jurnalKompId);
      if (!Number.isSafeInteger(kompaniyaId) || kompaniyaId <= 0) return Response.json({ ok: false, code: 'REQUEST_INVALID' }, { status: 400 });
      const intQ = (k: string) => { const v = Number(url.searchParams.get(k)); return Number.isSafeInteger(v) && v > 0 ? v : null; };
      const vaqtQ = (k: string) => { const s = url.searchParams.get(k); if (!s) return null; const d = new Date(s); return Number.isNaN(d.getTime()) ? null : d.toISOString(); };
      const matnQ = (k: string, n: number) => (url.searchParams.get(k) || '').trim().slice(0, n) || null;
      const limit = Math.min(Math.max(Math.trunc(Number(url.searchParams.get('limit') ?? 50)) || 50, 1), 100);
      const { r, j, text } = await callRpc(ctx.env, RPC.audit_jurnal, {
        p_actor_id: a.id, p_kompaniya_id: kompaniyaId, p_obyekt_id: intQ('obyekt'), p_modul: matnQ('modul', 40), p_kim: matnQ('kim', 80), p_hujjat: matnQ('hujjat', 80),
        p_dan: vaqtQ('dan'), p_gacha: vaqtQ('gacha'), p_limit: limit, p_oldin_vaqt: vaqtQ('oldin_vaqt'), p_oldin_id: intQ('oldin_id'),
      });
      if (!r.ok || !j) {
        const yoq = /42501/.test(text.slice(0, 300));
        return Response.json({ ok: false, code: yoq ? 'AUTHORIZATION_DENIED' : 'CONFIG' }, { status: yoq ? 403 : 502 });
      }
      if (j.ok !== true) return Response.json(j, { status: statusFor(j.code || '', text) });
      return Response.json(j, { headers: { 'Cache-Control': 'no-store' } });
    }

    // ── Company profile (Control Center "Profil" tab) — membership-checked read ──
    const profileId = url.searchParams.get('profile');
    if (profileId) {
      const kompaniyaId = Number(profileId);
      if (!Number.isFinite(kompaniyaId) || kompaniyaId <= 0) {
        return Response.json({ ok: false, code: 'REQUEST_INVALID' }, { status: 400 });
      }
      const authRes = await callRpc(ctx.env, 't2_effective_authorization_v1', {
        p_actor_id: a.id, p_kompaniya_id: kompaniyaId, p_loyiha_id: null, p_obyekt_id: null,
        p_permission: 'company.read', p_capability_kod: null,
      });
      if (!authRes.r.ok || !authRes.j || authRes.j.allowed !== true) {
        return Response.json({ ok: false, code: 'AUTHORIZATION_DENIED', reason: authRes.j?.reason },
          { status: 403 });
      }
      /* Ustun to'plamlari yangidan eskisiga: yangi ustunlar (rahbar_lavozimi, bosh_hisobchi — 20270212009900) yoki STIR ustunlari
         hali yo'q bo'lsa (migratsiya qo'llanmagan) — avvalgi tarkib bilan ishlaymiz, profil sahifasi buzilmaydi. */
      const ASOS = 'id,nom,kod,toliq_nom,inn,manzil,rahbar,telefon,bank,hisob_raqam,mfo,mavqe,versiya';
      const TO_PLAMLAR = [ASOS + ',oked,rahbar_lavozimi,bosh_hisobchi,stir_holat,stir_vaqt,stir_sabab', ASOS + ',stir_holat,stir_vaqt,stir_sabab', ASOS];
      let rows: unknown = [];
      for (const sel of TO_PLAMLAR) {
        const rr = await fetch(supabaseBaseUrl(ctx.env.SUPABASE_URL) + '/rest/v1/t2_kompaniya?id=eq.' + kompaniyaId + '&select=' + sel + '&limit=1',
          { headers: { apikey: ctx.env.SUPABASE_KEY, Authorization: 'Bearer ' + ctx.env.SUPABASE_KEY } });
        if (rr.ok) { rows = await rr.json().catch(() => []); break; }
      }
      const row = Array.isArray(rows) ? rows[0] : null;
      if (!row) return Response.json({ ok: false, code: 'COMPANY_NOT_FOUND' }, { status: 404 });
      return Response.json({ ok: true, profil: row });
    }

    /* KAM-SOROV: bir foydalanuvchining parallel `me=1` so'rovlari shu isolate'da bitta t2_men_v1 chaqiruviga birlashadi (natija keshlanmaydi). */
    const { r, j, text } = await meBirUchish(ctx.env, a.id);
    if (!r.ok || !j || j.ok !== true) {
      const domCode = j && typeof j === 'object' && 'code' in j ? String((j as any).code) : '';
      // Domen javobi (ACTOR_NOT_FOUND / AUTH_REQUIRED) — xavfsiz, frontendga o'tkazamiz.
      if (domCode === 'ACTOR_NOT_FOUND' || domCode === 'AUTH_REQUIRED') {
        return Response.json({ ok: false, code: domCode }, { status: statusFor(domCode, text) });
      }
      // HTTP / PGRST xatosi (kalit roli, funksiya ruxsati, URL) — SERVER CONFIG.
      console.error('[company me] t2_men_v1', r.status, text.slice(0, 300));
      return Response.json({ ok: false, code: 'CONFIG',
        xato: 'Kompaniya ma’lumoti serveri sozlamasida nosozlik. Administrator bilan bog‘laning.' },
        { status: 502 });
    }
    return Response.json(await stirBelgilari(ctx.env, menToraytir(j, a)));
  } catch (err: any) {
    return xavfsizXato('UPSTREAM', 500, err?.message || String(err));
  }
};

export const onRequestPost: PagesFunction<Env> = async (ctx) => {
  try {
    const a = await actor(ctx);
    if (a instanceof Response) return a;
    const b: any = await ctx.request.json().catch(() => ({}));
    const action: string = b?.action;
    if (!action || !(action in RPC) || action === 'me' || action === 'royxat_royxat' || action === 'azolik_ruxsat_royxat' || action === 'bolim_royxat' || action === 'audit_royxat' || action === 'audit_jurnal') {
      return Response.json({ ok: false, code: 'COMPANY_ACTION_INVALID' }, { status: 400 });
    }
    const opId: string = typeof b.operation_id === 'string' && b.operation_id ? b.operation_id : crypto.randomUUID();

    let body: Record<string, unknown>;
    if(action==='azolik_ruxsat_set') {
      if (!Number.isSafeInteger(b.expected_version) || b.expected_version<0 || !b.permissions || typeof b.permissions!=='object' || Array.isArray(b.permissions)) return Response.json({ok:false,code:'REQUEST_INVALID'},{status:400});
      body={p_actor_id:a.id,p_kompaniya_id:Number(b.kompaniya_id),p_azolik_id:Number(b.azolik_id),p_permissions:b.permissions,p_expected_version:b.expected_version,p_operation_id:opId};
    } else if (action === 'create' || action === 'royxat_soraw' || action === 'ozi_och') {
      body = { p_actor_id: a.id, p_nom: String(b.nom ?? ''), p_inn: b.inn == null ? null : String(b.inn), p_telefon: b.telefon == null ? null : String(b.telefon), p_operation_id: opId };
    } else if (action === 'stir_yubor') {
      body = { p_actor_id: a.id, p_kompaniya_id: Number(b.kompaniya_id), p_inn: String(b.inn ?? ''), p_operation_id: opId };
    } else if (action === 'sinov_boshlash' || action === 'sinov_demo') {
      body = { p_actor_id: a.id, p_operation_id: opId };
    } else if (action === 'royxat_tasdiqla') {
      body = { p_actor_id: a.id, p_royxat_id: Number(b.royxat_id), p_operation_id: opId };
    } else if (action === 'royxat_rad_et') {
      body = { p_actor_id: a.id, p_royxat_id: Number(b.royxat_id), p_sabab: b.sabab == null ? null : String(b.sabab), p_operation_id: opId };
    } else if (action === 'member_add') {
      body = { p_actor_id: a.id, p_kompaniya_id: Number(b.kompaniya_id), p_login: String(b.login ?? ''), p_rol: String(b.rol ?? ''), p_email: b.email == null ? null : String(b.email), p_ism: b.ism == null ? null : String(b.ism), p_operation_id: opId };
    } else if (action === 'member_invite') {
      body = { p_actor_id: a.id, p_kompaniya_id: Number(b.kompaniya_id), p_qiymat: String(b.qiymat ?? '').slice(0, 254), p_rol: String(b.rol ?? ''), p_operation_id: opId };
    } else if (action === 'member_role') {
      body = { p_actor_id: a.id, p_azolik_id: Number(b.azolik_id), p_yangi_rol: String(b.rol ?? ''), p_operation_id: opId };
    } else if (action === 'azolik_ruxsat_ber' || action === 'azolik_ruxsat_olib_tashla') {
      body = { p_actor_id: a.id, p_kompaniya_id: Number(b.kompaniya_id), p_azolik_id: Number(b.azolik_id), p_ruxsat: String(b.ruxsat ?? ''), p_operation_id: opId };
    } else if (action === 'member_password_set') {
      body = { p_actor_id: a.id, p_kompaniya_id: Number(b.kompaniya_id), p_foydalanuvchi_id: Number(b.foydalanuvchi_id), p_yangi_parol: String(b.yangi_parol ?? ''), p_operation_id: opId };
    } else if (action === 'profile_update') {
      const s = (v: unknown) => (v == null || v === '' ? null : String(v));
      body = {
        p_actor_id: a.id, p_kompaniya_id: Number(b.kompaniya_id), p_expected_version: Number(b.expected_version),
        p_toliq_nom: s(b.toliq_nom), p_inn: s(b.inn), p_manzil: s(b.manzil), p_rahbar: s(b.rahbar),
        p_telefon: s(b.telefon), p_bank: s(b.bank), p_hisob_raqam: s(b.hisob_raqam), p_mfo: s(b.mfo),
        p_mavqe: s(b.mavqe), p_operation_id: opId,
        /* Yangi ixtiyoriy maydonlar FAQAT berilganda yuboriladi: migratsiya (20270212009900) qo'llanmaguncha eski imzo ishlayveradi. */
        ...(s(b.rahbar_lavozimi) != null ? { p_rahbar_lavozimi: String(s(b.rahbar_lavozimi)).slice(0, 120) } : {}),
        ...(s(b.bosh_hisobchi) != null ? { p_bosh_hisobchi: String(s(b.bosh_hisobchi)).slice(0, 200) } : {}),
        ...(s(b.oked) != null ? { p_oked: String(s(b.oked)).slice(0, 30) } : {}),
      };
    } else if (action === 'bolim_yarat') {
      body = { p_actor_id: a.id, p_kompaniya_id: Number(b.kompaniya_id), p_nom: String(b.nom ?? '').slice(0, 80), p_nom_ru: null, p_operation_id: opId };
    } else if (action === 'bolim_nom') {
      body = { p_actor_id: a.id, p_kompaniya_id: Number(b.kompaniya_id), p_bolim_id: Number(b.bolim_id), p_nom: String(b.nom ?? '').slice(0, 80), p_operation_id: opId };
    } else if (action === 'bolim_ochir') {
      body = { p_actor_id: a.id, p_kompaniya_id: Number(b.kompaniya_id), p_bolim_id: Number(b.bolim_id), p_operation_id: opId };
    } else if (action === 'bolim_azo') {
      body = { p_actor_id: a.id, p_kompaniya_id: Number(b.kompaniya_id), p_bolim_id: Number(b.bolim_id), p_azolik_id: Number(b.azolik_id), p_amal: String(b.amal ?? ''), p_operation_id: opId };
    } else if (action === 'bolim_shablon') {
      body = { p_actor_id: a.id, p_kompaniya_id: Number(b.kompaniya_id), p_operation_id: opId };
    } else { // member_remove
      body = { p_actor_id: a.id, p_azolik_id: Number(b.azolik_id), p_operation_id: opId };
    }

    const { r, j, text } = await callRpc(ctx.env, (RPC as any)[action], body);
    if (!r.ok || !j || j.ok !== true) {
      const code = (j && j.code) || 'COMPANY_COMMAND_FAILED';
      // Domen xato kodlari (LAST_DIRECTOR, ALREADY_MEMBER, ROLE_INVALID, ...) frontendga kerak — ular xavfsiz.
      const known = code && code !== 'COMPANY_COMMAND_FAILED';
      if (known) return Response.json({ ok: false, code, reason: j?.reason, versiya: j?.versiya, xato: j?.xato,
        ...(code === 'TOPILMADI' ? { tur: j?.tur, telefon_taklif: j?.telefon_taklif === true, telefon: typeof j?.telefon === 'string' ? j.telefon : null } : {}) }, { status: statusFor(code, text) });
      return xavfsizXato('UPSTREAM', statusFor(code, text), text);
    }
    if (action === 'ozi_och' || action === 'sinov_boshlash') vakolatKeshTozala(a.id); // yangi a'zolik darhol ko'rinsin
    return Response.json({ ...j, operation_id: opId });
  } catch (err: any) {
    return xavfsizXato('UPSTREAM', 500, err?.message || String(err));
  }
};

