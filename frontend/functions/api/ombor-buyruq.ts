/**
 * /api/ombor-buyruq — omborchi uchun YAGONA server nuqtasi (web, Android, Telegram bot, kelajakdagi Windows ilova).
 *
 * Amallar (hammasi POST; JSON yoki ovoz uchun multipart):
 *   kontekst  — foydalanuvchiga ochiq omborlar ro'yxati
 *   qoldiq    — birlashgan ostatka (variantlar bitta guruhda, noaniq qidiruv)            RPC t2_ombor_qoldiq_v2
 *   royxat    — kirim/chiqim harakatlari                                                  RPC t2_ombor_harakat_royxat_v1
 *   tarix     — material kartasi (guruh tarixi)                                           RPC t2_ombor_tarix_v1
 *   yoz       — tezkor kirim/chiqim (web formasi; operation_id bilan idempotent)           RPC t2_ombor_prixod_v1 / _chiqim_v1
 *   tuzat     — aniq yozuvni tuzatish/bekor (sabab majburiy)                              RPC t2_ombor_tuzat_v1
 *   eksport   — ostatka .xlsx (server hujjat yo'li: token serverSarfla orqali yechiladi, qayta yuklash bepul)
 *   alias     — variantlarni tasdiqlash (t2_material_alias ga)                            RPC t2_ombor_alias_tasdiq_v1
 *   tahlil    — matn yoki OVOZ → STT (mavjud /api/ombor-ovoz, ElevenLabs) → oddiy tahlil, kerak bo'lsa LLM (aiHisobli: limit + token yechish)
 *               → server moslashtiruvchisi → PREVIEW kartasi + tasdiq tokeni. HECH NARSA YOZILMAYDI.
 *   tasdiq    — token bilan tasdiqlash → RPC. Token: HMAC, 15 daqiqa, aktor/ombor bog'langan, operation_id ichida (qayta bosish takror yozmaydi).
 *   taklif    — aqlli takliflar (material, birlik, odatiy miqdor, narx, yetkazuvchi; yetkazuvchi → materiallari). Shu omborning tarixidan, LLM siz.
 *   hisobot   — kirim-chiqim jadvali istalgan davr uchun (filtrlar, QQS siz/bilan jami; storno/qaytarishlarsiz). `qoldiq` ga `sana` berilsa — shu sanadagi ostatka.
 *   asbob_royxat | asbob_kimda | asbob_tarix | asbob_yoz — asbob va uskunalar (kimda, muddat, qiyoslash); asbob_kadr — bitta xodim qo'lidagilar (kompaniya darajasida, HR ham o'qiydi).
 *   lugat_royxat / lugat_tahrir — «Ombor lug'ati»: kompaniyaning tasdiqlangan sinonimlari (material iborasi → nom, yetkazuvchi aliasi); tahrir: qosh | nomla | birlashtir | ochir.
 *   tahlil javobiga qo'shilganlar (orqaga mos): `holat:'savol'` + `kod:'material'|'kontragent'` + `variantlar[]` (3–5 mavjud variant + «Yangi»; tugma `tanlov` ni keyingi so'rovga qo'shing:
 *   {nomi,birligi} | {nomi,yangi:true} | {kontragent} | {kontragent,kontragent_yangi:true} | {obyekt}); preview.yangi_element / yangi_kontragent / narx_taklif ({narx QQS siz, sana} yoki null).
 *   vosita    — Jarvis/agent vositalari (ombor-vositalar.ts): yozuv faqat tasdiq tokeni bilan; qoralama hech narsa yozmaydi.
 *
 * Ruxsat: a'zolik + warehouse.write yoki document.write + fakt.write (yozish) / warehouse.read|write|document.read (o'qish) — middleware + RPC ichida takror.
 * Asboblar: asbob_yoz — warehouse.write|warehouse.receive; asbob_kadr — warehouse.read|write|hr.read; ro'yxat/kimda/tarixda odam ismi ombor yoki kadr ruxsatisiz faqat o'ziniki (SQL).
 * Audit: yozuvchi RPC lar t2_audit_yoz ga yozadi; tahlil/tasdiq bu yerda ham auditlanadi (matn EMAS — faqat uzunlik/amal/holat).
 */
import { tekshir, type Sess } from '../_shared/auth';
import { cachedAuthority, yopiqModul } from '../_shared/permission-policy';
import { OMBOR_NARXI } from '../_shared/oqish-darajasi';
import { YOZUV_SOHA_RUXSATI } from '../_shared/write-command-policy';
import { roleAuthority, sessiyaYaroqsizmi, yaroqsizSessiyaJavob } from '../_shared/role-authority';
import { AiByudjetXatosi, aiHisobli, type HisobEnv } from '../_shared/ai-hisobli';
import { supabaseBaseUrl } from '../_shared/supabase-url';
import { LLM_TIZIM_MATNI, buyruqBirlashtir, buyruqTekshir, llmIshora, llmJsonOl, oddiyTahlil, qismanBuyruq, tokenTekshir, tokenYarat, type Buyruq } from '../_shared/ombor-buyruq-yadro';
import { savolYasa, tarixNomlari, type Qisman, type TarixNomlari } from '../../src/lib/ombor-moslash/tushun';
import { onRequestPost as ovozPost } from './ombor-ovoz';
import { birlikKaliti, nomKaliti } from '../../src/lib/ombor-moslash/moslash';
import { ESLATMA_MANBALARI, eslatmaYigish, type EslatmaYozuv } from '../../src/lib/ombor-moslash/eslatma';
import { davrFiltrdan, toshkentBugun, type Davr } from '../../src/lib/ombor-moslash/davr';
import { OSTATKA_MANBALARI, STORNO_MANBALAR, hisobotYigish, qoldiqSanada, type HarakatQator, type Hisobot, type HisobotFiltr } from '../../src/lib/ombor-moslash/hisobot';
import { kontragentTaklif, materialTaklif, type MaterialTaklif, type TaklifYozuv, type Tur } from '../../src/lib/ombor-moslash/taklif';
import { NDS_SUKUT_FOIZ } from '../../src/lib/hisob-yadro/nds';
import { narxBilanga, narxRejimTekshir, narxSizga } from '../../src/lib/ombor-moslash/narx';
import { vositaSorov } from '../_shared/ombor-vositalar';
import { katalogNomzodlari, lugatYukla, oxirgiNarx, oyrenishSaqla, type OyrenishYozuv } from '../_shared/ombor-lugat';
import { birlikLugat, kontragentAjrat, lugatKalit, lugatMosla, lugatSavol, nomzodYigish, oyrenishYozuvi } from '../../src/lib/ombor-moslash/lugat';
import { ASBOB_AMALLAR, asbobFiltr, asbobYozuv, type AsbobAmal } from '../_shared/ombor-asbob';
import { serverQaytar, serverSarfla, sarfRad } from '../_shared/hujjat-sarf';
import { RasmiyVaraq, rasmiyKitob } from '../../src/lib/hujjat-yozuvchi/rasmiy';

type Env = Omit<HisobEnv, 'SUPABASE_URL' | 'SUPABASE_KEY'> & { SUPABASE_URL: string; SUPABASE_KEY: string; SESSIYA_KALIT: string; ELEVENLABS_API_KEY?: string; ELEVENLABS_COMPANY_IDS?: string };
type Context = Parameters<PagesFunction<Env>>[0];
const MAX_BODY = 8 * 1024 * 1024;
const json = (body: unknown, status = 200) => Response.json(body, { status, headers: { 'Cache-Control': 'no-store' } });
const fail = (code: string, status: number, extra: Record<string, unknown> = {}) => json({ ok: false, code, ...extra }, status);
const butun = (v: unknown): number | null => { const n = Number(v); return Number.isSafeInteger(n) && n > 0 ? n : null; };
const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

async function aktor(ctx: Context): Promise<Sess | Response> {
  const cached = cachedAuthority(ctx);
  if (cached) return cached;
  if (!ctx.env.SESSIYA_KALIT) return fail('CONFIG_UNAVAILABLE', 503);
  let signed: Sess | null;
  try { signed = await tekshir(ctx.request.headers.get('Cookie'), ctx.env.SESSIYA_KALIT); } catch { return fail('AUTHORITY_UNAVAILABLE', 503); }
  if (!signed) return fail('AUTH_REQUIRED', 401);
  if (!ctx.env.SUPABASE_URL || !ctx.env.SUPABASE_KEY) return fail('AUTHORITY_UNAVAILABLE', 503);
  const current = await roleAuthority(signed, ctx.env);
  if (!current && sessiyaYaroqsizmi(signed)) return yaroqsizSessiyaJavob();
  return current ?? fail('AUTHORITY_UNAVAILABLE', 503);
}

/** Yozish: warehouse.write yoki (document.write va fakt.write); o'qish: warehouse.read | warehouse.write | document.read. Aniq rad etilgan ruxsat ustun. */
/** Asboblar: yozish - omborchi (warehouse.write) yoki prorab (warehouse.receive); bitta xodim qo'lidagilar - ombor yoki kadr ruxsati (document.read yetmaydi). Baza ham tekshiradi. */
const ASBOB_YOZADI = ['warehouse.write', 'warehouse.receive'] as const, ASBOB_SHAXS = ['warehouse.read', 'warehouse.write', 'hr.read'] as const;
function ruxsat(s: Sess, kid: number, yozish: boolean, faqat?: readonly string[]): Response | null {
  if (!s.foydalanuvchi_id || !s.permissionsByCompany) return fail('AUTHORITY_UNAVAILABLE', 503);
  if (!s.kompaniyalar?.some((c) => c.kompaniya_id === kid)) return fail('PERMISSION_DENIED', 403);
  const bor = s.permissionsByCompany[kid] ?? [];
  const rad = s.explicitDenialsByCompany?.[kid] ?? [];
  const ochiq = (p: string) => bor.includes(p) && !rad.includes(p);
  const kerak = faqat ?? (yozish ? ['warehouse.write', 'document.write'] : ['warehouse.read', 'warehouse.write', 'document.read']);
  const ruxsatli = kerak.find(ochiq);
  // document.write keng ruxsat (laborant, yurist, smetachi ham): omborga yozish uchun ustiga ombor sohasi ruxsati ham kerak (baza: _t2_yozuv_soha_v1).
  if (yozish && !faqat && !YOZUV_SOHA_RUXSATI.ombor.split('|').some(ochiq)) return fail('PERMISSION_DENIED', 403);
  if (!ruxsatli) return fail('PERMISSION_DENIED', 403);
  if (yopiqModul(ruxsatli, [kid], s.modullarOffByCompany)) return fail('MODULE_DISABLED', 403);
  return null;
}

/** Omborga yozadigan odam narxni o'zi kiritadi, shuning uchun ko'radi ham. */
const pulKorinadi = (s: Sess, kid: number): boolean => {
  const bor = s.permissionsByCompany?.[kid] ?? [], rad = s.explicitDenialsByCompany?.[kid] ?? [];
  return s.rol === 'superadmin' || (OMBOR_NARXI + '|warehouse.write').split('|').some((p) => bor.includes(p) && !rad.includes(p));
};
/** Narx va summa kalitlari null bo'ladi (0 emas); hajm, nom, sana, belgilar o'z holicha. Yangi amal qo'shilsa ham shu chegaradan o'tadi. */
const PUL_KALITI = /narx|summa|qiymat/i;
export function omborPulsiz(x: unknown, pul = false): unknown {
  if (Array.isArray(x)) return x.map((v) => omborPulsiz(v, pul));
  if (!x || typeof x !== 'object') return pul && typeof x !== 'boolean' ? null : x;
  return Object.fromEntries(Object.entries(x).map(([k, v]) => [k, omborPulsiz(v, pul || PUL_KALITI.test(k))]));
}
async function pulsizJavob(r: Response): Promise<Response> {
  if (!/json/.test(r.headers.get('Content-Type') ?? '')) return r;
  const d = await r.clone().json().catch(() => null);
  return d && typeof d === 'object' && !Array.isArray(d) ? json({ ...(omborPulsiz(d) as Record<string, unknown>), pul_yashirin: true }, r.status) : r;
}

async function rpc<T = Record<string, unknown>>(env: Env, nom: string, yuk: Record<string, unknown>): Promise<{ status: number; data: T | null }> {
  if (!env.SUPABASE_URL || !env.SUPABASE_KEY) return { status: 503, data: null };
  const r = await fetch(supabaseBaseUrl(env.SUPABASE_URL) + '/rest/v1/rpc/' + nom, {
    method: 'POST', headers: { apikey: env.SUPABASE_KEY, Authorization: 'Bearer ' + env.SUPABASE_KEY, 'Content-Type': 'application/json' }, body: JSON.stringify(yuk),
  }).catch(() => null);
  if (!r) return { status: 503, data: null };
  return { status: r.status, data: await r.json().catch(() => null) as T | null };
}
async function rest<T>(env: Env, yol: string): Promise<T[] | null> {
  const r = await fetch(supabaseBaseUrl(env.SUPABASE_URL) + '/rest/v1/' + yol, { headers: { apikey: env.SUPABASE_KEY, Authorization: 'Bearer ' + env.SUPABASE_KEY } }).catch(() => null);
  return r && r.ok ? await r.json().catch(() => null) as T[] | null : null;
}
const rpcNatija = (r: { status: number; data: Record<string, unknown> | null }): Response => {
  if (r.status === 403 || (r.data && (r.data as { code?: string }).code === '42501')) return fail('PERMISSION_DENIED', 403);
  if (!r.data || r.status >= 500) return fail('SERVER_XATO', 502);
  // Yetkazuvchiga qaytarilgan kirim tuzatilmaydi (20270303132000 triggeri).
  if (r.status >= 400 && /^KIRIM_QAYTARILGAN\b/.test(String((r.data as { message?: unknown }).message ?? ''))) return fail('KIRIM_QAYTARILGAN', 409);
  if (r.status >= 400) return fail(String((r.data as { code?: string }).code ?? 'RPC_XATO'), 400);
  return json(r.data, (r.data as { ok?: boolean }).ok === false ? 409 : 200);
};
async function audit(env: Env, kid: number, sklad: number, amal: string, aktorId: number, tafsilot: string) {
  await rpc(env, 't2_audit_yoz', { p_kompaniya_id: kid, p_amal_turi: amal, p_modul: 'sklad', p_obyekt_id: null, p_tafsilot: ('sklad_id=' + sklad + '; ' + tafsilot).slice(0, 500), p_kim: 'actor:' + aktorId, p_ip: null }).catch(() => null);
}
const xesh = async (s: string): Promise<string> => [...new Uint8Array(await crypto.subtle.digest('SHA-256', new TextEncoder().encode(s)))].slice(0, 6).map((b) => b.toString(16).padStart(2, '0')).join('');

async function tanaOl(req: Request): Promise<{ b: Record<string, unknown>; audio: Blob | null } | Response> {
  const ct = req.headers.get('Content-Type') ?? '';
  if (/multipart\/form-data/i.test(ct)) {
    if (Number(req.headers.get('Content-Length')) > MAX_BODY) return fail('AUDIO_TOO_LARGE', 413);
    let f: FormData; try { f = await req.formData(); } catch { return fail('BODY_INVALID', 400); }
    const a: unknown = f.get('audio'); const b: Record<string, unknown> = {};
    for (const [k, v] of f.entries()) if (typeof v === 'string') b[k] = v;
    if (a instanceof Blob && a.size > MAX_BODY) return fail('AUDIO_TOO_LARGE', 413);
    return { b, audio: a instanceof Blob && a.size > 0 ? a : null };
  }
  try {
    const b = await req.json();
    if (!b || typeof b !== 'object' || Array.isArray(b)) return fail('BODY_INVALID', 400);
    const o = b as Record<string, unknown>;
    // Android (mobil BFF faqat JSON o'tkazadi): ovoz base64 matni sifatida keladi — multipart bilan bir xil yo'lga tushadi.
    if (typeof o.audio_b64 === 'string' && o.audio_b64) {
      const a = audioBase64(o.audio_b64, typeof o.mime === 'string' ? o.mime : '');
      if (a === 'katta') return fail('AUDIO_TOO_LARGE', 413);
      if (!a) return fail('AUDIO_INVALID', 400);
      return { b: o, audio: a };
    }
    return { b: o, audio: null };
  } catch { return fail('BODY_INVALID', 400); }
}
const AUDIO_MIME = /^audio\/(?:webm|ogg|mp4|mpeg|wav|x-wav|aac|flac)$/i;
function audioBase64(s: string, mime: string): Blob | 'katta' | null {
  if (s.length > Math.ceil(MAX_BODY * 4 / 3) + 8) return 'katta';
  const tur = mime.split(';')[0].trim().toLowerCase();
  if (!AUDIO_MIME.test(tur)) return null;
  try {
    const bin = atob(s.replace(/\s+/g, ''));
    if (!bin.length) return null;
    return new Blob([Uint8Array.from(bin, (c) => c.charCodeAt(0))], { type: tur });
  } catch { return null; }
}

type Guruh = { kalit: string; nomi: string; birligi: string; tur: string | null; qoldiq: number; kirim: number; chiqim: number; variantlar_soni: number; ball: number; oxirgi_sana: string | null };
type Nomzod = { nomi: string; birligi: string; qoldiq: number; ball: number; kalit: string; variantlar_soni: number };
const nomzodga = (g: Guruh): Nomzod => ({ nomi: g.nomi, birligi: g.birligi, qoldiq: g.qoldiq, ball: g.ball, kalit: g.kalit, variantlar_soni: g.variantlar_soni });

/** Server moslashtiruvchisi: qidiruv → avtomatik tanlov (aniq va yakka) yoki nomzodlar ro'yxati. */
async function moslash(env: Env, aktorId: number, kid: number, sid: number, nomi: string, birlik: string | null) {
  const r = await rpc<{ ok?: boolean; qatorlar?: Guruh[] }>(env, 't2_ombor_qoldiq_v2', { p_actor_id: aktorId, p_kompaniya_id: kid, p_sklad_id: sid, p_filtr: { qidir: nomi, musbat: '0' }, p_limit: 6, p_offset: 0 });
  const q = r.data?.ok ? (r.data.qatorlar ?? []) : null;
  if (!q) return { xato: true as const, nomzodlar: [] as Nomzod[], tanlangan: null as Nomzod | null, holat: 'xato' as const };
  // birlik mos kelganlar yuqoriga (chiqarilmaydi)
  const bk = birlik ? birlikKaliti(birlik) : null;
  const tartib = [...q].sort((a, b) => (b.ball * (bk && birlikKaliti(b.birligi) !== bk ? 0.6 : 1)) - (a.ball * (bk && birlikKaliti(a.birligi) !== bk ? 0.6 : 1)));
  const top = tartib[0], ikkinchi = tartib[1];
  const eff = (g: Guruh) => g.ball * (bk && birlikKaliti(g.birligi) !== bk ? 0.6 : 1);
  if (!top || eff(top) < 0.45) return { xato: false as const, nomzodlar: tartib.slice(0, 5).map(nomzodga), tanlangan: null, holat: 'topilmadi' as const };
  if (eff(top) >= 0.85 && (!ikkinchi || eff(top) - eff(ikkinchi) >= 0.1)) return { xato: false as const, nomzodlar: tartib.slice(0, 5).map(nomzodga), tanlangan: nomzodga(top), holat: 'aniq' as const };
  return { xato: false as const, nomzodlar: tartib.slice(0, 5).map(nomzodga), tanlangan: null, holat: 'tanlash' as const };
}

async function obyektTop(env: Env, kid: number, matn: string): Promise<{ id: number; nom: string }[]> {
  const t = matn.replace(/[%*,()]/g, ' ').trim().slice(0, 80);
  if (!t) return [];
  return (await rest<{ id: number; nom: string }>(env, `t2_obyekt?kompaniya_id=eq.${kid}&nom=ilike.${encodeURIComponent('*' + t + '*')}&select=id,nom&limit=4`)) ?? [];
}

async function matnOl(ctx: Context, audio: Blob, kid: number, til: string): Promise<{ matn: string } | Response> {
  const f = new FormData();
  f.set('audio', audio, 'ombor-audio'); f.set('kompaniya_id', String(kid)); f.set('language', ['auto', 'uzb', 'rus', 'eng'].includes(til) ? til : 'auto');
  const h = new Headers(); const c = ctx.request.headers.get('Cookie'); if (c) h.set('Cookie', c);
  const r = await ovozPost({ ...ctx, request: new Request(new URL('/api/ombor-ovoz', ctx.request.url).toString(), { method: 'POST', headers: h, body: f }) } as Context);
  const j = await r.json().catch(() => null) as { ok?: boolean; text?: string; code?: string } | null;
  return j?.ok && j.text ? { matn: j.text } : fail(j?.code ?? 'VOICE_UNAVAILABLE', r.status >= 400 ? r.status : 502);
}

/** Shu omborning kirim/chiqim tarixidan noyob nomlar (20 soniya keshda; jadval/xato bo'lsa null — moslash o'tkazib yuboriladi). */
async function tarixOl(env: Env, kid: number, sid: number, tur: 'prixod' | 'chiqim'): Promise<TarixNomlari | null> {
  const yoz = await taklifYukla(env, kid, sid, tur).catch(() => null);
  return yoz ? tarixNomlari(yoz, tur) : null;
}

async function llmTahlil(env: Env, aktorId: number, kid: number, matn: string, bugun: string, ishora = ''): Promise<Buyruq | null> {
  const r = await aiHisobli(env, aktorId, kid, 'document_control', 'ombor_buyruq', {
    system: LLM_TIZIM_MATNI + ` Bugungi sana: ${bugun}.` + ishora, text: matn.slice(0, 1000), temperature: 0, maxOutputTokens: 500, workload: 'utility', reasoning: { effort: 'none' },
  });
  return buyruqTekshir(llmJsonOl(r.text));
}

/**
 * HAQIQIY NARX (Ta'minot nazorati): keyin kiritish, 1C/Excel, hujjat — hammasi bitta RPC t2_haqiqiy_narx_yoz_v1 orqali (docs/TAMINOT_NAZORAT.md, 0-bo'lim).
 * Shakl, QQS holati, ishonch, manba va ruxsatni baza tekshiradi; bu yerda faqat aktor, kompaniya, hajm chegarasi va QQS holati tanlangani.
 */
const PAKET_CHEGARA = 200;
async function narxPaket(env: Env, s: Sess, aid: number, b: Record<string, unknown>): Promise<Response> {
  const kid = butun(b.kompaniya_id); if (!kid) return fail('COMPANY_REQUIRED', 400);
  const q = b.qatorlar;
  if (!Array.isArray(q) || !q.length || q.length > PAKET_CHEGARA || !b.manba || typeof b.manba !== 'object' || Array.isArray(b.manba)) return ruxsat(s, kid, false) ?? fail('INVALID_INPUT', 400);
  const rad = ruxsat(s, kid, false) ?? (q.some((x) => (x as Record<string, unknown> | null)?.harakat_id != null) ? ruxsat(s, kid, true) : null); if (rad) return rad;
  if (typeof b.operation_id !== 'string' || !/^[0-9a-f]{8}(-[0-9a-f]{4}){3}-[0-9a-f]{12}$/i.test(b.operation_id)) return fail('OPERATION_ID_REQUIRED', 400);
  if (q.some((x) => !['nds_siz', 'nds_bilan', 'nomalum'].includes(String((x as Record<string, unknown> | null)?.nds_holati)))) return fail('NDS_REQUIRED', 400);
  const r = await rpc(env, 't2_haqiqiy_narx_yoz_v1', { p_actor_id: aid, p_kompaniya_id: kid, p_operation_id: b.operation_id, p_manba: b.manba, p_qatorlar: q });
  return r.status === 404 ? fail('MIGRATSIYA_YOQ', 501) : rpcNatija(r);
}

/** 1C moslashda tasdiqlangan nom juftlari (kompaniya darajasida). Ruxsat va shaklni baza ham tekshiradi. */
async function narxJuft(env: Env, s: Sess, aid: number, b: Record<string, unknown>, yozish: boolean): Promise<Response> {
  const kid = butun(b.kompaniya_id); if (!kid) return fail('COMPANY_REQUIRED', 400);
  const rad = ruxsat(s, kid, false) ?? (yozish ? ruxsat(s, kid, true) : null); if (rad) return rad;
  if (yozish) {
    if (!Array.isArray(b.juftlar) || !b.juftlar.length || b.juftlar.length > 500) return fail('INVALID_INPUT', 400);
    if (typeof b.operation_id !== 'string' || !/^[0-9a-f]{8}(-[0-9a-f]{4}){3}-[0-9a-f]{12}$/i.test(b.operation_id)) return fail('OPERATION_ID_REQUIRED', 400);
  }
  const r = yozish
    ? await rpc(env, 't2_narx_nom_juft_yoz_v1', { p_actor_id: aid, p_kompaniya_id: kid, p_operation_id: b.operation_id, p_juftlar: b.juftlar })
    : await rpc(env, 't2_narx_nom_juft_royxat_v1', { p_actor_id: aid, p_kompaniya_id: kid });
  return r.status === 404 ? fail('MIGRATSIYA_YOQ', 501) : rpcNatija(r);
}

/** Obyektdan obyektga ko'chirish (docs/BUX_1C_DAN_KUCHLI.md): bitta hujjat, chiqim + kirim jufti. Qoldiq, birlik, karantin va yopiq oyni baza tekshiradi. */
async function kochirish(env: Env, s: Sess, aid: number, b: Record<string, unknown>, amal: 'royxat' | 'yoz' | 'bekor'): Promise<Response> {
  const kid = butun(b.kompaniya_id); if (!kid) return fail('COMPANY_REQUIRED', 400);
  const rad = ruxsat(s, kid, amal !== 'royxat'); if (rad) return rad;
  const asosiy = { p_actor_id: aid, p_kompaniya_id: kid };
  let r: { status: number; data: Record<string, unknown> | null };
  if (amal === 'royxat') r = await rpc(env, 't2_sklad_kochirish_royxat_v1', { ...asosiy, p_limit: 50 });
  else if (amal === 'bekor') {
    const id = butun(b.kochirish_id); if (!id || typeof b.sabab !== 'string') return fail('INVALID_INPUT', 400);
    r = await rpc(env, 't2_sklad_kochirish_bekor_v1', { ...asosiy, p_kochirish_id: id, p_sabab: b.sabab.slice(0, 500) });
  } else {
    const beruvchi = butun(b.beruvchi_obyekt_id), qabul = butun(b.qabul_obyekt_id);
    if (!beruvchi || !qabul || typeof b.sabab !== 'string' || typeof b.sana !== 'string' || !/^\d{4}-\d{2}-\d{2}$/.test(b.sana)
      || !Array.isArray(b.qatorlar) || !b.qatorlar.length || b.qatorlar.length > 200) return fail('INVALID_INPUT', 400);
    if (typeof b.operation_id !== 'string' || !UUID.test(b.operation_id)) return fail('OPERATION_ID_REQUIRED', 400);
    r = await rpc(env, 't2_sklad_kochirish_yoz_v1', { ...asosiy, p_beruvchi_obyekt_id: beruvchi, p_qabul_obyekt_id: qabul, p_sana: b.sana, p_qatorlar: b.qatorlar, p_sabab: b.sabab.slice(0, 500), p_operation_id: b.operation_id });
  }
  return r.status === 404 ? fail('MIGRATSIYA_YOQ', 501) : rpcNatija(r);
}

/** Asbob va uskunalar (20270303161000): kimga berildi, kim qaytardi, hozir kimda. Shakl `_shared/ombor-asbob.ts` da, qoidalar (qoldiq, xodim, qiyoslash, storno) bazada. Pul yo'q. */
async function asbob(env: Env, baza: Record<string, unknown>, b: Record<string, unknown>, amal: AsbobAmal, lim: number, off: number): Promise<Response> {
  let r: { status: number; data: Record<string, unknown> | null };
  if (amal === 'asbob_yoz') {
    if (typeof b.operation_id !== 'string' || !UUID.test(b.operation_id)) return fail('OPERATION_ID_REQUIRED', 400);
    const y = asbobYozuv(b.harakat, b.yuk); if (!y) return fail('INVALID_INPUT', 400);
    r = await rpc(env, 't2_ombor_asbob_yoz_v1', { ...baza, p_amal: y.amal, p_yuk: y.yuk, p_operation_id: b.operation_id });
  } else if (amal === 'asbob_kimda') r = await rpc(env, 't2_ombor_asbob_kimda_v1', baza);
  else if (amal === 'asbob_tarix') {
    const id = butun(b.asbob_id), op = butun(b.operatsiya_id); if ((b.asbob_id != null && !id) || (b.operatsiya_id != null && !op)) return fail('INVALID_INPUT', 400);
    r = await rpc(env, 't2_ombor_asbob_tarix_v1', { ...baza, p_asbob_id: id, p_operatsiya_id: op, p_limit: lim, p_offset: off });
  } else r = await rpc(env, 't2_ombor_asbob_royxat_v1', { ...baza, p_filtr: asbobFiltr(b.filtr), p_limit: lim, p_offset: off });
  return r.status === 404 ? fail('MIGRATSIYA_YOQ', 501) : rpcNatija(r);
}

/** Bitta xodim qo'lidagi asboblar - kompaniya darajasida (ombor tanlanmaydi): HR kartasi va ishdan bo'shash tekshiruvi. Faqat o'qish. */
async function asbobKadr(env: Env, s: Sess, aid: number, b: Record<string, unknown>): Promise<Response> {
  const kid = butun(b.kompaniya_id); if (!kid) return fail('COMPANY_REQUIRED', 400);
  const rad = ruxsat(s, kid, false, ASBOB_SHAXS); if (rad) return rad;
  const kadr = butun(b.kadr_id); if (!kadr) return fail('INVALID_INPUT', 400);
  const r = await rpc(env, 't2_ombor_asbob_kadr_v1', { p_actor_id: aid, p_kompaniya_id: kid, p_kadr_id: kadr });
  return r.status === 404 ? fail('MIGRATSIYA_YOQ', 501) : rpcNatija(r);
}

export const onRequestPost: PagesFunction<Env> = async (ctx) => {
  const origin = ctx.request.headers.get('Origin');
  if (ctx.request.headers.get('Sec-Fetch-Site') === 'cross-site' || (origin && origin !== new URL(ctx.request.url).origin)) return fail('ORIGIN_INVALID', 403);
  const s = await aktor(ctx); if (s instanceof Response) return s;
  const tana = await tanaOl(ctx.request); if (tana instanceof Response) return tana;
  const { audio } = tana;
  let b = tana.b;
  let amal = String(b.amal ?? '');
  const aid = s.foydalanuvchi_id as number;
  // Jarvis vositasi: nom+args -> ichki amal. Ruxsat/aktor/kompaniya tekshiruvi quyida HAMMA amallar bilan bir xil yo'ldan o'tadi.
  if (amal === 'vosita') {
    const v = vositaSorov(b.nom, b.args);
    if ('xato' in v) return fail(v.xato, 400);
    b = { ...b, ...v.tana, amal: v.amal }; amal = v.amal;
  }

  if (amal === 'kontekst') {
    const idlar = (s.kompaniyalar ?? []).map((c) => c.kompaniya_id).filter((k) => !ruxsat(s, k, false));
    if (!idlar.length) return json({ ok: true, omborlar: [] });
    const q = await rest<{ id: number; kompaniya_id: number; nomi: string }>(ctx.env, `t2_sklad_mustaqil?kompaniya_id=in.(${idlar.join(',')})&holat=eq.faol&select=id,kompaniya_id,nomi&order=id`);
    if (!q) return fail('SERVER_XATO', 502);
    return json({ ok: true, omborlar: q.map((x) => ({ ...x, yozish: !ruxsat(s, x.kompaniya_id, true) })) });
  }

  // Narx paketi kompaniya darajasida (ombor tanlanmaydi): har kirimning ombori/kompaniyasi bazada tekshiriladi.
  if (amal === 'narx_paket') return narxPaket(ctx.env, s, aid, b);
  if (amal === 'narx_juft_royxat' || amal === 'narx_juft_yoz') return narxJuft(ctx.env, s, aid, b, amal === 'narx_juft_yoz');
  if (amal === 'kochirish_royxat' || amal === 'kochirish_yoz' || amal === 'kochirish_bekor') return kochirish(ctx.env, s, aid, b, amal.slice(10) as 'royxat' | 'yoz' | 'bekor');
  if (amal === 'asbob_kadr') return asbobKadr(ctx.env, s, aid, b);
  const kid = butun(b.kompaniya_id), sid = butun(b.sklad_id);
  if (!kid || !sid) return fail('COMPANY_REQUIRED', 400);
  const yozish = ['yoz', 'tuzat', 'alias', 'tahlil', 'tasdiq', 'narx_qoy', 'lugat_tahrir', 'qayd_yoz', 'zayavka_qaytar', 'zayavka_keldi', 'asbob_yoz'].includes(amal);
  if (!['qoldiq', 'royxat', 'tarix', 'eslatma', 'taklif', 'hisobot', 'eksport', 'eksport_reja', 'narx_qoy', 'joriy_narx', 'yoz', 'tuzat', 'alias', 'tahlil', 'tasdiq', 'lugat_royxat', 'lugat_tahrir', 'qayd_yoz', 'qayd_oxirgi', 'zayavka_qaytar', 'zayavka_keldi', ...ASBOB_AMALLAR].includes(amal)) return fail('AMAL_NOMALUM', 400);
  const rad = ruxsat(s, kid, false) ?? (yozish && amal !== 'tahlil' ? ruxsat(s, kid, true, amal === 'asbob_yoz' ? ASBOB_YOZADI : undefined) : null);
  if (rad) return rad;
  const baza = { p_actor_id: aid, p_kompaniya_id: kid, p_sklad_id: sid };
  const filtr = (v: unknown) => (v && typeof v === 'object' && !Array.isArray(v) ? Object.fromEntries(Object.entries(v as Record<string, unknown>).filter(([, x]) => typeof x === 'string' || x == null).map(([k, x]) => [k, x ?? ''])) : {});
  const lim = Number(b.limit ?? 50), off = Number(b.offset ?? 0);
  if (!Number.isInteger(lim) || lim < 1 || lim > 500 || !Number.isInteger(off) || off < 0 || off > 1_000_000) return fail('PAGINATION_INVALID', 400);

  const pul = pulKorinadi(s, kid);
  // Hisobot faylida narx va summa ustunlari bor: ekrandagi (narxsiz) hisobot ochiq qoladi.
  if (!pul && amal === 'eksport' && b.tur === 'hisobot') return fail('NARX_YOPIQ', 403);
  const bajar = async (): Promise<Response> => {
  switch (amal) {
    case 'qoldiq':
      if (typeof b.sana === 'string' && b.sana) return qoldiqSana(ctx.env, kid, sid, b.sana, filtr(b.filtr), lim, off);
      return rpcNatija(await rpc(ctx.env, 't2_ombor_qoldiq_v2', { ...baza, p_filtr: filtr(b.filtr), p_limit: lim, p_offset: off }));
    case 'joriy_narx': {
      // Prixod formasida material yonida «oxirgi ma'lum narx» (faqat o'qiydi; F1 t2_narx_joriy_v1 — manba/sana/QQS holati bilan). Noma'lum = narx:null (0 emas).
      const nom = String(b.nomi ?? '').trim().slice(0, 500); const bir = String(b.birligi ?? '').trim().slice(0, 100);
      if (!nom) return fail('INVALID_INPUT', 400);
      const sana = typeof b.sana === 'string' && /^\d{4}-\d{2}-\d{2}$/.test(b.sana) ? b.sana : null;
      const r = await rpc(ctx.env, 't2_narx_joriy_v1', { p_kompaniya_id: kid, p_kod: null, p_nom: nom, p_birlik: bir, ...(sana ? { p_sana: sana } : {}) });
      if (r.status === 404) return json({ ok: true, narx: null, yorliq: 'nomalum', migratsiya_yoq: true });   // F1 migratsiyasi hali qo'llanmagan — jim, narx noma'lum
      return rpcNatija(r);
    }
    case 'narx_qoy': {
      // Narxsiz yozilgan kirimga narx keyin qo'yiladi (asl yozuv o'zgarmaydi — append-only; narx alohida jadvalda).
      const hid = butun(b.harakat_id); const narx = Number(String(b.narx ?? '').replace(',', '.').replace(/\s/g, ''));
      if (!hid || !(narx > 0 && narx <= 1e12)) return fail('INVALID_INPUT', 400);
      const r = await rpc(ctx.env, 't2_ombor_narx_qoy_v1', { ...baza, p_harakat_id: hid, p_narx: narx });
      if (r.status === 404) return fail('MIGRATSIYA_YOQ', 501);
      taklifKeshTozala(kid, sid);
      return rpcNatija(r);
    }
    case 'lugat_royxat': {
      // Ombor lug'ati (kompaniyaning tasdiqlangan sinonimlari). Jadval hali qo'llanmagan bo'lsa (404) — 501.
      const r = await rpc(ctx.env, 't2_ombor_lugat_royxat_v1', { ...baza, p_tur: b.tur === 'material' || b.tur === 'kontragent' ? b.tur : null, p_limit: 1000 });
      return r.status === 404 ? fail('MIGRATSIYA_YOQ', 501) : rpcNatija(r);
    }
    case 'lugat_tahrir': {
      // qosh {tur, ibora, kanonik, birlik?} | nomla {id, kanonik} | birlashtir {ids[], kanonik} | ochir {id}. Ruxsat va audit RPC ichida.
      const la = String(b.lugat_amal ?? ''); const y = b.yuk && typeof b.yuk === 'object' && !Array.isArray(b.yuk) ? b.yuk as Record<string, unknown> : {};
      if (!['qosh', 'nomla', 'birlashtir', 'ochir'].includes(la)) return fail('REQUIRED_FIELD', 400);
      const tur = y.tur === 'kontragent' ? 'kontragent' : 'material';
      const yuk = la === 'qosh'
        ? { tur, ibora: String(y.ibora ?? '').slice(0, 200), ibora_kalit: lugatKalit(String(y.ibora ?? ''), tur).slice(0, 200), kanonik: String(y.kanonik ?? '').slice(0, 500), birlik: y.birlik ? String(y.birlik).slice(0, 40) : null }
        : { id: butun(y.id), ids: Array.isArray(y.ids) ? y.ids.map(butun).filter((x) => x != null).slice(0, 200) : undefined, kanonik: y.kanonik ? String(y.kanonik).slice(0, 500) : undefined };
      const r = await rpc(ctx.env, 't2_ombor_lugat_yoz_v1', { ...baza, p_amal: la, p_yuk: yuk });
      return r.status === 404 ? fail('MIGRATSIYA_YOQ', 501) : rpcNatija(r);
    }
    case 'taklif': return taklif(ctx, aid, kid, sid, b);
    case 'hisobot': return hisobotJavob(ctx.env, kid, sid, b, lim, off);
    case 'eksport_reja': return eksportReja(ctx.env, kid, sid, b);
    /* Sanoq hujjati va perasxod sababi (20270301170000): qoldiqqa ta'sir qilmaydi. */
    case 'zayavka_qaytar': case 'zayavka_keldi': {
      /* Kirim yozilgach zayavkaga tushadi, storno qilingach qaytadi; miqdor va bog'lanishni baza yozuvning o'zidan tekshiradi. */
      const r = await rpc(ctx.env, amal === 'zayavka_keldi' ? 't2_ombor_zayavka_keldi_v1' : 't2_ombor_zayavka_qaytar_v1', { ...baza, p_harakat_id: butun(b.harakat_id), p_zayavka_id: butun(b.zayavka_id) });
      return r.status === 404 ? fail('MIGRATSIYA_YOQ', 501) : rpcNatija(r);
    }
    case 'qayd_yoz': case 'qayd_oxirgi': {
      const umumiy = { ...baza, p_tur: String(b.tur ?? ''), p_obyekt_id: butun(b.obyekt_id) };
      const r = amal === 'qayd_oxirgi' ? await rpc(ctx.env, 't2_ombor_qayd_oxirgi_v1', umumiy)
        : await rpc(ctx.env, 't2_ombor_qayd_yoz_v1', { ...umumiy, p_sana: b.sana ? String(b.sana).slice(0, 10) : null, p_malumot: b.malumot && typeof b.malumot === 'object' && !Array.isArray(b.malumot) ? b.malumot : null, p_operation_id: b.operation_id });
      return r.status === 404 ? fail('MIGRATSIYA_YOQ', 501) : rpcNatija(r);
    }
    case 'asbob_yoz': case 'asbob_royxat': case 'asbob_kimda': case 'asbob_tarix': return asbob(ctx.env, baza, b, amal, lim, off);
    case 'royxat': return rpcNatija(await rpc(ctx.env, 't2_ombor_harakat_royxat_v1', { ...baza, p_filtr: filtr(b.filtr), p_limit: lim, p_offset: off }));
    case 'tarix': return rpcNatija(await rpc(ctx.env, 't2_ombor_tarix_v1', { ...baza, p_kalit: String(b.kalit ?? '').slice(0, 500), p_birlik: String(b.birlik ?? '').slice(0, 100), p_limit: lim, p_offset: off }));
    case 'eslatma': return eslatma(ctx, aid, kid, sid, b);
    case 'alias': {
      if (!UUID.test(String(b.operation_id ?? '')) || !Array.isArray(b.variantlar)) return fail('REQUIRED_FIELD', 400);
      return rpcNatija(await rpc(ctx.env, 't2_ombor_alias_tasdiq_v1', { ...baza, p_kanonik_nom: String(b.kanonik ?? '').slice(0, 500), p_variantlar: (b.variantlar as unknown[]).slice(0, 200).map((x) => String(x).slice(0, 500)), p_operation_id: b.operation_id }));
    }
    case 'yoz': { const r = await yozish_(ctx.env, baza, b); taklifKeshTozala(kid, sid); return rpcNatija(r); }
    case 'tuzat': {
      if (!UUID.test(String(b.operation_id ?? '')) || !butun(b.harakat_id)) return fail('REQUIRED_FIELD', 400);
      return rpcNatija(await rpc(ctx.env, 't2_ombor_tuzat_v1', { ...baza, p_harakat_id: butun(b.harakat_id), p_yangi: b.yangi && typeof b.yangi === 'object' ? b.yangi : null, p_sabab: String(b.sabab ?? '').slice(0, 500), p_operation_id: b.operation_id }));
    }
    case 'eksport': return eksport(ctx, s, kid, sid, b);
    case 'tahlil': return tahlil(ctx, s, kid, sid, b, audio);
    case 'tasdiq': return tasdiq(ctx, s, kid, sid, b);
    default: return fail('AMAL_NOMALUM', 400);
  }
  };
  const javob = await bajar();
  return pul ? javob : pulsizJavob(javob);
};

/**
 * Eslatma (autocomplete): shu omborning O'Z oldingi kirim/chiqim yozuvlaridan material nomi, birlik, oxirgi yetkazuvchi/qabul qiluvchi, narx.
 * Variant guruhi tasdig'i yo'q: omborchi bir marta kiritgan nom keyingi safar taklif bo'ladi, yangi nom o'zi qabul qilinadi.
 * Ruxsat: umumiy o'qish ruxsati (yuqorida); kompaniya+ombor serverda majburiy filtr (mijoz id yubormaydi — faqat sessiya).
 */
async function eslatma(ctx: Context, aid: number, kid: number, sid: number, b: Record<string, unknown>): Promise<Response> {
  const q = typeof b.q === 'string' ? b.q.slice(0, 120) : '';
  const lim = Math.min(20, Math.max(1, Number(b.limit ?? 8) || 8));
  const manba = ESLATMA_MANBALARI.join(',');
  const qator = await rest<EslatmaYozuv>(ctx.env, `t2_sklad_harakat?kompaniya_id=eq.${kid}&c11_sklad_id=eq.${sid}&holat=eq.faol&manba=in.(${manba})&nomi=not.is.null&select=id,nomi,birligi,sana,operatsiya,postavshik,qabul_qiluvchi,narx&order=id.desc&limit=1000`);
  if (!qator) return fail('SERVER_XATO', 502);
  const takliflar = eslatmaYigish(qator, q, lim);
  // Oxirgi 1000 yozuvdan tashqaridagi eski materiallar: o'sha ombor tarixidan (guruhlanmagan nom bilan) to'ldiriladi.
  if (q.trim().length >= 2 && takliflar.length < lim) {
    const r = await rpc<{ ok?: boolean; qatorlar?: { nomi: string; birligi: string; harakatlar?: number; oxirgi_sana?: string | null }[] }>(ctx.env, 't2_ombor_qoldiq_v2',
      { p_actor_id: aid, p_kompaniya_id: kid, p_sklad_id: sid, p_filtr: { qidir: q, musbat: '0' }, p_limit: 6, p_offset: 0 });
    const bor = new Set(takliflar.map((t) => nomKaliti(t.nomi) + '|' + birlikKaliti(t.birligi)));
    for (const g of r.data?.ok ? (r.data.qatorlar ?? []) : []) {
      const k = nomKaliti(g.nomi) + '|' + birlikKaliti(g.birligi);
      if (bor.has(k) || takliflar.length >= lim) continue;
      bor.add(k);
      takliflar.push({ nomi: g.nomi, birligi: g.birligi, soni: Number(g.harakatlar ?? 1) || 1, oxirgi_sana: g.oxirgi_sana ?? null, postavshik: null, qabul_qiluvchi: null, narx: null });
    }
  }
  return json({ ok: true, takliflar });
}

async function yozish_(env: Env, baza: Record<string, unknown>, b: Record<string, unknown>) {
  const op = String(b.operation_id ?? '');
  if (!UUID.test(op)) return { status: 400, data: { ok: false, code: 'OPERATION_ID_REQUIRED' } as Record<string, unknown> };
  const umumiy = { ...baza, p_nomi: String(b.nomi ?? '').slice(0, 500), p_birligi: String(b.birligi ?? '').slice(0, 100), p_miqdor: String(b.miqdor ?? ''), p_sana: b.sana ? String(b.sana).slice(0, 10) : null, p_operation_id: op };
  if (b.operatsiya === 'prixod') {
    const prixod = { ...umumiy, p_postavshik: b.kontragent ? String(b.kontragent).slice(0, 500) : null, p_tur: b.tur ? String(b.tur).slice(0, 200) : null, p_izoh: b.izoh ? String(b.izoh).slice(0, 1000) : null, p_sf: b.sf ? String(b.sf).slice(0, 200) : null };
    const narxKir = b.narx == null || b.narx === '' ? null : Number(String(b.narx).replace(',', '.').replace(/\s/g, ''));
    const yaroqli = (x: number | null): x is number => x != null && Number.isFinite(x) && x > 0 && x <= 1e12;
    if (narxKir != null && !yaroqli(narxKir)) return { status: 400, data: { ok: false, code: 'INVALID_INPUT' } as Record<string, unknown> };
    if (narxKir != null) {
      // QQS holati: aniq `nds_holati` (forma) yoki eski `narx_rejim` (Jarvis/matn). Forma yo'lida QQS bu yerda HISOBLANMAYDI:
      //   nds_siz — narx QQS siz; nds_bilan — narx = QQS siz qiymat (foydalanuvchi bergan), narx_xom = QQS bilan xom qiymat (ikkalasi majburiy); nomalum — QQS holati noma'lum.
      // Eski yo'l (narx_rejim='bilan'): yagona QQS stavkasi (narxSizga) bilan keltiriladi, xom = kiritilgan qiymat (preview ko'rsatadi va so'raydi).
      const ndsAniq = b.nds_holati === 'nds_siz' || b.nds_holati === 'nds_bilan' || b.nds_holati === 'nomalum' ? b.nds_holati : null;
      let narx: number = narxKir; let nds: 'nds_siz' | 'nds_bilan' | 'nomalum' = 'nds_siz'; let xom: number | null = null;
      // Hisoblangan QQS siz qiymat (matn/Jarvis yo'li) kuzatilgan narx emas -> ishonch 'taxminiy' (F1 dagi eng past qiymat).
      let ishonch: 'kuzatilgan' | 'taxminiy' = b.narx_hisoblangan === true ? 'taxminiy' : 'kuzatilgan';
      if (ndsAniq) {
        nds = ndsAniq;
        if (nds === 'nds_bilan') {
          xom = b.narx_xom == null || b.narx_xom === '' ? null : Number(String(b.narx_xom).replace(',', '.').replace(/\s/g, ''));
          if (!yaroqli(xom) || xom < narx) return { status: 400, data: { ok: false, code: 'NARX_XOM_REQUIRED' } as Record<string, unknown> };
        }
      } else if (narxRejimTekshir(b.narx_rejim) === 'bilan') {
        const siz = narxSizga(narxKir, 'bilan');
        if (!yaroqli(siz)) return { status: 400, data: { ok: false, code: 'INVALID_INPUT' } as Record<string, unknown> };
        narx = siz; nds = 'nds_bilan'; xom = narxKir; ishonch = 'taxminiy';
      }
      if (ishonch === 'taxminiy' && nds !== 'nds_bilan') return { status: 400, data: { ok: false, code: 'INVALID_INPUT' } as Record<string, unknown> };
      // t2_ombor_prixod_v3 (20270201000200): prixod + haqiqiy xarid kuzatuvi BIR tranzaksiyada. Qo'llanmagan (404) bo'lsa — v2 (narxli, kuzatuvsiz; faqat QQS holati ma'lum bo'lsa),
      // u ham yo'q bo'lsa v1 (narxsiz) — javobda `narx_saqlanmadi`.
      const r3 = await rpc<Record<string, unknown>>(env, 't2_ombor_prixod_v3', { ...prixod, p_narx: narx, p_nds_holati: nds, p_narx_xom: xom, p_ishonch: ishonch });
      if (r3.status !== 404) return r3;
      if (nds !== 'nomalum') {
        const r2 = await rpc<Record<string, unknown>>(env, 't2_ombor_prixod_v2', { ...prixod, p_narx: narx });
        if (r2.status !== 404) return r2;
      }
      const r1 = await rpc<Record<string, unknown>>(env, 't2_ombor_prixod_v1', prixod);
      return r1.data && r1.status < 400 && (r1.data as { ok?: boolean }).ok !== false ? { ...r1, data: { ...r1.data, narx_saqlanmadi: true } } : r1;
    }
    return rpc(env, 't2_ombor_prixod_v1', prixod);
  }
  if (b.operatsiya === 'chiqim') return rpc(env, 't2_ombor_chiqim_v1', { ...umumiy, p_qabul_qiluvchi: b.kontragent ? String(b.kontragent).slice(0, 500) : null, p_qabul_turi: b.qabul_turi ? String(b.qabul_turi).slice(0, 100) : null, p_obyekt_id: butun(b.obyekt_id), p_izoh: b.izoh ? String(b.izoh).slice(0, 1000) : null, p_manfiy_ruxsat: false });
  return { status: 400, data: { ok: false, code: 'OPERATSIYA_NOMALUM' } as Record<string, unknown> };
}

async function tahlil(ctx: Context, s: Sess, kid: number, sid: number, b: Record<string, unknown>, audio: Blob | null): Promise<Response> {
  const aid = s.foydalanuvchi_id as number; const env = ctx.env;
  let matn = typeof b.matn === 'string' ? b.matn.trim().slice(0, 1000) : '';
  let manba: 'matn' | 'ovoz' | 'forma' = 'matn';
  let buyruq: Buyruq | null = null; let llmIshlatildi = false; let aiXabar: string | null = null;
  let qisman: Qisman | null = null;
  const bugun = new Date(Date.now() + 5 * 3600_000).toISOString().slice(0, 10);
  const javobTil = b.javob_til === 'ru' ? 'ru' : null; // aniqlovchi savol matni tili (mijoz yuboradi; sukut — o'zbek lotin)
  const tanlov = b.tanlov && typeof b.tanlov === 'object' ? b.tanlov as { nomi?: unknown; birligi?: unknown; amal?: unknown; kontragent?: unknown; yangi?: unknown; kontragent_yangi?: unknown; obyekt?: unknown } : null;
  const tanlovYangi = tanlov?.yangi === true; // «Yangi: …» tugmasi bosildi: faqat shundan keyin yangi element (tasdiqdan so'ng yoziladi)
  const tanlovObyekt = typeof tanlov?.obyekt === 'string' && tanlov.obyekt.trim() ? tanlov.obyekt.trim().slice(0, 80) : null;
  // Aniqlovchi savolga javob (mijoz tugma bosdi): yo'nalish yoki yetkazuvchi tanlovi shu so'rovda qo'llanadi.
  const tanlovAmal = tanlov?.amal === 'prixod' || tanlov?.amal === 'chiqim' ? tanlov.amal : null;
  const tanlovKontragent = typeof tanlov?.kontragent === 'string' && tanlov.kontragent.trim() ? tanlov.kontragent.trim().slice(0, 200) : null;

  if (b.buyruq && typeof b.buyruq === 'object') { buyruq = buyruqTekshir(b.buyruq); manba = 'forma'; if (!buyruq) return fail('BUYRUQ_NOTOGRI', 400); }
  else {
    if (audio) { const t = await matnOl(ctx, audio, kid, String(b.til ?? 'auto')); if (t instanceof Response) return t; matn = t.matn.slice(0, 1000); manba = 'ovoz'; }
    if (!matn) return fail('MATN_YOQ', 400);
    // Manfiy miqdor tahlil va AI dan OLDIN rad etiladi: deterministik tahlil minusni tashlab yuborardi, AI esa token so'rardi.
    if (/(^|\s)[-−]\d/.test(matn)) return json({ ok: false, code: 'MIQDOR_MANFIY', xabar: 'Miqdor musbat bo‘lishi kerak.', matn }, 400);
    // 1) deterministik (bepul) tahlil; 2) aniq bo'lmasa LLM (ombor tarixidan ishora bilan); 3) hali ham noaniq bo'lsa — bitta aniqlovchi savol.
    const o = oddiyTahlil(matn);
    buyruq = o.buyruq; qisman = o.qisman ?? null;
    // Ekranda tanlangan «Kirim/Chiqim»: faqat matnda yo'nalish aytilmagan bo'lsa ishlatiladi (aytilgan so'z ustun).
    const sukut = b.sukut_amal === 'prixod' || b.sukut_amal === 'chiqim' ? b.sukut_amal : null;
    const sukutdan = !!(sukut && !buyruq && qisman && !qisman.yonalish);
    if (sukutdan) { qisman = { ...qisman!, yonalish: sukut! }; buyruq = qismanBuyruq(qisman, sukut!); }
    if (qisman && tanlovAmal && (!buyruq || buyruq.amal === 'prixod' || buyruq.amal === 'chiqim')) buyruq = qismanBuyruq(qisman, tanlovAmal);
    const aniq = o.ishonch === 'yuqori' || (sukutdan && !!buyruq?.nomi && !!buyruq.miqdor && !qisman?.miqdorSozdan) || (tanlovAmal != null && !!buyruq?.nomi && !!buyruq.miqdor);
    if (!buyruq || !aniq) {
      try {
        const tn = await tarixOl(env, kid, sid, 'prixod');
        const l = await llmTahlil(env, aid, kid, matn, bugun, (tn ? llmIshora(tn.materiallar, tn.kontragentlar) : '') + (sukut ? ` Ekranda tanlangan amal: ${sukut}. Matnda yo'nalish aytilmagan bo'lsa shuni ol.` : ''));
        llmIshlatildi = true;
        if (l) buyruq = buyruqBirlashtir(tanlovAmal && (l.amal === 'prixod' || l.amal === 'chiqim') ? { ...l, amal: tanlovAmal } : l, qisman);
      } catch (e) {
        if ((e as object) instanceof AiByudjetXatosi) { if (!buyruq && !qisman) return json({ ok: false, code: (e as AiByudjetXatosi).kod, xabar: (e as AiByudjetXatosi).xabar, matn }, 402); aiXabar = (e as AiByudjetXatosi).xabar; }
        else if (!buyruq && !qisman) return fail('AI_UNAVAILABLE', 503, { matn });
      }
    }
  }
  if (!buyruq) {
    // «Tushunmadim» o'rniga: tushunilgan qismni ko'rsatib, BITTA qisqa savol (+ takliflar).
    const tn = qisman && !qisman.nomi ? await tarixOl(env, kid, sid, qisman.yonalish === 'chiqim' ? 'chiqim' : 'prixod') : null;
    const sv = savolYasa(qisman, { materiallar: tn?.materiallar, til: javobTil });
    await audit(env, kid, sid, 'ombor_buyruq_tahlil', aid, `manba=${manba}; amal=savol; llm=${llmIshlatildi}; kod=${sv?.kod ?? '-'}; uzunlik=${matn.length}; xesh=${matn ? await xesh(matn) : '-'}`);
    return json({ ok: true, holat: qisman ? 'savol' : 'tushunilmadi', matn, llm: llmIshlatildi, savol: sv?.savol ?? null, variantlar: sv?.variantlar ?? [], ...(aiXabar ? { ai_xabar: aiXabar } : {}) });
  }
  await audit(env, kid, sid, 'ombor_buyruq_tahlil', aid, `manba=${manba}; amal=${buyruq.amal}; llm=${llmIshlatildi}; uzunlik=${matn.length}; xesh=${matn ? await xesh(matn) : '-'}`);

  const javob: Record<string, unknown> = { ok: true, manba, matn: manba === 'forma' ? undefined : matn, buyruq, llm: llmIshlatildi, ...(aiXabar ? { ai_xabar: aiXabar } : {}) };

  if (buyruq.amal === 'hisobot') {
    const h = await hisobotTayyor(env, kid, sid, { davr: buyruq.davr, qidir: buyruq.nomi, kontragent: buyruq.kontragent, obyekt: buyruq.obyekt, operatsiya: buyruq.operatsiya }, bugun);
    if (h instanceof Response) return h;
    return json({ ...javob, holat: 'hisobot', hisobot: { davr: h.davr, jami: h.hisobot.jami, chetlatilgan: h.hisobot.chetlatilgan, qator_soni: h.hisobot.qatorlar.length, qatorlar: h.hisobot.qatorlar.slice(0, 15) } });
  }

  if (buyruq.amal === 'qoldiq' && (!buyruq.nomi || (buyruq.sana && buyruq.sana < bugun))) {
    // «bugungi qoldiq» (nom yo'q) yoki o'tgan sanadagi ostatka: ro'yxat (sana bo'lsa — shu sana oxirigacha hisoblanadi).
    const r = buyruq.sana && buyruq.sana < bugun
      ? await qoldiqSanaRoyxat(env, kid, sid, buyruq.sana, buyruq.nomi, 15)
      : await qoldiqHozirRoyxat(env, aid, kid, sid, buyruq.nomi, 15);
    if (!r) return fail('SERVER_XATO', 502);
    return json({ ...javob, holat: 'javob', sana: buyruq.sana && buyruq.sana < bugun ? buyruq.sana : bugun, nomzodlar: r.nomzodlar, jami: r.jami });
  }

  if (buyruq.amal === 'qoldiq' || buyruq.amal === 'tarix') {
    if (!buyruq.nomi) return json({ ...javob, holat: 'nom_kerak' });
    const m = await moslash(env, aid, kid, sid, buyruq.nomi, buyruq.birlik);
    if (m.xato) return fail('SERVER_XATO', 502);
    if (buyruq.amal === 'tarix' && m.tanlangan) {
      const t = await rpc(env, 't2_ombor_tarix_v1', { p_actor_id: aid, p_kompaniya_id: kid, p_sklad_id: sid, p_kalit: m.tanlangan.kalit, p_birlik: m.tanlangan.birligi, p_limit: 10, p_offset: 0 });
      return json({ ...javob, holat: 'javob', material: m.tanlangan, tarix: t.data });
    }
    return json({ ...javob, holat: 'javob', nomzodlar: m.nomzodlar, material: m.tanlangan });
  }

  if (buyruq.amal === 'tuzat' || buyruq.amal === 'bekor') {
    let hid = buyruq.harakat_id;
    if (!hid) {
      const r = await rpc<{ ok?: boolean; qatorlar?: Record<string, unknown>[] }>(env, 't2_ombor_harakat_royxat_v1', { p_actor_id: aid, p_kompaniya_id: kid, p_sklad_id: sid, p_filtr: buyruq.nomi ? { qidir: buyruq.nomi } : {}, p_limit: 5, p_offset: 0 });
      return json({ ...javob, holat: 'yozuv_tanlang', izoh: 'Tuzatish uchun aniq yozuvni tanlang (harakat_id).', nomzodlar_yozuv: r.data?.qatorlar ?? [] });
    }
    const q = await rest<Record<string, unknown>>(env, `t2_sklad_harakat?id=eq.${hid}&kompaniya_id=eq.${kid}&c11_sklad_id=eq.${sid}&holat=eq.faol&select=id,sana,operatsiya,nomi,birligi,obyomi,postavshik,qabul_qiluvchi,manba&limit=1`);
    const orig = q?.[0]; if (!orig) return json({ ...javob, holat: 'yozuv_topilmadi' });
    const yangi = buyruq.amal === 'bekor' ? null : (buyruq.yangi ?? (buyruq.miqdor ? { miqdor: buyruq.miqdor } : null));
    if (buyruq.amal === 'tuzat' && !yangi) return json({ ...javob, holat: 'yangi_qiymat_kerak', asl: orig });
    const op = crypto.randomUUID();
    const preview = { amal: buyruq.amal, harakat_id: hid, asl: orig, yangi, sabab: buyruq.izoh ?? (buyruq.amal === 'bekor' ? 'omborchi buyrug\'i bilan bekor' : 'omborchi buyrug\'i bilan tuzatish') };
    return json({ ...javob, holat: 'tasdiq_kerak', preview, token: await tokenYarat(env.SESSIYA_KALIT, { a: aid, k: kid, s: sid, op, p: { tur: 'tuzat', ...preview } }) });
  }

  // prixod / chiqim
  const tur: 'prixod' | 'chiqim' = buyruq.amal === 'prixod' ? 'prixod' : 'chiqim';
  if (!buyruq.nomi && typeof tanlov?.nomi === 'string' && tanlov.nomi.trim()) buyruq = { ...buyruq, nomi: tanlov.nomi.trim().slice(0, 500) };
  let kontragentIbora = buyruq.kontragent; // foydalanuvchi aytgan ibora (tanlov bilan almashtirilishidan oldin) — lug'atga o'rganish uchun
  if (tanlovKontragent) buyruq = { ...buyruq, kontragent: tanlovKontragent };
  if (tanlovObyekt) buyruq = { ...buyruq, obyekt: tanlovObyekt };
  const tn = await tarixOl(env, kid, sid, tur);
  if (!buyruq.nomi || !buyruq.miqdor) {
    const sv = savolYasa({ yonalish: tur, taxmin: null, nomi: buyruq.nomi, miqdor: buyruq.miqdor, kontragent: buyruq.kontragent }, { materiallar: tn?.materiallar, til: javobTil });
    return json({ ...javob, holat: 'toldirish_kerak', yetishmaydi: [!buyruq.nomi && 'nomi', !buyruq.miqdor && 'miqdor'].filter(Boolean), savol: sv?.savol ?? null, variantlar: sv?.variantlar ?? [] });
  }
  let nomiB: string = buyruq.nomi; let miqdorB: number = buyruq.miqdor;
  const tarixEslatma: string[] = [...(qisman?.eslatmalar ?? [])];
  const ru = javobTil === 'ru';
  // OMBOR LUG'ATI (yagona tushunish yadrosi): material/yetkazuvchini AVVAL kompaniyaning O'Z lug'atidan topamiz — sinonim → tarix (kirim+chiqim) → kontragentlar → smeta katalogi.
  // Aniq va yakka — o'zi tanlanadi; noaniq — 3–5 mavjud variant tugmasi + «Yangi»; hech narsa mos kelmasa — yangi element (FAQAT tasdiqdan keyin yoziladi, yangi_element bayrog'i bilan).
  // Tasdiqlangan moslik (ibora → mavjud nom) tasdiq tokeni ichida saqlanadi va tasdiqdan keyin lug'atga yoziladi (keyingi safar darhol hal bo'ladi).
  const [yp, yc] = await Promise.all([taklifYukla(env, kid, sid, 'prixod').catch(() => null), taklifYukla(env, kid, sid, 'chiqim').catch(() => null)]);
  const lg = await lugatYukla(env, kid, [...(yp ?? []), ...(yc ?? [])], tur);
  const oyrenish: OyrenishYozuv[] = []; let yangiKontragent = false; let lugatTanlandi = false;
  // Ko'p so'zli yetkazuvchi («Hamkor Qurilishdan»): oddiy tahlil faqat oxirgi so'zni oladi — nomning oxiridagi so'zlar lug'at/belgi bo'yicha yetkazuvchiga qaytariladi.
  if (kontragentIbora && !tanlovKontragent) {
    const aj = kontragentAjrat(nomiB, kontragentIbora, lg.kontragentlar, lg.sinonimlar);
    if (aj.sabab && aj.nomi) { nomiB = aj.nomi; kontragentIbora = aj.kontragent; buyruq = { ...buyruq, nomi: aj.nomi, kontragent: aj.kontragent }; }
  }
  if (!tanlov?.nomi) lg.materiallar = nomzodYigish([...lg.materiallar, ...await katalogNomzodlari(env, kid, nomiB).catch(() => [])], 'material');
  if (kontragentIbora && buyruq.kontragent) {
    if (tanlovKontragent) {
      if (tanlov?.kontragent_yangi === true) yangiKontragent = true;
      else { const o = oyrenishYozuvi('kontragent', kontragentIbora, tanlovKontragent); if (o) oyrenish.push(o); }
    } else {
      const km = lugatMosla({ nomi: kontragentIbora }, lg.kontragentlar, lg.sinonimlar, 'kontragent');
      if (km.holat === 'avto' && km.tanlangan) {
        buyruq = { ...buyruq, kontragent: km.tanlangan.nomi };
        const o = oyrenishYozuvi('kontragent', kontragentIbora, km.tanlangan.nomi); if (o) oyrenish.push(o);
      } else if (km.holat === 'tanlash') return json({ ...javob, holat: 'savol', ...lugatSavol('kontragent', kontragentIbora, km, ru) });
      else yangiKontragent = true;
    }
  }
  if (tanlov?.nomi) {
    if (!tanlovYangi) {
      lugatTanlandi = true;
      const o = oyrenishYozuvi('material', nomiB, String(tanlov.nomi), typeof tanlov.birligi === 'string' ? tanlov.birligi : null); if (o) oyrenish.push(o);
    }
  } else {
    const mr = lugatMosla({ nomi: nomiB, birlik: buyruq.birlik }, lg.materiallar, lg.sinonimlar, 'material');
    if (mr.holat === 'avto' && mr.tanlangan) {
      const t = mr.tanlangan; lugatTanlandi = true;
      if (t.nomi !== nomiB) tarixEslatma.push(`«${nomiB}» lug'atdagi «${t.nomi}» deb olindi.`);
      const o = oyrenishYozuvi('material', nomiB, t.nomi, t.birligi); if (o) oyrenish.push(o);
      if (t.aylantirish && buyruq.birlik) {
        miqdorB = Math.round(miqdorB * t.aylantirish.koef * 10000) / 10000;
        tarixEslatma.push(`${buyruq.miqdor} ${t.aylantirish.dan} = ${miqdorB} ${t.aylantirish.ga} (ma'lum aylantirish; tasdiqlashdan oldin tekshiring).`);
        buyruq = { ...buyruq, nomi: t.nomi, miqdor: miqdorB, birlik: t.aylantirish.ga };
      } else buyruq = { ...buyruq, nomi: t.nomi, birlik: buyruq.birlik && t.birligi && birlikLugat(buyruq.birlik) === birlikLugat(t.birligi) ? t.birligi : buyruq.birlik ?? t.birligi ?? null }; // bir oiladagi birlik — lug'atdagi yozilishi
      nomiB = t.nomi;
    } else if (mr.holat === 'tanlash') return json({ ...javob, holat: 'savol', ...lugatSavol('material', nomiB, mr, ru) });
  }
  const m = tanlov?.nomi && !tanlovYangi ? { xato: false as const, nomzodlar: [] as Nomzod[], holat: 'tanlandi' as const, tanlangan: { nomi: String(tanlov.nomi), birligi: String(tanlov.birligi ?? buyruq.birlik ?? ''), qoldiq: NaN, ball: 1, kalit: '', variantlar_soni: 0 } as Nomzod }
    : await moslash(env, aid, kid, sid, nomiB, buyruq.birlik);
  if (m.xato) return fail('SERVER_XATO', 502);
  const ogohlantirish: string[] = [...tarixEslatma];
  // Lug'at bosqichi (yuqorida) noaniqlikni tugmalar bilan hal qildi. Bu yerda: ostatka bo'yicha aniq moslik; chiqimda eng yaqini (faqat mavjud materialdan).
  // «Yangi» tanlangan bo'lsa (tanlov.yangi) ostatkadagi moslik e'tiborsiz — yangi element sifatida (tasdiqdan keyin) yoziladi.
  const tl: Nomzod | null = tanlovYangi ? null : m.tanlangan ?? (m.holat === 'tanlash' && buyruq.amal === 'chiqim' ? m.nomzodlar[0] ?? null : null);
  if (!m.tanlangan && tl) ogohlantirish.push(`O'xshash materiallar bor: «${tl.nomi}» olindi. Boshqa bo'lsa, nomni o'zgartiring.`);
  let yangiMaterial = false;
  let nom = tl?.nomi ?? null; let birl = buyruq.birlik ?? tl?.birligi ?? null;
  if (!tl) {
    if (buyruq.amal === 'chiqim') return json({ ...javob, holat: 'material_topilmadi', nomzodlar: m.nomzodlar });
    nom = nomiB;
    if (!lugatTanlandi) { yangiMaterial = true; ogohlantirish.push('Lug\'atda bunday material topilmadi — yangi material sifatida yoziladi (tasdiqlasangiz lug\'atga qo\'shiladi).'); }
  } else if (tl.birligi && buyruq.birlik && birlikKaliti(buyruq.birlik) !== birlikKaliti(tl.birligi)) {
    ogohlantirish.push(`Birlik farq qiladi: aytildi «${buyruq.birlik}», ombordagi material «${tl.birligi}». Ombordagi birlik ishlatiladi.`);
    birl = tl.birligi;
  }
  if (!birl) return json({ ...javob, holat: 'toldirish_kerak', yetishmaydi: ['birlik'] });
  const hozirgi = tl && Number.isFinite(tl.qoldiq) ? tl.qoldiq : null;
  const keyin = hozirgi == null ? null : buyruq.amal === 'prixod' ? hozirgi + miqdorB : hozirgi - miqdorB;
  if (buyruq.amal === 'chiqim' && keyin != null && keyin < 0) return json({ ...javob, holat: 'qoldiq_yetmaydi', material: tl, hozirgi_qoldiq: hozirgi, sorlagan: miqdorB });
  let obyektId: number | null = null;
  if (buyruq.obyekt) {
    const ob = await obyektTop(env, kid, buyruq.obyekt);
    if (ob.length === 1) obyektId = ob[0].id; else if (ob.length > 1) return json({ ...javob, holat: 'obyekt_tanlang', nomzodlar_obyekt: ob, savol: ru ? 'Какой объект?' : 'Qaysi obyekt?', variantlar: ob.map((o) => ({ yorliq: o.nom, tanlov: { obyekt: o.nom } })) }); else ogohlantirish.push(`Obyekt topilmadi: «${buyruq.obyekt}». Obyektsiz yoziladi.`);
  }
  if (buyruq.amal === 'chiqim' && !buyruq.kontragent) ogohlantirish.push('Kimga berilgani aytilmadi (qabul qiluvchi bo\'sh qoladi).');
  if (buyruq.sana && buyruq.sana > bugun) return json({ ...javob, holat: 'sana_kelajakda' });
  const op = crypto.randomUUID();
  // Narx ixtiyoriy: yozilmagan kirimda bir marta yumshoq so'raladi (`narx_sorov`), saqlashni hech qachon to'smaydi; keyin narx qo'yish mumkin (narx_qoy).
  const narxSorov = buyruq.amal === 'prixod' && buyruq.narx == null;
  if (narxSorov) ogohlantirish.push('Narxi ma’lummi? (o‘tkazib yuborish mumkin)');
  // Narx QQS bilan/siz: matnda aytilgan yoki mijozning eslab qolgan tanlovi (narx_rejim) bo'lmasa — «bilan» deb olinadi va BIR MARTA so'raladi.
  const rejimAniq = buyruq.narx_rejim != null || narxRejimTekshir(b.narx_rejim) != null;
  const narxRejim = buyruq.narx_rejim ?? narxRejimTekshir(b.narx_rejim) ?? 'bilan';
  const narxSiz = buyruq.amal === 'prixod' ? narxSizga(buyruq.narx, narxRejim) : null;
  const narxRejimSorov = narxSiz != null && !rejimAniq;
  if (narxRejimSorov) ogohlantirish.push('Narx QQS bilan deb olindi. QQS siz bo‘lsa, «QQS siz» deb qayta ayting yoki tanlang.');
  if (yangiKontragent && buyruq.kontragent) ogohlantirish.push(`Yangi ${buyruq.amal === 'prixod' ? 'yetkazuvchi' : 'qabul qiluvchi'}: «${buyruq.kontragent}» (lug'atda yo'q) — tasdiqlasangiz shunday yoziladi.`);
  // Oxirgi kirim narxi — FAQAT tarixdagi yozuvdan (QQS siz); yo'q bo'lsa null. Yozilmaydi: foydalanuvchi o'zi kiritadi yoki shu narxni tanlaydi.
  const narxTaklif = buyruq.amal === 'prixod' && buyruq.narx == null && nom ? oxirgiNarx(lg.materiallar, nom) : null;
  const preview = { yangi_element: yangiMaterial || yangiKontragent, yangi_kontragent: yangiKontragent, narx_taklif: narxTaklif, narx_sorov: narxSorov, narx_rejim: narxSiz != null ? narxRejim : null, narx_rejim_sorov: narxRejimSorov, narx_kiritilgan: narxSiz != null ? buyruq.narx : null, narx_bilan: narxBilanga(narxSiz), tur: buyruq.amal, nomi: nom, birligi: birl, miqdor: miqdorB, narx: narxSiz, sana: buyruq.sana ?? bugun, kontragent: buyruq.kontragent, obyekt_id: obyektId, obyekt: buyruq.obyekt, izoh: buyruq.izoh, yangi_material: yangiMaterial, qoldiq_hozir: hozirgi, qoldiq_keyin: keyin, ogohlantirish };
  return json({ ...javob, holat: 'tasdiq_kerak', preview, nomzodlar: m.nomzodlar, token: await tokenYarat(env.SESSIYA_KALIT, { a: aid, k: kid, s: sid, op, p: { ...preview, oyrenish } }) });
}

async function tasdiq(ctx: Context, s: Sess, kid: number, sid: number, b: Record<string, unknown>): Promise<Response> {
  const aid = s.foydalanuvchi_id as number; const env = ctx.env;
  const y = await tokenTekshir(env.SESSIYA_KALIT, String(b.token ?? ''));
  if (y === 'muddati') return fail('TOKEN_MUDDATI_OTGAN', 410);
  if (!y || y.a !== aid || y.k !== kid || y.s !== sid) return fail('TOKEN_YAROQSIZ', 403);
  const p = y.p as Record<string, unknown>;
  let r: { status: number; data: Record<string, unknown> | null };
  if (p.tur === 'tuzat') {
    r = await rpc(env, 't2_ombor_tuzat_v1', { p_actor_id: aid, p_kompaniya_id: kid, p_sklad_id: sid, p_harakat_id: p.harakat_id, p_yangi: p.yangi ?? null, p_sabab: String(p.sabab ?? 'omborchi buyrug\'i'), p_operation_id: y.op });
  } else if (p.tur === 'prixod' || p.tur === 'chiqim') {
    r = await yozish_(env, { p_actor_id: aid, p_kompaniya_id: kid, p_sklad_id: sid }, { operatsiya: p.tur, nomi: p.nomi, birligi: p.birligi, miqdor: p.miqdor, sana: p.sana, kontragent: p.kontragent, obyekt_id: p.obyekt_id, izoh: p.izoh, ...(p.narx_rejim === 'bilan' && p.narx != null && p.narx_kiritilgan != null ? { narx: p.narx, nds_holati: 'nds_bilan', narx_xom: p.narx_kiritilgan, narx_hisoblangan: true } : { narx: p.narx }), operation_id: y.op });
  } else return fail('TOKEN_YAROQSIZ', 403);
  taklifKeshTozala(kid, sid);
  // O'rganish: yozuv muvaffaqiyatli bo'lgandagina, tasdiqlangan moslik (ibora → mavjud nom) kompaniya lug'atiga (best-effort; token ichidagi ma'lumot HMAC bilan himoyalangan).
  if ((p.tur === 'prixod' || p.tur === 'chiqim') && r.status < 400 && (r.data as { ok?: boolean } | null)?.ok === true && Array.isArray(p.oyrenish) && p.oyrenish.length) {
    await oyrenishSaqla((nom, yuk) => rpc(env, nom, yuk), { p_actor_id: aid, p_kompaniya_id: kid, p_sklad_id: sid }, p.oyrenish as OyrenishYozuv[]);
  }
  await audit(env, kid, sid, 'ombor_buyruq_tasdiq', aid, `tur=${String(p.tur)}; ok=${String((r.data as { ok?: boolean } | null)?.ok)}; operation_id=${y.op}`);
  return rpcNatija(r);
}

/* ───────────── takliflar, ostatka sanada, hisobot (REST + sof funksiyalar; migratsiyasiz ishlaydi) ───────────── */
const ISO = /^\d{4}-\d{2}-\d{2}$/;
const HARAKAT_USTUN = 'id,sana,operatsiya,nomi,birligi,obyomi,postavshik,qabul_qiluvchi,narx,manba,c11_hedef_obyekt_id,c11_storno_of_id,c11_juft_id,izoh';
const OLDINGI_LIMIT = 30000;

/** Ombor harakatlari (kompaniya+ombor serverda majburiy filtr). Sana oralig'i bo'lsa storno yozuvlari alohida (oraliqdan tashqarida bo'lishi mumkin) qo'shiladi. */
async function harakatYukla(env: Env, kid: number, sid: number, o: { dan?: string | null; gacha?: string | null }): Promise<HarakatQator[] | null> {
  const asos = `t2_sklad_harakat?kompaniya_id=eq.${kid}&c11_sklad_id=eq.${sid}&holat=eq.faol&select=${HARAKAT_USTUN}&order=id.asc`;
  const dan = o.dan && ISO.test(o.dan) ? o.dan : null, gacha = o.gacha && ISO.test(o.gacha) ? o.gacha : null;
  const sanaF = (dan ? `&sana=gte.${dan}` : '') + (gacha ? `&sana=lte.${gacha}` : '');
  const hammasi: HarakatQator[] = [];
  for (let off = 0; off < OLDINGI_LIMIT; off += 1000) {
    const q = await rest<HarakatQator>(env, `${asos}&manba=in.(${OSTATKA_MANBALARI.join(',')})${sanaF}&limit=1000&offset=${off}`);
    if (!q) return null;
    hammasi.push(...q);
    if (q.length < 1000) break;
  }
  if (sanaF) {
    const st = await rest<HarakatQator>(env, `${asos}&manba=in.(${STORNO_MANBALAR.join(',')})&limit=2000`);
    if (!st) return null;
    hammasi.push(...st);
  }
  return hammasi;
}

/** Keyin qo'yilgan narxlar (t2_ombor_narx_keyin; jadval hali yo'q bo'lsa — jim o'tkaziladi): narxsiz kirim qatoriga qo'shiladi. */
async function narxQoplash<T extends { id?: number; operatsiya: string | null; narx?: number | string | null }>(env: Env, kid: number, qatorlar: T[]): Promise<T[]> {
  if (!qatorlar.some((q) => q.operatsiya === 'prixod' && q.narx == null)) return qatorlar;
  const k = await rest<{ harakat_id: number; narx: number | string }>(env, `t2_ombor_narx_keyin?kompaniya_id=eq.${kid}&select=harakat_id,narx&limit=20000`);
  if (!k?.length) return qatorlar;
  const m = new Map(k.map((x) => [Number(x.harakat_id), x.narx]));
  return qatorlar.map((q) => (q.operatsiya === 'prixod' && q.narx == null && q.id != null && m.has(q.id) ? { ...q, narx: m.get(q.id)! } : q));
}

const keshT = new Map<string, { t: number; v: TaklifYozuv[] }>();
export const taklifKeshTozala = (kid: number, sid: number): void => { keshT.delete(`${kid}:${sid}:prixod`); keshT.delete(`${kid}:${sid}:chiqim`); };
/** Takliflar tarixi: shu omborning oxirgi 2000 kirim (yoki chiqim) yozuvi; 20 soniya xotirada (har harf bosishda qayta o'qilmasin), yozuvdan keyin tozalanadi. */
async function taklifYukla(env: Env, kid: number, sid: number, tur: Tur): Promise<TaklifYozuv[] | null> {
  const kalit = `${kid}:${sid}:${tur}`; const k = keshT.get(kalit);
  if (k && Date.now() - k.t < 20_000) return k.v;
  const q = await rest<TaklifYozuv>(env, `t2_sklad_harakat?kompaniya_id=eq.${kid}&c11_sklad_id=eq.${sid}&holat=eq.faol&operatsiya=eq.${tur === 'prixod' ? 'prixod' : 'rasxod'}&manba=in.(${ESLATMA_MANBALARI.join(',')})&nomi=not.is.null&select=id,nomi,birligi,sana,operatsiya,obyomi,postavshik,qabul_qiluvchi,narx&order=id.desc&limit=2000`);
  if (!q) return null;
  const v = await narxQoplash(env, kid, q);
  if (keshT.size > 60) keshT.clear();
  keshT.set(kalit, { t: Date.now(), v });
  return v;
}

async function taklif(ctx: Context, aid: number, kid: number, sid: number, b: Record<string, unknown>): Promise<Response> {
  const q = typeof b.q === 'string' ? b.q.slice(0, 120) : '';
  const tur: Tur = b.tur === 'chiqim' ? 'chiqim' : 'prixod';
  const yet = typeof b.yetkazuvchi === 'string' && b.yetkazuvchi.trim() ? b.yetkazuvchi.trim().slice(0, 200) : null;
  const lim = Math.min(20, Math.max(1, Number(b.limit ?? 6) || 6));
  const yoz = await taklifYukla(ctx.env, kid, sid, tur);
  if (!yoz) return fail('SERVER_XATO', 502);
  const bugun = toshkentBugun();
  const takliflar: (MaterialTaklif & { qoldiq?: number | null })[] = materialTaklif(yoz, q, tur, { bugun, limit: lim, kontragent: yet });
  // Tarixda yo'q (yoki chiqimda — omborda bor) materiallar: ostatka ro'yxatidan to'ldiriladi (ombor hali bu nom bilan ishlamagan bo'lishi mumkin).
  if (!yet && takliflar.length < lim && (q.trim().length >= 2 || tur === 'chiqim')) {
    const r = await rpc<{ ok?: boolean; qatorlar?: Guruh[] }>(ctx.env, 't2_ombor_qoldiq_v2', { p_actor_id: aid, p_kompaniya_id: kid, p_sklad_id: sid, p_filtr: { ...(q.trim() ? { qidir: q } : {}), musbat: tur === 'chiqim' ? '1' : '0', tartib: 'qoldiq' }, p_limit: lim, p_offset: 0 });
    const bor = new Set(takliflar.map((t) => nomKaliti(t.nomi) + '|' + birlikKaliti(t.birligi)));
    for (const g of r.data?.ok ? (r.data.qatorlar ?? []) : []) {
      const k = nomKaliti(g.nomi) + '|' + birlikKaliti(g.birligi);
      if (bor.has(k) || takliflar.length >= lim) continue;
      bor.add(k);
      takliflar.push({ nomi: g.nomi, birligi: g.birligi, soni: Number((g as { harakatlar?: number }).harakatlar ?? 1) || 1, oxirgi_sana: g.oxirgi_sana ?? null, miqdor_oxirgi: null, miqdor_median: null, narx_oxirgi: null, narx_ortacha: null,
        narx_oxirgi_qqs: null, narx_ortacha_qqs: null, kontragent: null, kontragent_oxirgi: null, kontragentlar: [], ball: 0, qoldiq: Number(g.qoldiq) });
    }
  }
  return json({ ok: true, tur, qqs_foiz: NDS_SUKUT_FOIZ, takliflar, kontragentlar: yet ? [] : kontragentTaklif(yoz, q, tur, { limit: 4 }) });
}

const guruhJavob = (x: { kalit: string; nomi: string; birligi: string; kirim: number; chiqim: number; qoldiq: number; oxirgi_sana: string | null; harakatlar: number }) => ({ ...x, tur: null, variantlar_soni: 1, ball: 1 });

/** Istalgan sanadagi ostatka (shu kun oxirigacha), `qoldiq` amali bilan bir xil javob shakli. */
async function qoldiqSana(env: Env, kid: number, sid: number, sana: string, f: Record<string, unknown>, lim: number, off: number): Promise<Response> {
  if (!ISO.test(sana) || sana > toshkentBugun()) return fail('DATE_INVALID', 400);
  const qidir = typeof f.qidir === 'string' && f.qidir.trim() ? f.qidir.trim() : null;
  const rows = await harakatYukla(env, kid, sid, { gacha: sana });
  if (!rows) return fail('SERVER_XATO', 502);
  const royxat = qoldiqSanada(rows, sana, { qidir, faqatMusbat: f.musbat !== '0' && !qidir });
  if (f.tartib === 'qoldiq') royxat.sort((a, b) => b.qoldiq - a.qoldiq);
  return json({ ok: true, sana, jami: royxat.length, limit: lim, offset: off, turlar: [], qatorlar: royxat.slice(off, off + lim).map(guruhJavob) });
}
async function qoldiqSanaRoyxat(env: Env, kid: number, sid: number, sana: string, nomi: string | null, lim: number): Promise<{ nomzodlar: Nomzod[]; jami: number } | null> {
  const rows = await harakatYukla(env, kid, sid, { gacha: sana });
  if (!rows) return null;
  const royxat = qoldiqSanada(rows, sana, { qidir: nomi, faqatMusbat: !nomi });
  if (!nomi) royxat.sort((a, b) => b.qoldiq - a.qoldiq);
  return { jami: royxat.length, nomzodlar: royxat.slice(0, lim).map((x) => ({ nomi: x.nomi, birligi: x.birligi, qoldiq: x.qoldiq, ball: 1, kalit: x.kalit, variantlar_soni: 1 })) };
}
async function qoldiqHozirRoyxat(env: Env, aid: number, kid: number, sid: number, nomi: string | null, lim: number): Promise<{ nomzodlar: Nomzod[]; jami: number } | null> {
  const r = await rpc<{ ok?: boolean; jami?: number; qatorlar?: Guruh[] }>(env, 't2_ombor_qoldiq_v2', { p_actor_id: aid, p_kompaniya_id: kid, p_sklad_id: sid, p_filtr: { ...(nomi ? { qidir: nomi } : {}), musbat: '1', tartib: 'qoldiq' }, p_limit: lim, p_offset: 0 });
  if (!r.data?.ok) return null;
  return { jami: Number(r.data.jami ?? 0), nomzodlar: (r.data.qatorlar ?? []).map(nomzodga) };
}

type HisobotSorov = {
  davr?: { dan: string | null; gacha: string | null } | null; belgi?: unknown; dan?: unknown; gacha?: unknown; qidir?: string | null; yetkazuvchi?: string | null; qabul?: string | null;
  kontragent?: string | null; obyekt?: string | null; operatsiya?: unknown;
};
const yonalishOl = (v: unknown): 'prixod' | 'rasxod' | null => { const s = typeof v === 'string' ? v.toLowerCase() : ''; return /^(prixod|kirim)$/.test(s) ? 'prixod' : /^(rasxod|chiqim)$/.test(s) ? 'rasxod' : null; };

/** Hisobot: davr + filtrlar -> sof hisob (storno/qaytarishsiz, QQS siz/bilan). Xato bo'lsa Response. */
async function hisobotTayyor(env: Env, kid: number, sid: number, f: HisobotSorov, bugun: string): Promise<{ davr: Davr; hisobot: Hisobot } | Response> {
  const d = f.davr ? { belgi: 'ixtiyoriy' as const, dan: f.davr.dan, gacha: f.davr.gacha } : davrFiltrdan({ davr: f.belgi, dan: f.dan, gacha: f.gacha }, bugun);
  if (!d) return fail('DATE_INVALID', 400);
  const obyektlar = f.obyekt ? (await obyektTop(env, kid, f.obyekt)).map((o) => o.id) : null;
  const rows0 = await harakatYukla(env, kid, sid, { dan: d.dan, gacha: d.gacha });
  if (!rows0) return fail('SERVER_XATO', 502);
  const rows = await narxQoplash(env, kid, rows0);
  const flt: HisobotFiltr = { dan: d.dan, gacha: d.gacha, qidir: f.qidir ?? null, yetkazuvchi: f.yetkazuvchi ?? null, qabul: f.qabul ?? null, kontragent: f.kontragent ?? null, operatsiya: yonalishOl(f.operatsiya), obyekt_idlar: obyektlar ? (obyektlar.length ? obyektlar : [-1]) : null };
  return { davr: d, hisobot: hisobotYigish(rows, flt) };
}
const satr = (v: unknown, n = 200): string | null => (typeof v === 'string' && v.trim() ? v.trim().slice(0, n) : null);
const hisobotSorovi = (f: Record<string, unknown>): HisobotSorov => ({ belgi: f.davr, dan: f.dan, gacha: f.gacha, qidir: satr(f.qidir), yetkazuvchi: satr(f.yetkazuvchi), qabul: satr(f.qabul), kontragent: satr(f.kontragent), obyekt: satr(f.obyekt), operatsiya: f.operatsiya });

async function hisobotJavob(env: Env, kid: number, sid: number, b: Record<string, unknown>, lim: number, off: number): Promise<Response> {
  const f = b.filtr && typeof b.filtr === 'object' && !Array.isArray(b.filtr) ? b.filtr as Record<string, unknown> : {};
  const h = await hisobotTayyor(env, kid, sid, hisobotSorovi(f), toshkentBugun());
  if (h instanceof Response) return h;
  const sahifa = h.hisobot.qatorlar.slice(off, off + lim);
  const idlar = [...new Set(sahifa.map((x) => x.obyekt_id).filter((x): x is number => x != null))];
  const nomlar = new Map<number, string>();
  if (idlar.length) for (const o of (await rest<{ id: number; nom: string }>(env, `t2_obyekt?kompaniya_id=eq.${kid}&id=in.(${idlar.join(',')})&select=id,nom`)) ?? []) nomlar.set(o.id, o.nom);
  return json({ ok: true, davr: h.davr, jami: h.hisobot.jami, chetlatilgan: h.hisobot.chetlatilgan, jami_qator: h.hisobot.qatorlar.length, limit: lim, offset: off,
    qatorlar: sahifa.map((x) => ({ ...x, obyekt: x.obyekt_id != null ? nomlar.get(x.obyekt_id) ?? null : null })) });
}

/** Jarvis `ombor_eksport`: fayl o'zi berilmaydi — yuklab olish tavsifi (token yuklab olishda yechiladi). */
async function eksportReja(env: Env, kid: number, sid: number, b: Record<string, unknown>): Promise<Response> {
  const f = b.filtr && typeof b.filtr === 'object' && !Array.isArray(b.filtr) ? b.filtr as Record<string, unknown> : {};
  if (b.tur !== 'hisobot') return json({ ok: true, holat: 'eksport_tayyor', tur: 'qoldiq', yuklash: { amal: 'eksport', filtr: f }, izoh: 'Yuklab olinganda tokenlar yechiladi; qayta yuklash bepul.' });
  const h = await hisobotTayyor(env, kid, sid, hisobotSorovi(f), toshkentBugun());
  if (h instanceof Response) return h;
  return json({ ok: true, holat: 'eksport_tayyor', tur: 'hisobot', davr: h.davr, qator_soni: h.hisobot.qatorlar.length, jami: h.hisobot.jami, yuklash: { amal: 'eksport', tur: 'hisobot', filtr: f }, izoh: 'Yuklab olinganda tokenlar yechiladi; qayta yuklash bepul.' });
}

/** Kirim-chiqim hisoboti .xlsx (rasmiy hujjat yozuvchisi; token serverSarfla orqali, mazmun xeshi bo'yicha idempotent). */
async function eksportHisobot(ctx: Context, s: Sess, kid: number, sid: number, b: Record<string, unknown>): Promise<Response> {
  const aid = s.foydalanuvchi_id as number; const env = ctx.env;
  const f = b.filtr && typeof b.filtr === 'object' && !Array.isArray(b.filtr) ? b.filtr as Record<string, unknown> : {};
  const bugun = toshkentBugun();
  const h = await hisobotTayyor(env, kid, sid, hisobotSorovi(f), bugun);
  if (h instanceof Response) return h;
  const { qatorlar, jami } = h.hisobot;
  const idlar = [...new Set(qatorlar.map((x) => x.obyekt_id).filter((x): x is number => x != null))];
  const nomlar = new Map<number, string>();
  if (idlar.length) for (const o of (await rest<{ id: number; nom: string }>(env, `t2_obyekt?kompaniya_id=eq.${kid}&id=in.(${idlar.slice(0, 300).join(',')})&select=id,nom`)) ?? []) nomlar.set(o.id, o.nom);
  const v = new RasmiyVaraq({ nom: 'Приход-расход', kattaHarf: false, sarlavha: 'ЖУРНАЛ ПРИХОДА И РАСХОДА МАТЕРИАЛОВ', titul: [['Период', `${h.davr.dan ?? '…'} — ${h.davr.gacha ?? '…'}`], ['Операций', String(qatorlar.length)], ['НДС', `${jami.qqs_foiz} %`]], filtr: true, yonalish: 'landscape', muzlatUstun: 4,
    ustunlar: [{ sarlavha: '№', kenglik: 6, tur: 'tartib' }, { sarlavha: 'Дата', kenglik: 12, tur: 'matn' }, { sarlavha: 'Операция', kenglik: 11, tur: 'matn' }, { sarlavha: 'Наименование', kenglik: 46, tur: 'matn' }, { sarlavha: 'Ед.изм', kenglik: 9, tur: 'birlik' },
      { sarlavha: 'Количество', kenglik: 13, tur: 'hajm' }, { sarlavha: 'Контрагент', kenglik: 28, tur: 'matn' }, { sarlavha: 'Объект', kenglik: 24, tur: 'matn' },
      { sarlavha: 'Цена без НДС', kenglik: 14, tur: 'narx' }, { sarlavha: 'Сумма без НДС', kenglik: 16, tur: 'pul' }, { sarlavha: 'Сумма с НДС', kenglik: 16, tur: 'pul' }] });
  v.bosh();
  qatorlar.forEach((r, i) => v.qator('oddiy', [i + 1, r.sana, r.operatsiya === 'prixod' ? 'Приход' : 'Расход', r.nomi, r.birligi, r.obyomi, r.kontragent ?? '', r.obyekt_id != null ? nomlar.get(r.obyekt_id) ?? '' : '', r.narx, r.summa, r.summa_qqs]));
  v.qator('jami', ['', '', 'Приход', 'Итого без НДС / с НДС', '', null, '', '', null, jami.kirim_summa, jami.kirim_summa_qqs]);
  v.qator('jami', ['', '', 'Расход', 'Итого без НДС / с НДС', '', null, '', '', null, jami.chiqim_summa ?? null, jami.chiqim_summa_qqs ?? null]);
  const bytes = rasmiyKitob([v], { tur: 'ostatka' }).bytes;
  const xeshHex = [...new Uint8Array(await crypto.subtle.digest('SHA-256', new TextEncoder().encode(JSON.stringify([h.davr, qatorlar.map((r) => [r.id, r.obyomi, r.narx])]))))].map((x) => x.toString(16).padStart(2, '0')).join('');
  const sarf = await serverSarfla(env, { actorId: aid, kompaniyaId: kid, turi: 'ombor_hisobot', xesh: xeshHex, bytes });
  if (!sarf.ok) return sarfRad(sarf);
  await audit(env, kid, sid, 'ombor_hisobot_eksport', aid, `qatorlar=${qatorlar.length}; sarf=${sarf.sarflandi}`);
  if (!bytes.length && sarf.operationId) await serverQaytar(env, { actorId: aid, kompaniyaId: kid, sarfOperationId: sarf.operationId });
  return new Response(bytes, { status: 200, headers: { 'Content-Type': 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet',
    'Content-Disposition': `attachment; filename="kirim-chiqim-${h.davr.dan ?? 'boshi'}_${h.davr.gacha ?? bugun}.xlsx"`, 'X-Hujjat-Sarf': String(sarf.sarflandi), 'X-Hujjat-Bepul-Takror': sarf.bepulTakror ? '1' : '0', 'Cache-Control': 'no-store' } });
}

type EksportGuruh = { nomi: string; birligi: string; tur: string | null; kirim: number; chiqim: number; qoldiq: number };
/** Ostatka .xlsx: filtr bo'yicha HAMMA guruhlar (sahifalab o'qiladi, 5000 gacha). Token: serverSarfla (mazmun xeshi bo'yicha idempotent). */
async function eksport(ctx: Context, s: Sess, kid: number, sid: number, b: Record<string, unknown>): Promise<Response> {
  if (b.tur === 'hisobot') return eksportHisobot(ctx, s, kid, sid, b);
  const aid = s.foydalanuvchi_id as number; const env = ctx.env;
  const f = b.filtr && typeof b.filtr === 'object' && !Array.isArray(b.filtr) ? Object.fromEntries(Object.entries(b.filtr as Record<string, unknown>).filter(([, x]) => typeof x === 'string')) : {};
  const hammasi: EksportGuruh[] = [];
  const sanaTalab = typeof b.sana === 'string' && b.sana ? b.sana : null;
  if (sanaTalab) {
    // O'tgan sanadagi ostatka (SQL ostatkasi faqat hozirgi holatni beradi): harakatlardan shu sana oxirigacha hisoblanadi.
    if (!ISO.test(sanaTalab) || sanaTalab > toshkentBugun()) return fail('DATE_INVALID', 400);
    const rows = await harakatYukla(env, kid, sid, { gacha: sanaTalab });
    if (!rows) return fail('SERVER_XATO', 502);
    const qidir = typeof f.qidir === 'string' && f.qidir.trim() ? f.qidir.trim() : null;
    hammasi.push(...qoldiqSanada(rows, sanaTalab, { qidir, faqatMusbat: !qidir }).map((x) => ({ nomi: x.nomi, birligi: x.birligi, tur: null, kirim: x.kirim, chiqim: x.chiqim, qoldiq: x.qoldiq })));
  } else for (let off = 0; off < 5000; off += 500) {
    const r = await rpc<{ ok?: boolean; jami?: number; qatorlar?: EksportGuruh[] }>(env, 't2_ombor_qoldiq_v2', { p_actor_id: aid, p_kompaniya_id: kid, p_sklad_id: sid, p_filtr: f, p_limit: 500, p_offset: off });
    if (!r.data?.ok) return rpcNatija(r as { status: number; data: Record<string, unknown> | null });
    hammasi.push(...(r.data.qatorlar ?? []));
    if (off + 500 >= (r.data.jami ?? 0)) break;
  }
  // Rasmiy hujjat yozuvchisi (HUJJAT_STANDARTI_V1): jadval formatlari, kolontitul, filtr — boshqa hujjatlar bilan bir xil dvigatel.
  const bugun = new Date(Date.now() + 5 * 3600_000).toISOString().slice(0, 10);
  const v = new RasmiyVaraq({ nom: 'Остаток', kattaHarf: false, sarlavha: 'ОСТАТОК МАТЕРИАЛОВ НА СКЛАДЕ', titul: [['Дата', sanaTalab ?? bugun], ['Позиций', String(hammasi.length)]], filtr: true, yonalish: 'landscape', muzlatUstun: 2,
    ustunlar: [{ sarlavha: '№', kenglik: 6, tur: 'tartib' }, { sarlavha: 'Наименование', kenglik: 56, tur: 'matn' }, { sarlavha: 'Ед.изм', kenglik: 9, tur: 'birlik' }, { sarlavha: 'Группа', kenglik: 16, tur: 'matn' },
      { sarlavha: 'Приход', kenglik: 14, tur: 'hajm' }, { sarlavha: 'Расход', kenglik: 14, tur: 'hajm' }, { sarlavha: 'Остаток', kenglik: 14, tur: 'hajm' }] });
  v.bosh();
  hammasi.forEach((g, i) => v.qator('oddiy', [i + 1, g.nomi, g.birligi, g.tur ?? '', Number(g.kirim), Number(g.chiqim), Number(g.qoldiq)]));
  const bytes = rasmiyKitob([v], { tur: 'ostatka' }).bytes;  const xeshHex = [...new Uint8Array(await crypto.subtle.digest('SHA-256', new TextEncoder().encode(JSON.stringify(hammasi))))].map((x) => x.toString(16).padStart(2, '0')).join('');
  const sarf = await serverSarfla(env, { actorId: aid, kompaniyaId: kid, turi: 'ombor_qoldiq', xesh: xeshHex, bytes });
  if (!sarf.ok) return sarfRad(sarf);
  await audit(env, kid, sid, 'ombor_eksport', aid, `qatorlar=${hammasi.length}; sarf=${sarf.sarflandi}`);
  if (!bytes.length && sarf.operationId) await serverQaytar(env, { actorId: aid, kompaniyaId: kid, sarfOperationId: sarf.operationId });
  return new Response(bytes, { status: 200, headers: { 'Content-Type': 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet',
    'Content-Disposition': `attachment; filename="ostatka-${sanaTalab ?? bugun}.xlsx"`, 'X-Hujjat-Sarf': String(sarf.sarflandi), 'X-Hujjat-Bepul-Takror': sarf.bepulTakror ? '1' : '0', 'Cache-Control': 'no-store' } });
}