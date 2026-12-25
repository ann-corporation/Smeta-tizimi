/**
 * AZOLIK DOIRASI (egasi 2026-12-24): bot, native ilovalar (Android/Windows), ilova ichidagi WebView va Telegram Mini App sessiyasida
 * platforma superadmini ham oddiy a'zo — faqat o'zi a'zo bo'lgan kompaniyalar. Platforma bo'ylab ko'rinish FAQAT brauzerdagi pultda.
 * Sessiyadagi `doira: 'azolik'` vakolatni toraytiradi (role-authority.ts `doiraQolla`), lekin bazadagi RPC lar superadminga HAR QANDAY
 * kompaniyada ruxsat beradi — shuning uchun so'rovdagi begona kompaniya/obyekt raqami shu yerda, RPC dan OLDIN rad etiladi.
 * Oddiy foydalanuvchida (toraytirilmagan) bu darvoza hech narsani o'zgartirmaydi: uni baza avvalgidek o'zi rad etadi.
 */
import { tekshir, type Sess } from './auth';
import { roleAuthority, sessiyaYaroqsizmi, yaroqsizSessiyaJavob } from './role-authority';
import { SCOPED_APIS, requestPermission } from './permission-policy';
import { supabaseBaseUrl } from './supabase-url';

type Env = { SUPABASE_URL: string; SUPABASE_KEY: string; SESSIYA_KALIT: string };
type Obj = Record<string, unknown>;
const musbat = (v: unknown): number | null => (v != null && v !== '' && typeof v !== 'object' && Number.isSafeInteger(Number(v)) && Number(v) > 0 ? Number(v) : null);
const obyektmi = (v: unknown): v is Obj => !!v && typeof v === 'object' && !Array.isArray(v);
const rad = (code: string, status = 403) => Response.json({ ok: false, code, error: status === 403 ? 'Bu amal uchun ruxsatingiz yo‘q yoki ruxsatlar yangilangan.' : 'Server vaqtincha javob bermadi. Birozdan so‘ng qayta urining.' }, { status, headers: { 'Cache-Control': 'no-store' } });

const KOMPANIYA_KALIT = new Set(['kompaniya_id', 'company_id', 'tenant_id', 'p_kompaniya_id', 'p_kompaniya']);
/** /api/company?<kalit>=<kompaniya raqami> — kompaniya raqami boshqa nom bilan keladigan o'qishlar. */
const COMPANY_KALIT = new Set(['profile', 'audit', 'audit_jurnal', 'bolimlar', 'azolik_ruxsatlari']);
const YOZUV: Readonly<Record<string, string>> = {
  obyekt_id: 't2_obyekt', obyekt: 't2_obyekt', loyiha_id: 't2_loyiha', qator_id: 't2_qator', akt_id: 't2_akt', job_id: 't2_f2_import_job',
  document_id: 't2_document_registry', registry_id: 't2_document_registry', azolik_id: 't2_azolik',
};
/** Kompaniyasiz (butun platforma) amallar: bazada superadminga ochiq, bu doirada yo'q. */
const PLATFORMA_AMAL = new Set(['create', 'royxat_tasdiqla', 'royxat_rad_et']);
const PLATFORMA_SORO = new Set(['tizim_xaritasi_v1', 'tizim_xaritasi_ruxsat_tekshir_v1']);
const AI_API = new Set(['agent-ish', 'agent-control', 'smeta-ai']);

/** So'rovdagi (manzil, tana va uning ichki obyektlari) barcha kompaniya va yozuv raqamlari. Massivlar qaralmaydi: u yerda qarshi tomon raqami bo'lishi mumkin. */
function raqamlar(api: string, q: URLSearchParams, b: Obj): { kompaniya: Set<number>; yozuv: Map<string, Set<number>> } {
  const kompaniya = new Set<number>();
  const yozuv = new Map<string, Set<number>>();
  const ol = (k: string, v: unknown) => {
    const id = musbat(v);
    if (!id) return;
    if (KOMPANIYA_KALIT.has(k) || (api === 'company' && COMPANY_KALIT.has(k))) kompaniya.add(id);
    const jadval = api === 'hujjat-ol' && k === 'id' ? 't2_document_registry' : YOZUV[k.replace(/^p_/, '')];
    if (jadval) yozuv.set(jadval, (yozuv.get(jadval) ?? new Set<number>()).add(id));
  };
  const kez = (o: Obj, daraja: number) => {
    for (const [k, v] of Object.entries(o)) {
      if (!obyektmi(v)) ol(k, v);
      else if (daraja < 3) kez(v, daraja + 1);
    }
  };
  for (const [k, v] of q) ol(k, v);
  ol('kompaniya_id', /^(\d+):/.exec(q.get('kabinet') ?? '')?.[1]);   // kabinet=<kompaniya>:<tomon>
  kez(b, 0);
  if (typeof b.filtr === 'string') for (const m of b.filtr.matchAll(/(?:^|&)([a-z_]+)=eq\.(\d+)(?=&|$)/g)) ol(m[1], m[2]);
  return { kompaniya, yozuv };
}

/** Shu vakolat bilan so'rovdagi hamma kompaniya va yozuv o'zinikimi. null — ruxsat. */
export async function azolikTekshir(authority: Sess, env: Env, api: string, method: string, q: URLSearchParams, b: Obj): Promise<Response | null> {
  if (!authority.toraytirilgan) return null;
  const azo = new Set((authority.kompaniyalar ?? []).map((k) => k.kompaniya_id));
  const { kompaniya, yozuv } = raqamlar(api, q, b);
  if ([...kompaniya].some((id) => !azo.has(id))) return rad('TENANT_FORBIDDEN');
  if (api === 'company' && (PLATFORMA_AMAL.has(String(b.action)) || q.get('royxatlar') === '1' || String(q.get('permission') ?? '').startsWith('control.global'))) return rad('PLATFORM_ROLE_REQUIRED');
  if (api === 'sb' && PLATFORMA_SORO.has(String(b.soro))) return rad('PLATFORM_ROLE_REQUIRED');
  /* AI kompaniyasiz — «platforma boshqaruvchisi» rejimi (faqat superadmin). O'z suhbatlari ro'yxati ochiq qoladi. */
  if (AI_API.has(api) && !kompaniya.size && !yozuv.size && !String(b.amal ?? '').startsWith('suhbat_')) return rad('PLATFORM_ROLE_REQUIRED');
  /* Ruxsat talab qiladigan API da obyekt/akt egasini middleware o'zi tekshiradi (hamma uchun bir xil) — takror so'rov yo'q. */
  if (api !== 'hujjat-ol' && SCOPED_APIS.has(api) && requestPermission(api, method, b, q)) return null;
  for (const [jadval, idlar] of yozuv) {
    for (const id of idlar) {
      try {
        const r = await fetch(supabaseBaseUrl(env.SUPABASE_URL) + `/rest/v1/${jadval}?id=eq.${id}&select=kompaniya_id&limit=1`, { headers: { apikey: env.SUPABASE_KEY, Authorization: 'Bearer ' + env.SUPABASE_KEY } });
        if (!r.ok) return rad('SCOPE_UNAVAILABLE', 503);
        const egasi = musbat(((await r.json()) as { kompaniya_id?: unknown }[])[0]?.kompaniya_id);
        if (!egasi || !azo.has(egasi)) return rad('TENANT_FORBIDDEN');
      } catch { return rad('SCOPE_UNAVAILABLE', 503); }
    }
  }
  return null;
}

/** So'rov tanasi (nusxadan): JSON obyekt yoki forma maydonlari. Fayl mazmuni qaralmaydi. */
export async function soroTanasi(request: Request): Promise<Obj> {
  if (request.method === 'GET' || request.method === 'HEAD') return {};
  try {
    if (/multipart\/form-data/i.test(request.headers.get('Content-Type') ?? '')) {
      const o: Obj = {};
      (await request.clone().formData()).forEach((v, k) => { if (typeof v === 'string') o[k] = v; });
      return o;
    }
    const j: unknown = JSON.parse(await request.clone().text());
    return obyektmi(j) ? j : {};
  } catch { return {}; }
}

/** api/_middleware.ts kirish darvozasi: faqat `doira: 'azolik'` cookie'li so'rovga tegadi (oddiy sayt sessiyasi — o'zgarishsiz). */
export async function azolikDarvoza(request: Request, env: Env): Promise<Response | null> {
  const s = await tekshir(request.headers.get('Cookie'), env.SESSIYA_KALIT);
  if (s?.doira !== 'azolik') return null;
  const url = new URL(request.url);
  let api: string;
  try { api = decodeURIComponent(url.pathname.split('/').filter(Boolean).at(-1) || ''); } catch { return null; }
  const b = await soroTanasi(request);
  /* Kompaniya/yozuv raqami yo'q va middleware ruxsat so'ramaydigan yo'l (o'z hisobi): tekshiradigan narsa yo'q, bazaga bormaymiz. */
  const r = raqamlar(api, url.searchParams, b);
  if (!SCOPED_APIS.has(api) && !r.kompaniya.size && !r.yozuv.size) return null;
  const authority = await roleAuthority(s, env, { sekinQaytasiz: api === 'men' || api === 'sessiya' });
  if (!authority) return sessiyaYaroqsizmi(s) ? yaroqsizSessiyaJavob() : rad('AUTHORITY_UNAVAILABLE', 503);
  if (!authority.toraytirilgan) return null;
  return azolikTekshir(authority, env, api, request.method, url.searchParams, b);
}

/** t2_men_v1 javobi klientga shu doirada: superadmin belgisi yo'q, faqat faol a'zolik kompaniyalari, platforma huquqlarisiz. */
export function menToraytir<T>(javob: T, sess: Pick<Sess, 'doira'>): T {
  const j = javob as Obj | null;
  if (sess.doira !== 'azolik' || j?.platform_role !== 'superadmin') return javob;
  const royxat = (v: unknown) => (Array.isArray(v) ? v as Obj[] : []);
  const rol = new Map(royxat(j.azoliklar).filter((a) => a.faol !== false).map((a) => [Number(a.kompaniya_id), a.rol === 'superadmin' ? 'boss' : String(a.rol)]));
  return { ...j, platform_role: 'none', context_kompaniyalar: royxat(j.context_kompaniyalar).filter((k) => rol.has(Number(k.kompaniya_id))).map((k) => ({
    ...k, effective_role: rol.get(Number(k.kompaniya_id)),
    ...(Array.isArray(k.permissions) ? { permissions: k.permissions.filter((p) => !String(p).startsWith('control.global')) } : {}),
  })) } as T;
}
