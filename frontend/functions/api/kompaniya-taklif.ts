/**
 * kompaniya-taklif.ts — TASHQI KOMPANIYANI TAKLIF HAVOLASI ORQALI QO'SHISH shlyuzi (KOMPANIYA-ONBOARDING-20261203).
 * Mavjud t2_tomon_aloqa/t2_kompaniya_royxat ustida (yangi taklif jadvali YO'Q); ochiq token faqat shu yerda yaratiladi,
 * bazaga SHA-256 xeshi boradi (tomon.ts bilan bir xil kodXeshi), ochiq kod/havola javobda BIR MARTA qaytadi.
 *
 * GET  ?bolim=royxat|tomonlar&kompaniya_id=N   — o'z kompaniyasi takliflari / taklif qilinadigan shartnoma tomonlari
 * GET  ?bolim=doira&kompaniya_id=N&rol=texnadzor — shu rolga qaysi obyekt/shartnoma va nima ochilishi (20270219130000)
 * GET  ?bolim=tekshiruv                        — superadmin ko'rigi navbati (RPC ichida superadmin tekshiriladi)
 * POST { amal:'yarat', kompaniya_id, shartnoma_tomon_id? , inn?, nom?, taklif_rol, qabul_rol?, muddat_kun?, operation_id?,
 *        obyekt_idlar? | shartnoma_id? }        — doirali taklif (v2): faqat shu obyekt(lar) yoki shu shartnoma ochiladi; resurs ro'yxatini server belgilaydi
 * POST { amal:'yarat', kompaniya_id, aloqa_id, obyekt_idlar? | shartnoma_id? } — ulangan hamkorga yangi obyekt/shartnoma ochish (havola kerak emas)
 * POST { amal:'bekor', kompaniya_id, aloqa_id }
 * POST { amal:'korish', kod }                  — qabul qiluvchi oldindan ko'radi
 * POST { amal:'qabul', kod, rejim:'yangi'|'mavjud', mavjud_kompaniya_id?, nom, inn, telefon?, operation_id? }
 * POST { amal:'tekshiruv_qaror', royxat_id, qaror:'ulash'|'yangi'|'rad', kompaniya_id?, sabab?, operation_id? }
 *
 * Actor HAR DOIM sessiyadan; rol/kompaniya a'zoligi/INN/tenant tekshiruvi BAZADA. Origin tekshiruvi (CSRF).
 */
import { tekshir } from '../_shared/auth';
import { cachedAuthority } from '../_shared/permission-policy';
import { UUID, originYaroqsiz } from '../_shared/kirish-emailsiz';
import { supabaseBaseUrl } from '../_shared/supabase-url';
import { havolaOrigin } from '../../src/lib/sayt-manzil';
import { funksiyaYoq, kodXeshi, xatoJavobi, yangiKod } from './tomon';

type Env = { SUPABASE_URL?: string; SUPABASE_KEY?: string; SESSIYA_KALIT: string; PUBLIC_ORIGIN?: string };
type Yuk = Record<string, unknown>;

const JAVOB = { headers: { 'Cache-Control': 'no-store' } };
const sonmi = (v: unknown) => v != null && v !== '' && Number.isSafeInteger(Number(v)) && Number(v) > 0;
const ixtSon = (v: unknown) => (sonmi(v) ? Number(v) : null);
const matn = (v: unknown, n: number) => (v == null || String(v).trim() === '' ? null : String(v).trim().slice(0, n));
const opId = (v: unknown) => (typeof v === 'string' && UUID.test(v) ? v : crypto.randomUUID());
const kodTozala = (k: string) => k.toUpperCase().replace(/[^A-Z0-9]/g, '');
const INN = /^[0-9]{9}$/;

/** 20270219130000 RPC lari: baza hali yangilanmagan bo'lsa — FUNKSIYA_YOQ (ekran eski shaklda ishlayveradi). */
const DOIRA_RPC = new Set(['t2_tomon_doira_variant_v1', 't2_kompaniya_taklif_yarat_v2', 't2_tomon_doira_ber_v1']);

/** Taklif doirasi: obyektlar YOKI bitta shartnoma. Berilmagan — null; noto'g'ri — matn. */
function doiraOl(so: Yuk): { p_obyekt_idlar: number[] | null; p_shartnoma_id: number | null } | null | string {
  const obBor = so.obyekt_idlar != null, shBor = so.shartnoma_id != null && so.shartnoma_id !== '';
  if (!obBor && !shBor) return null;
  if (obBor && shBor) return 'Obyekt(lar) yoki bitta shartnoma tanlang';
  if (shBor) return sonmi(so.shartnoma_id) ? { p_obyekt_idlar: null, p_shartnoma_id: Number(so.shartnoma_id) } : 'shartnoma_id noto‘g‘ri';
  const x = so.obyekt_idlar;
  if (!Array.isArray(x) || x.length < 1 || x.length > 50 || !x.every(sonmi)) return 'obyekt_idlar: 1–50 ta obyekt kerak';
  return { p_obyekt_idlar: [...new Set(x.map(Number))], p_shartnoma_id: null };
}

/** Yozish amalini RPC yukiga aylantiradi (xato bo'lsa — matn). Kod xeshi alohida (async). */
export function yozishYuki(amal: string, so: Yuk): { rpc: string; yuk: Yuk } | string {
  switch (amal) {
    case 'yarat': {
      if (!sonmi(so.kompaniya_id)) return 'kompaniya_id kerak';
      const doira = doiraOl(so);
      if (typeof doira === 'string') return doira;
      if (so.aloqa_id != null && so.aloqa_id !== '') {
        if (!sonmi(so.aloqa_id) || !doira) return 'aloqa_id va obyekt(lar) yoki shartnoma kerak';
        return { rpc: 't2_tomon_doira_ber_v1', yuk: { p_kompaniya_id: Number(so.kompaniya_id), p_aloqa_id: Number(so.aloqa_id), ...doira, p_operation_id: opId(so.operation_id) } };
      }
      const inn = matn(so.inn, 9);
      if (inn != null && !INN.test(inn)) return 'INN 9 raqamdan iborat bo‘lishi kerak';
      if (!sonmi(so.shartnoma_tomon_id) && !matn(so.nom, 200)) return 'Shartnoma tomoni yoki nom kerak';
      const tr = matn(so.taklif_rol, 40);
      if (!tr || tr.length < 2) return 'Sizning rolingiz kerak (2–40 belgi)';
      const qr = matn(so.qabul_rol, 40);
      if (!sonmi(so.shartnoma_tomon_id) && (!qr || qr.length < 2)) return 'Taklif qilinayotgan tomon roli kerak';
      const kun = so.muddat_kun == null || so.muddat_kun === '' ? 7 : Number(so.muddat_kun);
      if (!Number.isInteger(kun) || kun < 1 || kun > 7) return 'muddat_kun 1–7 bo‘lishi kerak';
      return { rpc: doira ? 't2_kompaniya_taklif_yarat_v2' : 't2_kompaniya_taklif_yarat_v1', yuk: {
        ...(doira ?? {}),
        p_kompaniya_id: Number(so.kompaniya_id), p_shartnoma_tomon_id: ixtSon(so.shartnoma_tomon_id), p_inn: inn, p_nom: matn(so.nom, 200),
        p_taklif_rol: tr, p_qabul_rol: qr ?? '', p_muddat_kun: kun, p_kod_xesh: null, p_operation_id: opId(so.operation_id) } };
    }
    case 'bekor':
      if (!sonmi(so.kompaniya_id) || !sonmi(so.aloqa_id)) return 'kompaniya_id va aloqa_id kerak';
      return { rpc: 't2_kompaniya_taklif_bekor_v1', yuk: { p_kompaniya_id: Number(so.kompaniya_id), p_aloqa_id: Number(so.aloqa_id) } };
    case 'korish': {
      const k = kodTozala(String(so.kod ?? ''));
      if (k.length !== 12) return 'Taklif kodi 12 belgidan iborat';
      return { rpc: 't2_kompaniya_taklif_korish_v1', yuk: { p_kod_xesh: String(so.kod) } };
    }
    case 'qabul': {
      const k = kodTozala(String(so.kod ?? ''));
      if (k.length !== 12) return 'Taklif kodi 12 belgidan iborat';
      const rejim = so.rejim == null || so.rejim === '' ? 'yangi' : String(so.rejim);
      if (rejim !== 'yangi' && rejim !== 'mavjud') return 'rejim: yangi | mavjud';
      if (rejim === 'mavjud' && !sonmi(so.mavjud_kompaniya_id)) return 'mavjud_kompaniya_id kerak';
      const inn = matn(so.inn, 9);
      if (inn != null && !INN.test(inn)) return 'INN 9 raqamdan iborat bo‘lishi kerak';
      return { rpc: 't2_kompaniya_taklif_qabul_v1', yuk: {
        p_kod_xesh: String(so.kod), p_rejim: rejim, p_mavjud_kompaniya_id: rejim === 'mavjud' ? Number(so.mavjud_kompaniya_id) : null,
        p_nom: matn(so.nom, 200), p_inn: inn, p_telefon: matn(so.telefon, 40), p_operation_id: opId(so.operation_id) } };
    }
    case 'tekshiruv_qaror': {
      if (!sonmi(so.royxat_id) || !['ulash', 'yangi', 'rad'].includes(String(so.qaror))) return 'royxat_id va qaror (ulash/yangi/rad) kerak';
      if (so.qaror === 'ulash' && !sonmi(so.kompaniya_id)) return 'ulash uchun kompaniya_id kerak';
      return { rpc: 't2_kompaniya_taklif_tekshiruv_qaror_v1', yuk: {
        p_royxat_id: Number(so.royxat_id), p_qaror: String(so.qaror), p_kompaniya_id: ixtSon(so.kompaniya_id), p_sabab: matn(so.sabab, 500), p_operation_id: opId(so.operation_id) } };
    }
    default: return 'Amal ochiq emas';
  }
}

export function oqishYuki(bolim: string, q: URLSearchParams): { rpc: string; yuk: Yuk } | string {
  switch (bolim) {
    case 'royxat': case 'tomonlar':
      if (!sonmi(q.get('kompaniya_id'))) return 'kompaniya_id kerak';
      return { rpc: bolim === 'royxat' ? 't2_kompaniya_taklif_royxat_v1' : 't2_kompaniya_taklif_tomonlar_v1', yuk: { p_kompaniya_id: Number(q.get('kompaniya_id')) } };
    case 'doira': {
      const rol = matn(q.get('rol'), 40);
      return sonmi(q.get('kompaniya_id')) && rol ? { rpc: 't2_tomon_doira_variant_v1', yuk: { p_kompaniya_id: Number(q.get('kompaniya_id')), p_rol: rol } } : 'kompaniya_id va rol kerak';
    }
    case 'tekshiruv': return { rpc: 't2_kompaniya_taklif_tekshiruv_royxat_v1', yuk: {} };
    default: return 'Bo‘lim ochiq emas';
  }
}

async function rpc(env: Env, nom: string, yuk: Yuk): Promise<Response> {
  const r = await fetch(supabaseBaseUrl(env.SUPABASE_URL!) + '/rest/v1/rpc/' + nom, {
    method: 'POST', headers: { apikey: env.SUPABASE_KEY!, Authorization: 'Bearer ' + env.SUPABASE_KEY!, 'Content-Type': 'application/json' }, body: JSON.stringify(yuk),
  });
  const text = await r.text();
  if (!r.ok && DOIRA_RPC.has(nom) && funksiyaYoq(text)) return Response.json({ ok: false, code: 'FUNKSIYA_YOQ', error: 'Obyekt bo‘yicha taklif hali yoqilmagan' }, JAVOB);
  if (!r.ok) { const e = xatoJavobi(text); return Response.json(e.body, { status: e.status, ...JAVOB }); }
  let d: unknown = null;
  try { d = JSON.parse(text); } catch { return Response.json({ ok: false, error: 'Noto‘g‘ri javob' }, { status: 502, ...JAVOB }); }
  if (d && typeof d === 'object' && !Array.isArray(d) && typeof (d as { ok?: unknown }).ok === 'boolean') {
    const x = d as { ok: boolean; code?: string };
    return Response.json(d, { status: x.ok ? 200 : x.code === 'KOP_XATO' || x.code === 'KOP_TAKLIF' ? 429 : x.code === 'SUPERADMIN_REQUIRED' || x.code === 'RUXSAT_YOQ' ? 403 : 400, ...JAVOB });
  }
  return Response.json({ ok: true, natija: d }, JAVOB);
}

async function actor(ctx: EventContext<Env, string, unknown>): Promise<number | Response> {
  if (!ctx.env.SUPABASE_URL || !ctx.env.SUPABASE_KEY) return Response.json({ ok: false, error: 'Server sozlanmagan' }, { status: 503 });
  const sess = cachedAuthority(ctx) ?? await tekshir(ctx.request.headers.get('Cookie'), ctx.env.SESSIYA_KALIT).catch(() => null);
  if (!sess) return Response.json({ ok: false, error: 'Kirish talab qilinadi' }, { status: 401 });
  if (!Number.isSafeInteger(sess.foydalanuvchi_id) || (sess.foydalanuvchi_id as number) <= 0) return Response.json({ ok: false, error: 'Sessiyada foydalanuvchi yo‘q' }, { status: 401 });
  return sess.foydalanuvchi_id as number;
}

export const onRequestGet: PagesFunction<Env> = async (ctx) => {
  const a = await actor(ctx); if (a instanceof Response) return a;
  const u = new URL(ctx.request.url);
  const y = oqishYuki(u.searchParams.get('bolim') || '', u.searchParams);
  if (typeof y === 'string') return Response.json({ ok: false, error: y }, { status: 400 });
  return rpc(ctx.env, y.rpc, { p_actor_id: a, ...y.yuk });
};

export const onRequestPost: PagesFunction<Env> = async (ctx) => {
  if (originYaroqsiz(ctx.request)) return Response.json({ ok: false, code: 'ORIGIN_INVALID' }, { status: 403 });
  const a = await actor(ctx); if (a instanceof Response) return a;
  let so: Yuk = {};
  try { so = await ctx.request.json(); } catch { return Response.json({ ok: false, error: 'Noto‘g‘ri so‘rov' }, { status: 400 }); }
  const amal = String(so.amal || '');
  const y = yozishYuki(amal, so);
  if (typeof y === 'string') return Response.json({ ok: false, error: y }, { status: 400 });
  let ochiqKod: string | null = null;
  if (amal === 'yarat' && 'p_kod_xesh' in y.yuk) { ochiqKod = yangiKod(); y.yuk.p_kod_xesh = await kodXeshi(ochiqKod); }
  if (amal === 'korish' || amal === 'qabul') y.yuk.p_kod_xesh = await kodXeshi(String(y.yuk.p_kod_xesh));
  const javob = await rpc(ctx.env, y.rpc, { p_actor_id: a, ...y.yuk });
  if (amal !== 'yarat' || !ochiqKod || !javob.ok) return javob;
  const d = await javob.clone().json() as { ok?: boolean; kod_kerak?: boolean; takror?: boolean } & Yuk;
  if (!(d.ok && d.kod_kerak && !d.takror)) return Response.json(d, JAVOB);
  // Kod va havola FAQAT shu javobda (bir marta). Bazada faqat xesh.
  const sayt = havolaOrigin(ctx.env as never, ctx.request.url);
  return Response.json({ ...d, kod: ochiqKod, havola: `${sayt}/kompaniya-taklif/${ochiqKod}` }, JAVOB);
};
