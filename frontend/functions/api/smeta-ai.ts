/**
 * smeta-ai.ts — Smetachi AI worker (proposals only; the estimate is changed by the user in the studio).
 *
 *   POST { amal: 'suhbat', kompaniya_id, xabarlar: [{rol, matn}], ishlar: IshNiyati[], obyekt?: string }
 *        → { ok, javob, savollar, ishlar }            (reasoning tier: decomposition, questions, formulas)
 *   POST { amal: 'tanla', kompaniya_id, sorovlar: TanlovSorovi[] }
 *        → { ok, tanlovlar }                           (fast tier: pick a catalogue work among candidates; may return
 *                                                       new normative phrasings for a second search round)
 *   POST { amal: 'narx_tanla', kompaniya_id, sorovlar: NarxSorovi[], hudud? }
 *        → { ok, tanlovlar }                           (fast tier: pick a price candidate per resource by MEANING)
 *   POST { amal: 'koef_tanla', kompaniya_id, sharoit, sorovlar: KoefSorovi[] }
 *        → { ok, tanlovlar, savol }                    (picks normative coefficients for the stated conditions, only from the list)
 *   POST { amal: 'f2_niyat', kompaniya_id, matn }
 *        → { ok, niyatlar }                            (fast tier: splits the monthly F2 text into work intents; matching/qty/price are CODE, nothing stored)
 *   POST { amal: 'kp_oqi', kompaniya_id, fayl?: {mimeType, data(base64)}, matn? }
 *        → { ok, kp }                                  (reads a КП / price list: rows, supplier, VAT state; nothing stored)
 *
 *   POST { amal: 'narx_internet', kompaniya_id, sorovlar: [{id, nom, birlik, kat}] (≤ 8), hudud? }
 *        → { ok, natijalar }                           (web-search model claims seller pages; every page is opened here and
 *                                                       the price + product marks must be on it — else "not verified")
 *   POST { amal: 'ustasi_scope', kompaniya_id, matn, fayl_idlar?: string[] }
 *        -> { ok, scope, rad, kengaytma: { ishlar, savollar, otkazilgan }, shablon }  (AI smeta ustasi: model FAQAT Scope chiqaradi;
 *                                                       shablon x Scope -> IshNiyati[] va hajm formulasi KOD bilan; hech narsa yozilmaydi)
 *   POST { amal: 'sahifa_suhbat', kompaniya_id, sahifa: 'fakt'|'f2', xabarlar, kontekst, natijalar?, oxirgi? }
 *        → { ok, javob, savollar, oqish, amallar }      (sahifa AI yordamchisi: o'qish vositasi so'rovlari brauzerda bajariladi,
 *                                                       amallar faqat taklif — lib/ai-yordamchi/protokol)
 *   POST { amal: 'narx_tajriba' | 'narx_tajriba_yoz' } (platform price experience: accepted/rejected sources, practice check)
 *
 * Session actor + company membership; company AI budget checked before every model call and usage
 * recorded (agent platform accounting). Output is schema-validated; candidates the model did not receive
 * can never be chosen. Writes only the experience tables (memory, norm and price choices) via RPC.
 */
import { cachedAuthority } from '../_shared/permission-policy';
import { tekshir } from '../_shared/auth';
import { studioTanlovSignali } from '../_shared/studio-tanlov-signali';
import { birlikNormKalit } from '../../src/lib/smeta-ai/narx-birlik';
import { rpcData } from '../_shared/agent-rpc';
import { xotiraOqi } from '../_shared/jarvis-xotira';
import { aiXotiraAmal } from '../_shared/ai-xotira';
import { kimMendan, kimPromptBloki } from '../../src/lib/yordamchi/kim';
import { normaAmaliyotKalit, normaKalit, xotiraBloklari, type NormaTajriba, type ResursAmaliyoti, type XotiraDarajalari } from '../../src/lib/smeta-ai/tajriba';
import { aiPublicError, type AiRequest, type AiResponse, type AiTier } from '../_shared/ai';
import { aiHisobli, AiByudjetXatosi, type HisobEnv } from '../_shared/ai-hisobli';
import { exactPriceChoice, priceLane, utilityPriceAccepted, type RoutedPriceRequest } from '../_shared/smeta-ai-routing';
import { F2_NIYAT_TIZIM, KOEF_TANLOV_TIZIM, KP_OQISH_TIZIM, NARX_TANLOV_TIZIM, SMETACHI_TIZIM, SMETACHI_VERSIYA, TANLOV_TIZIM } from '../../src/lib/smeta-ai/prompt';
import { foundationSourceContext, contradictsFoundationSource } from '../../src/lib/smeta-ai/normative-reference';
import { domenlarniTozala, INTERNET_NARX_SXEMA, internetJavobiniTekshir, internetQidiruvMatni, internetTizimMatni, internetXulosa, manbaniBahola,
  UZ_DOMENLAR_SUKUT, type InternetManba, type InternetNatija, type InternetSorov } from '../../src/lib/smeta-ai/internet-narx';
import { keshKalit } from '../../src/lib/smeta-ai/ommaviy-narx';
import { oqishNatijalari, sahifaJavobiniTekshir, sahifaSxema, sahifaTuri } from '../../src/lib/ai-yordamchi/protokol';
import { SAHIFA_TIZIM, SAHIFA_YORDAM_VERSIYA } from '../../src/lib/ai-yordamchi/prompt';
import { SCOPE_SXEMA, scopeTekshir, scopeTizim, kengaytir, XUSUSIY_UY } from '../../src/lib/smeta-ustasi';
import { vebOl, vebUrlTekshir } from '../_shared/agent-veb';
import { F2_NIYAT_SXEMA, f2NiyatlariniTekshir, KOEF_TANLOV_SXEMA, KP_SXEMA, hajmSonlariniTekshir, koefTanlovlariniTekshir, type KoefSorovi, NARX_TANLOV_SXEMA, SUHBAT_SXEMA, kpJavobiniTekshir, TANLOV_SXEMA, jsonAjrat, manbaMaterialiniTekshir, narxTanlovlariniTekshir, suhbatJavobiniTekshir, tanlovlarniTekshir,
  type IshNiyati, type NarxSorovi, type SuhbatXabari, type TanlovSorovi } from '../../src/lib/smeta-ai/protokol';

/** Veb-qidiruvli model (OpenRouter `:online` — sahifalarni qidirib o'qiydi) — faqat internet narx agenti uchun. */
/** Tanlash/moslash vazifalari: OpenRouter tahlili (2026-10-19) — chiqishning ~80% ko'rinmas fikrlash edi; past daraja yetarli. */
export const TANLOV_FIKR = { effort: 'low' } as const;

/** Web search through the OpenRouter `web` plugin (one query per resource), not the `:online` suffix (one query per call). */
export const INTERNET_MODEL = 'google/gemini-2.5-flash';
export const INTERNET_NATIJA = 6;

/** Run `fn` over `l` with at most `n` in flight; results keep the input order. */
export async function parallel<T, R>(l: readonly T[], n: number, fn: (x: T, i: number) => Promise<R>): Promise<R[]> {
  const out = new Array<R>(l.length);
  let i = 0;
  await Promise.all(Array.from({ length: Math.min(n, l.length) }, async () => { while (i < l.length) { const j = i++; out[j] = await fn(l[j], j); } }));
  return out;
}

type RpcEnv = { SUPABASE_URL?: string; SUPABASE_KEY?: string };
/** Company list of preferred domains; null when none is saved or the migration is not applied yet. */
async function domenOqi(env: RpcEnv, actor: number, kompaniyaId: number): Promise<string[] | null> {
  const r = await rpcData(env, 't2_narx_internet_domen_ol_v1', { p_actor_id: actor, p_kompaniya_id: kompaniyaId }).catch(() => null);
  const l = r?.ok && Array.isArray(r.data.domenlar) ? domenlarniTozala(r.data.domenlar) : null;
  return l && l.length ? l : null;
}
export async function internetDomenlari(env: RpcEnv, actor: number, kompaniyaId: number): Promise<string[]> {
  return (await domenOqi(env, actor, kompaniyaId)) ?? [...UZ_DOMENLAR_SUKUT];
}
/** Monthly cache read; an unavailable cache only means «search again» (never an error, never a guessed price). */
async function keshOqi(env: RpcEnv, actor: number, kompaniyaId: number, kalitlar: string[]): Promise<Map<string, InternetNatija>> {
  const r = await rpcData(env, 't2_narx_internet_kesh_ol_v1', { p_actor_id: actor, p_kompaniya_id: kompaniyaId, p_kalitlar: kalitlar }).catch(() => null);
  const m = new Map<string, InternetNatija>();
  const d = r?.ok && r.data.natijalar && typeof r.data.natijalar === 'object' ? r.data.natijalar as Record<string, InternetNatija> : {};
  for (const [k, v] of Object.entries(d)) if (v && Array.isArray(v.manbalar)) m.set(k, v);
  return m;
}
async function keshYoz(env: RpcEnv, actor: number, kompaniyaId: number, yozuvlar: Array<{ kalit: string; natija: InternetNatija }>): Promise<void> {
  await rpcData(env, 't2_narx_internet_kesh_yoz_v1', { p_actor_id: actor, p_kompaniya_id: kompaniyaId,
    p_yozuvlar: yozuvlar.map(y => ({ kalit: y.kalit, natija: y.natija })) }).catch(() => null);
}

/**
 * Har qanday model bilan ishonchli chaqiruv (egasi 2026-10-09: "nima yozsam ham tushunilmadi deyapdi — professional
 * ishlasin"): 1) javobdan JSON mustahkam ajratiladi; 2) o'qilmasa — o'sha model "faqat JSON" ko'rsatmasi bilan bir
 * marta qayta; utility buzilsa primary ekspertga o'tadi. Uchinchi urinish ham ekspertda, arzon modelga tushirilmaydi.
 * Har chaqiruv kompaniya byudjeti/hisobidan o'tadi. length bilan kesilgan JSON muvaffaqiyat emas.
 */
export async function ishonchliChaqir(chaqir: (req: AiRequest) => Promise<AiResponse>, req: AiRequest, kalitlar: readonly string[]):
  Promise<{ r: AiResponse; obj: Record<string, unknown> | null; ogohlantirish?: string }> {
  let r = await chaqir(req);
  const oquv = (text: string) => {
    const v = jsonAjrat(text, kalitlar);
    if (!v || !kalitlar.some(k => k in v)) return null;
    if (kalitlar.includes('ishlar')) {
      const parsed = suhbatJavobiniTekshir(v);
      if (req.system?.includes('TEKSHIRILGAN MANBA:') && contradictsFoundationSource(parsed.javob)) return null;
      // A prose promise of a completed estimate is not a structured estimate. A question about the work
      // ("Fundament o'lchami qancha?") IS a valid reply — only claims of a finished/computed result are rejected.
      if (!parsed.ishlar.length && /(?:smeta\s+tayyor|tayyorladim|hisobladim|hisoblab\s+chiqdim|yozib\s+qo['‘’]?ydim|смета\s+готова|рассчитал|составил\s+смет)/i.test(parsed.javob)) return null;
    }
    return v;
  };
  let obj = r.finishReason === 'length' ? null : oquv(r.text);
  if (obj) return { r, obj };
  const tanlangan = r.model;
  const tuzatish: AiRequest = {
    ...req,
    workload: 'primary',
    ...(req.workload === 'utility' ? { model: undefined } : {}),
    ...(r.finishReason === 'length' ? { reasoning: { effort: 'low' as const } } : {}),
    system: `${req.system ?? ''}\n\nMUHIM: javobdagi normativ da’volar yuqoridagi tekshirilgan manbaga zid bo‘lmasin. Javob FAQAT bitta JSON obyekt bo'lsin — izoh, markdown va \`\`\` belgilarisiz.`,
    text: `${req.text}\n\nOldingi javob strukturasi yetarli emas. FAQAT sxemaga mos JSON qaytaring. Hisoblangan/taklif qilingan har bir ish ishlar massivida bo'lsin; faqat javob matnida ro'yxat yozmang. Oldingi ishlar ro'yxatini to'liq yangilang. Smeta tayyor yoki yozildi demang — bu faqat taklif.`,
  };
  r = await chaqir(tuzatish);
  obj = r.finishReason === 'length' ? null : oquv(r.text);
  if (obj) return { r, obj };
  // Never downgrade an expert/planner to a cheap model merely because JSON was malformed.
  r = await chaqir({ ...tuzatish, model: r.model, ...(r.finishReason === 'length' ? { reasoning: { effort: 'low' as const } } : {}) });
  obj = r.finishReason === 'length' ? null : oquv(r.text);
  if (obj) return { r, obj, ogohlantirish: `Javob qayta tekshirildi (${tanlangan} → ${r.model}).` };
  return { r, obj: null };
}

type Env = HisobEnv & { SESSIYA_KALIT: string };
const fail = (code: string, status = 400, message?: string) => Response.json({ ok: false, code, message }, { status, headers: { 'Cache-Control': 'no-store' } });
const posInt = (v: unknown): v is number => typeof v === 'number' && Number.isSafeInteger(v) && v > 0;
const clip = (v: unknown, n: number) => (typeof v === 'string' ? v.slice(0, n) : '');
const PROMPT_CONTEXT_TIMEOUT_MS = 1200;

export function xabarlarniTayyorla(raw: unknown): SuhbatXabari[] | null {
  if (!Array.isArray(raw) || !raw.length) return null;
  const out = raw.slice(-14).map(x => ({ rol: (x as SuhbatXabari)?.rol === 'assistant' ? 'assistant' as const : 'user' as const, matn: clip((x as SuhbatXabari)?.matn, 4000).trim() }))
    .filter(x => x.matn);
  return out.length && out[out.length - 1].rol === 'user' ? out : null;
}
/** Only a unique exact catalogue description and identical unit basis can skip model ranking. */
export function aniqIshTanla(s: TanlovSorovi) {
  const normalize = (x: string) => x.normalize('NFC').trim().replace(/\s+/gu, ' ').toLowerCase();
  const name = normalize(s.tavsif);
  const unit = birlikNormKalit(s.birlik);
  if (name.length < 15 || !unit || s.material || s.nomzodlar.length >= 20) return null;
  const same = s.nomzodlar.filter(n => normalize(n.nom) === name);
  if (same.length !== 1 || !same[0].kod || birlikNormKalit(same[0].birlik) !== unit) return null;
  return { id: s.id, ishId: same[0].id, sabab: 'Katalogdagi ish nomi va o‘lchov birligi aynan mos.' };
}

export function sorovlarniTayyorla(raw: unknown): TanlovSorovi[] | null {
  if (!Array.isArray(raw) || !raw.length || raw.length > 40) return null;
  const out: TanlovSorovi[] = [];
  for (const s of raw as Array<Record<string, unknown>>) {
    // ≤ 20: the matching pipeline's shortlist (evidence-ranked); the model only reranks it and only for lines the pipeline is unsure about.
    const nomzodlar = (Array.isArray(s?.nomzodlar) ? s.nomzodlar : []).slice(0, 20).map(n => {
      const r = (n ?? {}) as Record<string, unknown>;
      return { id: clip(r.id, 40), kod: clip(r.kod, 60), nom: clip(r.nom, 400), birlik: r.birlik == null ? null : clip(r.birlik, 30),
        jadval: r.jadval == null ? null : clip(r.jadval, 200), toplam: r.toplam == null ? null : clip(r.toplam, 120),
        ...(typeof r.ishonch === 'number' && r.ishonch >= 0 && r.ishonch <= 1 ? { ishonch: r.ishonch } : {}) };
    }).filter(n => /^[A-Za-z0-9_:.-]{1,40}$/.test(n.id));
    const id = clip(s?.id, 40);
    // No candidates yet → the model may only answer with new normative phrasings (second search round).
    if (!/^[A-Za-z0-9_-]{1,40}$/.test(id) || out.some(row => row.id === id)) return null;
    const qidiruv = (Array.isArray(s.qidiruv) ? s.qidiruv : []).slice(0, 3).map(q => clip(q, 160)).filter(Boolean);
    out.push({ id, tavsif: clip(s.tavsif, 1200), birlik: clip(s.birlik, 10) as TanlovSorovi['birlik'], material: s.material == null ? null : clip(s.material, 120), nomzodlar, ...(qidiruv.length ? { qidiruv } : {}) });
  }
  return out;
}
/** Price requests: ≤40 resources × ≤15 candidates the browser found (catalogue rows / company estimate rows). */
export function narxSorovlariniTayyorla(raw: unknown): RoutedPriceRequest[] | null {
  if (!Array.isArray(raw) || !raw.length || raw.length > 40) return null;
  const out: RoutedPriceRequest[] = [];
  for (const s of raw as Array<Record<string, unknown>>) {
    if (!s || typeof s !== 'object' || Array.isArray(s)) return null;
    const sourceRows = Array.isArray(s?.nomzodlar) ? s.nomzodlar : [];
    const sourceComplete = sourceRows.length <= 15 && clip(s.nom, 400) === s.nom && clip(s.birlik ?? '', 30) === (s.birlik ?? '') &&
      sourceRows.every(n => { const r = (n ?? {}) as Record<string, unknown>; return clip(r.nom, 300) === r.nom &&
        clip(r.birlik ?? '', 30) === (r.birlik ?? '') && clip(r.manba, 160) === r.manba && clip(r.id, 60) === r.id; });
    const nomzodlar = sourceRows.slice(0, 15).map(n => {
      const r = (n ?? {}) as Record<string, unknown>;
      return { id: clip(r.id, 60), nom: clip(r.nom, 300), birlik: r.birlik == null ? null : clip(r.birlik, 30), narx: typeof r.narx === 'number' ? r.narx : NaN, manba: clip(r.manba, 160), ...(r.birlikBoshqa === true ? { birlikBoshqa: true } : {}) };
    }).filter(n => /^[A-Za-z0-9_:.-]{1,60}$/.test(n.id) && n.nom && Number.isFinite(n.narx) && n.narx >= 0);
    const id = clip(s?.id, 60);
    // An empty candidate list is allowed: the model then only proposes catalogue phrasings for a new search.
    if (id !== s.id || !/^[A-Za-z0-9_:.-]{1,60}$/.test(id) || !clip(s.nom, 400).trim() || out.some(x => x.id === id) ||
      new Set(nomzodlar.map(n => n.id)).size !== nomzodlar.length) return null;
    out.push({ id, nom: clip(s.nom, 400), birlik: s.birlik == null ? null : clip(s.birlik, 30), kat: s.kat == null ? null : clip(s.kat, 20), nomzodlar,
      ...(sourceComplete ? {} : { sourceComplete: false }) });
  }
  return out;
}

/** Similar work phrases in the current company's active estimates. */
async function amaliyotOqi(env: Env, actor: number, kompaniyaId: number, matnlar: string[]): Promise<Array<Array<{ kod: string; nom: string; soni: number }>>> {
  if (!matnlar.length) return [];
  const r = await rpcData(env, 't2_studio_ish_amaliyot_qidir_v1', { p_actor_id: actor, p_kompaniya_id: kompaniyaId, p_matnlar: matnlar.slice(0, 40) }, AbortSignal.timeout(800)).catch(() => null);
  return r?.ok && Array.isArray(r.data.natijalar) ? r.data.natijalar as Array<Array<{ kod: string; nom: string; soni: number }>> : [];
}
async function resursAmaliyotiOqi(env: Env, actor: number, company: number, codes: string[]): Promise<Record<string, ResursAmaliyoti> | null> {
  const r = await rpcData(env, 't2_studio_resurs_tajriba_v1',
    { p_actor_id: actor, p_kompaniya_id: company, p_kodlar: codes }, AbortSignal.timeout(800)).catch(() => null);
  return r?.ok && r.data.normalar && typeof r.data.normalar === 'object'
    ? r.data.normalar as Record<string, ResursAmaliyoti> : null;
}

export const onRequestPost: PagesFunction<Env> = async (ctx) => {
  const sess = cachedAuthority(ctx) ?? await tekshir(ctx.request.headers.get('Cookie'), ctx.env.SESSIYA_KALIT);
  if (!sess || !posInt(sess.foydalanuvchi_id)) return fail('AUTH_REQUIRED', 401);
  const raw = await ctx.request.text();
  // A КП file (PDF/image, base64) may be up to ~7 MB; every other request stays small.
  if (raw.length > 10_000_000) return fail('BODY_TOO_LARGE', 413);
  let so: Record<string, unknown>;
  try { so = JSON.parse(raw); } catch { return fail('BODY_INVALID'); }
  // A КП or a project document (image/PDF) travels as base64; other requests stay small.
  if (so.amal !== 'kp_oqi' && !(so.amal === 'suhbat' && (so.fayl || so.hujjat_matn)) && raw.length > 300_000) return fail('BODY_TOO_LARGE', 413);
  const kompaniyaId = Number(so.kompaniya_id);
  if (!posInt(kompaniyaId)) return fail('CONTEXT_REQUIRED');
  if (Array.isArray(sess.kompaniyalar) && !sess.kompaniyalar.some(a => a.kompaniya_id === kompaniyaId) && sess.rol !== 'superadmin') return fail('FORBIDDEN', 403);

  try {
    if (so.amal === 'resurs_amaliyoti') {
      const key = typeof so.kod === 'string' && so.kod.length <= 100 ? normaAmaliyotKalit(so.kod) : null;
      if (!key) return fail('SOROV_INVALID');
      const result = await resursAmaliyotiOqi(ctx.env, sess.foydalanuvchi_id, kompaniyaId, [key]);
      if (!result) return fail('RESURS_AMALIYOTI_UNAVAILABLE', 503);
      return Response.json({ ok: true, amaliyot: result[key] ?? null }, { headers: { 'Cache-Control': 'no-store' } });
    }
    if (so.amal === 'suhbat') {
      const xabarlar = xabarlarniTayyorla(so.xabarlar);
      // Owner 2026-10-16: "spetsifikatsiya yoki loyihani tashlab bersam AI o'zi tushunib smetani hal qilsin" — the drawing,
      // specification or bill of quantities (image / PDF) goes to the model with this turn.
      const sf = (so.fayl ?? null) as { mimeType?: unknown; data?: unknown; nom?: unknown } | null;
      const loyihaFayl = sf && typeof sf.mimeType === 'string' && typeof sf.data === 'string' && /^(image\/(png|jpeg|webp)|application\/pdf)$/.test(sf.mimeType) && /^[A-Za-z0-9+/=]+$/.test(sf.data.slice(0, 200))
        ? { mimeType: sf.mimeType, data: sf.data } : null;
      // Excel / Word documents arrive as their text (read in the browser).
      const hujjatMatn = clip(so.hujjat_matn, 110_000).trim();
      if (!xabarlar) return fail('XABAR_INVALID');
      const joriy = suhbatJavobiniTekshir({ ishlar: so.ishlar }).ishlar;
      // The estimate the user is building (owner 2026-10-15: "butun yasalayotgan smetani AI o'qib tura olishi kerak").
      const smeta = clip(so.smeta, 16000).trim();
      const text = [`Obyekt: ${clip(so.obyekt, 200) || 'ko‘rsatilmagan'}`,
        ...(smeta ? [`Foydalanuvchi qurayotgan smeta (Studio holati — bo'limlar, ishlar, hajmlar, koeffitsientlar, narxlar):\n<SMETA>\n${smeta}\n</SMETA>`] : []),
        `Hozirgi ishlar ro'yxati (yangilang yoki to'ldiring):\n${JSON.stringify(joriy satisfies IshNiyati[])}`,
        // An empty list after earlier replies means nothing reached the studio: the works must be (re)stated in "ishlar".
        ...(joriy.length ? [] : ["DIQQAT: taklif qilingan ishlar ro'yxati BO'SH — oldingi javoblarda tasvirlangan bo'lsa ham hech biri smetaga yetmagan. Foydalanuvchi aytgan barcha ishlarni \"ishlar\" massivida to'liq bering."]),
        `Suhbat:\n<SUHBAT>\n${xabarlar.map(x => `${x.rol === 'user' ? 'Foydalanuvchi' : 'Smetachi'}: ${x.matn}`).join('\n')}\n</SUHBAT>`].join('\n\n');
      const chaqir = (req: AiRequest) => aiHisobli(ctx.env, sess.foydalanuvchi_id as number, kompaniyaId, 'smeta_ai', 'smeta_suhbat', req);
      // Optional context shares a deadline with the legacy fallback.
      const xotira = await xotiraOqi(ctx.env, sess.foydalanuvchi_id, kompaniyaId, false, AbortSignal.timeout(PROMPT_CONTEXT_TIMEOUT_MS));
      const { r, obj, ogohlantirish } = await ishonchliChaqir(chaqir,
        { system: SMETACHI_TIZIM + xotiraBloklari(xotira) + foundationSourceContext(xabarlar.filter(x => x.rol === 'user').map(x => x.matn).join('\n')),
          text: hujjatMatn ? `${text}\n\n<HUJJAT nom="${clip(so.hujjat_nom, 120)}">\n${hujjatMatn}\n</HUJJAT>\nILOVA: foydalanuvchi yuborgan loyiha hujjati yuqorida. Har pozitsiyani ishga aylantiring, hajmni hujjatdagi sondan oling, hajmIzoh da pozitsiya №/qatorni ko'rsating; noaniq joyni so'rang.`
            : loyihaFayl ? `${text}\n\nILOVA: foydalanuvchi loyiha hujjatini yubordi (${clip(sf?.nom, 120) || 'fayl'}). Uni o'qing: har pozitsiyani ishga aylantiring, hajmni hujjatdagi sondan oling, hajmIzoh da pozitsiya №/qator va sahifani ko'rsating; o'qib bo'lmagan joyni so'rang.` : text,
          ...(loyihaFayl ? { attachment: loyihaFayl } : {}), tier: 'reasoning' as AiTier, temperature: 0.2, maxOutputTokens: loyihaFayl || hujjatMatn ? 12000 : 6000, jsonSchema: SUHBAT_SXEMA },
        ['javob', 'ishlar', 'savollar', 'works', 'items']);
      const userText = xabarlar.filter(x => x.rol === 'user').map(x => x.matn).join('\n');
      const material = manbaMaterialiniTekshir(suhbatJavobiniTekshir(obj), userText);
      // Numbers are checkable against text sources; a drawing/PDF image is read by the model only, so it is not checked here.
      const out = loyihaFayl ? material : hajmSonlariniTekshir(material, [userText, hujjatMatn, smeta, JSON.stringify(joriy)].join('\n'));
      // Javob o'qildi (savol/izoh bo'lsa ham) — tushunildi. Faqat hech narsa o'qilmasa xom (diagnostika).
      const xom = obj ? undefined : r.text.slice(0, 3000);
      return Response.json({ ok: true, ...out, tushunildi: !!obj, model: r.model, versiya: SMETACHI_VERSIYA, ...(ogohlantirish ? { ogohlantirish } : {}), ...(xom ? { xom } : {}) }, { headers: { 'Cache-Control': 'no-store' } });
    }
    if (so.amal === 'tanla') {
      const started = Date.now();
      const record = (total: number, matched: number, invalidModel = false) => {
        if (typeof ctx.waitUntil === 'function') ctx.waitUntil(studioTanlovSignali(ctx.env, sess.foydalanuvchi_id as number, kompaniyaId,
          { total, matched, invalidModel, elapsedMs: Date.now() - started }));
      };
      const barchasi = sorovlarniTayyorla(so.sorovlar);
      if (!barchasi) return fail('SOROV_INVALID');
      const aniq = new Map(barchasi.flatMap(s => { const t = aniqIshTanla(s); return t ? [[s.id, t] as const] : []; }));
      const sorovlar = barchasi.filter(s => !aniq.has(s.id));
      if (!sorovlar.length) {
        record(barchasi.length, barchasi.length);
        return Response.json({ ok: true, tanlovlar: barchasi.map(s => aniq.get(s.id)), model: 'local' },
          { headers: { 'Cache-Control': 'no-store' } });
      }
      const chaqir = (req: AiRequest) => aiHisobli(ctx.env, sess.foydalanuvchi_id as number, kompaniyaId, 'smeta_ai', 'smeta_ish_tanlash', req);
      // Private work-name evidence and scoped work/resource/coefficient usage are independent lookups.
      const kodlar = [...new Set(sorovlar.flatMap(x => x.nomzodlar.map(n => normaAmaliyotKalit(n.kod))).filter((x): x is string => !!x))].slice(0, 200);
      const [amaliyot, resurs] = await Promise.all([
        amaliyotOqi(ctx.env, sess.foydalanuvchi_id as number, kompaniyaId, sorovlar.map(x => (x.qidiruv ?? []).join(' ') || x.tavsif.slice(0, 200))),
        kodlar.length ? resursAmaliyotiOqi(ctx.env, sess.foydalanuvchi_id, kompaniyaId, kodlar) : null,
      ]);
      const dalillar = resurs ?? {};
      const tajriba: Record<string, NormaTajriba> = {};
      const malumot = sorovlar.map((x, i) => ({ ...x, nomzodlar: x.nomzodlar.map(n => {
        const evidence = dalillar[normaAmaliyotKalit(n.kod) ?? ''];
        const legacyKey = normaKalit(n.kod);
        if (legacyKey && evidence?.kompaniya_ishlari && typeof evidence.kompaniya_obyektlari === 'number') {
          tajriba[legacyKey] = { smeta_soni: evidence.kompaniya_ishlari, obyekt_soni: evidence.kompaniya_obyektlari,
            kompaniya_soni: 1, studio_soni: 0,
            koeflar: (evidence.koeflar ?? []).filter(c => c.kompaniya > 0).map(c => ({ koef: c.koef, soni: c.kompaniya })) };
        }
        return { ...n, ...(evidence ? { resurs_amaliyoti: evidence } : {}) }; }),
        ...(amaliyot[i]?.length ? { amaliyot: amaliyot[i].map(a => `${a.kod} — ${a.nom} (${a.soni} faol smeta qatori)`) } : {}) }));
      const { r, obj } = await ishonchliChaqir(chaqir,
        { system: TANLOV_TIZIM + ' Resurs va koeffitsient amaliyoti — faol ish qatorlaridagi kuzatuv. Texnik moslik, koeffitsient sharti, sarf yoki narx uchun normativ asos talab qilinadi.', text: `<MALUMOT>\n${JSON.stringify(malumot)}\n</MALUMOT>`, tier: 'fast' as AiTier, temperature: 0, reasoning: TANLOV_FIKR, maxOutputTokens: 3000, jsonSchema: TANLOV_SXEMA },
        ['tanlovlar', 'choices']);
      const modelTanlovlari = new Map(tanlovlarniTekshir(obj, sorovlar).map(t => [t.id, t]));
      const tanlovlar = barchasi.map(s => aniq.get(s.id) ?? modelTanlovlari.get(s.id)!);
      record(tanlovlar.length, tanlovlar.filter(t => t.ishId != null).length, obj === null);
      const xom = tanlovlar.every(x => !x.ishId) ? r.text.slice(0, 2000) : undefined;
      return Response.json({ ok: true, tanlovlar, tajriba, resurs_amaliyoti: dalillar, model: r.model, ...(xom ? { xom } : {}) }, { headers: { 'Cache-Control': 'no-store' } });
    }
    if (so.amal === 'narx_tanla') {
      const sorovlar = narxSorovlariniTayyorla(so.sorovlar);
      if (!sorovlar) return fail('SOROV_INVALID');
      const hudud = clip(so.hudud, 80);
      const chaqir = (req: AiRequest) => aiHisobli(ctx.env, sess.foydalanuvchi_id as number, kompaniyaId, 'smeta_ai', 'smeta_narx_tanlash', req);
      const by = new Map<string, ReturnType<typeof exactPriceChoice>>();
      const primary: NarxSorovi[] = [], utility: NarxSorovi[] = [];
      for (const s of sorovlar) {
        const lane = ctx.env.SMETA_AI_UTILITY_ENABLED === '0' ? 'primary' : priceLane(s);
        if (lane === 'local') by.set(s.id, exactPriceChoice(s));
        else (lane === 'utility' ? utility : primary).push(s);
      }
      const models: string[] = [];
      const localCount = by.size;
      const primaryCount = primary.length;
      const choose = async (rows: NarxSorovi[], workload: 'utility' | 'primary') => {
        const req: AiRequest = { system: NARX_TANLOV_TIZIM, text: `${hudud ? `Obyekt hududi: ${hudud}\n` : ''}<MALUMOT>\n${JSON.stringify(rows)}\n</MALUMOT>`,
          tier: 'fast', workload, temperature: 0, maxOutputTokens: 5000, jsonSchema: NARX_TANLOV_SXEMA };
        // One helper generation only. Don't pay for repairing a helper before paying for the expert again.
        if (workload === 'utility') {
          try {
            const r = await chaqir(req); models.push(r.model);
            return narxTanlovlariniTekshir(r.finishReason === 'length' ? null : jsonAjrat(r.text, ['tanlovlar', 'choices', 'results']), rows);
          } catch (e) {
            if (e instanceof AiByudjetXatosi) throw e; // No paid escalation past a denied wallet.
            return narxTanlovlariniTekshir(null, rows); // Service failure → same expert path as before.
          }
        }
        const { r, obj } = await ishonchliChaqir(chaqir, req, ['tanlovlar', 'choices', 'results']);
        models.push(r.model);
        return narxTanlovlariniTekshir(obj, rows);
      };
      if (utility.length) {
        const result = await choose(utility, 'utility');
        utility.forEach((s, i) => {
          if (utilityPriceAccepted(s, result[i])) by.set(s.id, result[i]);
          else primary.push(s);
        });
      }
      const escalated = primary.length - primaryCount;
      if (primary.length) for (const t of await choose(primary, 'primary')) by.set(t.id, t);
      return Response.json({ ok: true, tanlovlar: sorovlar.map(s => by.get(s.id)), model: models.at(-1) ?? 'local',
        routing: { local: localCount, utility: utility.length, primary: primary.length, escalated, models } }, { headers: { 'Cache-Control': 'no-store' } });
    }
    if (so.amal === 'koef_tanla') {
      const sharoit = clip(so.sharoit, 2000).trim();
      const raw = Array.isArray(so.sorovlar) ? so.sorovlar.slice(0, 40) as Array<Record<string, unknown>> : [];
      const sorovlar: KoefSorovi[] = raw.map(s => ({ id: clip(s?.id, 60), ish: clip(s?.ish, 400),
        nomzodlar: (Array.isArray(s?.nomzodlar) ? s.nomzodlar : []).slice(0, 40).map(n => ({ kod: clip((n as Record<string, unknown>)?.kod, 40), shart: clip((n as Record<string, unknown>)?.shart, 700) })).filter(n => n.kod) }))
        .filter(s => /^[A-Za-z0-9_-]{1,60}$/.test(s.id) && s.nomzodlar.length);
      if (!sharoit || !sorovlar.length) return fail('SOROV_INVALID');
      const chaqir = (req: AiRequest) => aiHisobli(ctx.env, sess.foydalanuvchi_id as number, kompaniyaId, 'smeta_ai', 'smeta_koef_tanlash', req);
      const { r, obj } = await ishonchliChaqir(chaqir,
        { system: KOEF_TANLOV_TIZIM, text: `Ish sharoiti (foydalanuvchi): ${sharoit}\n<MALUMOT>\n${JSON.stringify(sorovlar)}\n</MALUMOT>`, tier: 'fast' as AiTier, temperature: 0, reasoning: TANLOV_FIKR, maxOutputTokens: 4000, jsonSchema: KOEF_TANLOV_SXEMA },
        ['tanlovlar', 'savol']);
      return Response.json({ ok: true, ...koefTanlovlariniTekshir(obj, sorovlar), model: r.model }, { headers: { 'Cache-Control': 'no-store' } });
    }
    // Sahifa AI yordamchisi (fakt / F2 / buyruq; P15: nazorat / qabul — FAQAT O'QISH, yozuv amali server tomonda tashlanadi).
    // Hisob kodi: `${sahifa}_yordam` (fakt_yordam, f2_yordam, nazorat_yordam, qabul_yordam). Studio agenti bilan bir xil tartib — model o'qish vositalarini so'raydi
    // (brauzer foydalanuvchining o'z ma'lumoti ustida bajaradi) va amallarni faqat TAKLIF qiladi; yozuv — foydalanuvchi tasdig'i bilan.
    if (so.amal === 'sahifa_suhbat') {
      const sahifa = sahifaTuri(so.sahifa);
      const tizim = sahifa ? SAHIFA_TIZIM[sahifa] : undefined;
      if (!sahifa || !tizim) return fail('SAHIFA_INVALID');
      const xabarlar = xabarlarniTayyorla(so.xabarlar);
      if (!xabarlar) return fail('XABAR_INVALID');
      const kontekst = clip(so.kontekst, 20000).trim();
      const natijalar = oqishNatijalari(so.natijalar, sahifa);
      // Oxirgi aylanish: brauzer boshqa vosita bajarmaydi — model javob berishi shart.
      const oxirgi = so.oxirgi === true;
      const text = [
        `<XULOSA>\n${kontekst || 'bo‘sh'}\n</XULOSA>`,
        ...(natijalar.length ? [`<NATIJALAR>\n${natijalar.map(n => `## ${n.vosita}(${n.arg ?? ''})\n${n.natija}`).join('\n\n')}\n</NATIJALAR>`] : []),
        `Suhbat:\n<SUHBAT>\n${xabarlar.map(x => `${x.rol === 'user' ? 'Foydalanuvchi' : 'Yordamchi'}: ${x.matn}`).join('\n')}\n</SUHBAT>`,
        ...(oxirgi ? ["DIQQAT: bu oxirgi aylanish — \"oqish\": [] qaytaring va bor ma'lumot bilan javob bering."] : []),
      ].join('\n\n');
      const chaqir = (req: AiRequest) => aiHisobli(ctx.env, sess.foydalanuvchi_id as number, kompaniyaId, 'smeta_ai', `${sahifa}_yordam`, req);
      const deadline = AbortSignal.timeout(PROMPT_CONTEXT_TIMEOUT_MS);
      const [xotira, men] = await Promise.all([
        xotiraOqi(ctx.env, sess.foydalanuvchi_id, kompaniyaId, false, deadline),
        rpcData(ctx.env, 't2_men_v1', { p_actor_id: sess.foydalanuvchi_id }, deadline).catch(() => null),
      ]);
      /* KIM sessiyadan (t2_men_v1, aktor = sessiya): model «kim so'rayapti» deb so'ramaydi va matndagi da'voga ishonmaydi. */
      const kim = men?.ok ? kimPromptBloki(kimMendan(men.data as never, kompaniyaId, { sahifa })) : '';
      const { r, obj, ogohlantirish } = await ishonchliChaqir(chaqir,
        { system: (kim ? kim + '\n\n' : '') + tizim + xotiraBloklari(xotira), text, tier: 'reasoning' as AiTier, temperature: 0.2, maxOutputTokens: 5000, jsonSchema: sahifaSxema(sahifa) },
        ['javob', 'amallar', 'oqish']);
      const out = sahifaJavobiniTekshir(obj, sahifa);
      if (oxirgi && out.oqish.length) return fail('AYLANISH_TUGADI', 422);
      return Response.json({ ok: true, ...out, tushunildi: !!obj, model: r.model, versiya: SAHIFA_YORDAM_VERSIYA,
        ...(ogohlantirish ? { ogohlantirish } : {}) }, { headers: { 'Cache-Control': 'no-store' } });
    }
    if (so.amal === 'f2_niyat') {
      const matn = clip(so.matn, 2000).trim();
      if (matn.length < 3) return fail('SOROV_INVALID');
      const chaqir = (req: AiRequest) => aiHisobli(ctx.env, sess.foydalanuvchi_id as number, kompaniyaId, 'smeta_ai', 'smeta_f2_niyat', req);
      const { r, obj } = await ishonchliChaqir(chaqir,
        { system: F2_NIYAT_TIZIM, text: `<MATN>\n${matn}\n</MATN>`, tier: 'fast' as AiTier, temperature: 0, reasoning: TANLOV_FIKR, maxOutputTokens: 3000, jsonSchema: F2_NIYAT_SXEMA }, ['niyatlar']);
      return Response.json({ ok: true, niyatlar: f2NiyatlariniTekshir(obj), model: r.model }, { headers: { 'Cache-Control': 'no-store' } });
    }
    if (so.amal === 'ustasi_scope') {
      // AI smeta ustasi (docs/architecture/SMETA_USTASI_V1.md): matn -> Scope (model) -> shablon kengaytirish (kod). Yozuv yo'q (faqat taklif).
      const matn = clip(so.matn, 6000).trim();
      if (matn.length < 10) return fail('SOROV_INVALID');
      // Fayl dalillari keyingi bosqich: hozir qabul qilinmaydi, jim e'tiborsiz qoldirilmaydi.
      if (Array.isArray(so.fayl_idlar) && so.fayl_idlar.length) return fail('FAYL_HALI_YOQ');
      const chaqir = (req: AiRequest) => aiHisobli(ctx.env, sess.foydalanuvchi_id as number, kompaniyaId, 'smeta_ai', 'smeta_ustasi_scope', req);
      const { r, obj } = await ishonchliChaqir(chaqir,
        { system: scopeTizim(XUSUSIY_UY), text: `<MATN>\n${matn}\n</MATN>`, tier: 'reasoning' as AiTier, temperature: 0.1, maxOutputTokens: 3000, jsonSchema: SCOPE_SXEMA },
        ['elementlar', 'olchamlar']);
      const { scope, rad } = scopeTekshir(obj, XUSUSIY_UY, matn);
      const kengaytma = kengaytir(scope, XUSUSIY_UY);
      return Response.json({ ok: true, scope, rad, kengaytma, shablon: { id: XUSUSIY_UY.id, versiya: XUSUSIY_UY.versiya, holat: XUSUSIY_UY.holat }, tushunildi: !!obj, model: r.model },
        { headers: { 'Cache-Control': 'no-store' } });
    }
    if (so.amal === 'xotira') return Response.json({ ok: true, ...(await xotiraOqi(ctx.env, sess.foydalanuvchi_id as number, kompaniyaId, true)) }, { headers: { 'Cache-Control': 'no-store' } });
    if (so.amal === 'xotira_yoz') {
      const daraja = String(so.daraja ?? '');
      if (!['foydalanuvchi', 'kompaniya', 'tizim'].includes(daraja)) return fail('DARAJA_INVALID');
      const r = await rpcData(ctx.env, 't2_smeta_xotira_yoz_v1', { p_actor_id: sess.foydalanuvchi_id, p_kompaniya_id: kompaniyaId, p_daraja: daraja, p_kalit: clip(so.kalit, 80), p_mazmun: clip(so.mazmun, 1500) });
      // Before the three-level memory exists in the database, a company-level lesson still goes to the shared agent memory.
      if (!r.ok && r.status === 502 && daraja === 'kompaniya')
        return Response.json(await rpcData(ctx.env, 't2_agent_xotira_yoz_v1', { p_actor_id: sess.foydalanuvchi_id, p_kompaniya_id: kompaniyaId, p_profil: null, p_kalit: clip(so.kalit, 80), p_mazmun: clip(so.mazmun, 1500) }).then(x => x.data));
      return Response.json(r.data, { status: r.ok ? 200 : r.status });
    }
    // «Nimani eslab qoldim» (20270212013600): ro'yxat / yozish-tuzatish / o'chirish; funksiya yo'q bo'lsa FUNKSIYA_YOQ.
    if (so.amal === 'ai_xotira' || so.amal === 'ai_xotira_yoz' || so.amal === 'ai_xotira_ochir') return await aiXotiraAmal(ctx.env, sess.foydalanuvchi_id, kompaniyaId, so);
    if (so.amal === 'tajriba_yoz') {
      const tanlovlar = (Array.isArray(so.tanlovlar) ? so.tanlovlar.slice(0, 60) : []).map(t => { const x = (t ?? {}) as Record<string, unknown>;
        return { kod: clip(x.kod, 80), tavsif: clip(x.tavsif, 400), birlik: clip(x.birlik, 40), koef: clip(x.koef, 200), manba: x.manba === 'qolda' ? 'qolda' : 'ai' }; }).filter(t => t.kod.length >= 2);
      if (!tanlovlar.length) return fail('SOROV_INVALID');
      const r = await rpcData(ctx.env, 't2_smeta_tajriba_yoz_v1', { p_actor_id: sess.foydalanuvchi_id, p_kompaniya_id: kompaniyaId, p_tanlovlar: tanlovlar });
      return Response.json(r.data, { status: r.ok ? 200 : r.status });
    }
    // Platform price experience (owner 2026-10-17): accepted/rejected sources and the uploaded estimates' practice per resource.
    if (so.amal === 'narx_tajriba') {
      const sorovlar = (Array.isArray(so.sorovlar) ? so.sorovlar.slice(0, 300) : []).map(t => { const x = (t ?? {}) as Record<string, unknown>;
        const narx = Number(x.narx);
        return { resurs: clip(x.resurs, 300), ...(Number.isFinite(narx) && narx >= 0 ? { narx: String(Math.round(narx * 100) / 100) } : {}) }; }).filter(t => t.resurs.includes('|'));
      if (!sorovlar.length) return Response.json({ ok: true, resurslar: {} });
      const r = await rpcData(ctx.env, 't2_narx_tajriba_v1', { p_actor_id: sess.foydalanuvchi_id, p_kompaniya_id: kompaniyaId, p_sorovlar: sorovlar });
      return Response.json(r.data, { status: r.ok ? 200 : r.status, headers: { 'Cache-Control': 'no-store' } });
    }
    if (so.amal === 'narx_tajriba_yoz') {
      const yozuvlar = (Array.isArray(so.yozuvlar) ? so.yozuvlar.slice(0, 200) : []).map(t => { const x = (t ?? {}) as Record<string, unknown>;
        const narx = Number(x.narx);
        return { resurs: clip(x.resurs, 300), manba: clip(x.manba, 300), tur: clip(x.tur, 20), holat: clip(x.holat, 10),
          ...(Number.isFinite(narx) && narx >= 0 ? { narx: String(Math.round(narx * 100) / 100) } : {}) }; })
        .filter(t => t.resurs.includes('|') && t.manba.length >= 2 && ['katalog', 'kp', 'internet', 'qolda'].includes(t.tur) && ['qabul', 'rad'].includes(t.holat));
      if (!yozuvlar.length) return fail('SOROV_INVALID');
      const r = await rpcData(ctx.env, 't2_narx_tajriba_yoz_v1', { p_actor_id: sess.foydalanuvchi_id, p_kompaniya_id: kompaniyaId, p_yozuvlar: yozuvlar });
      return Response.json(r.data, { status: r.ok ? 200 : r.status });
    }
    // Internet price agent (owner 2026-10-17): the last resort for resources no source priced. The model (web search) only
    // CLAIMS a link and a price; every link is opened here and the price/product must be written on the page.
    if (so.amal === 'narx_internet') {
      const sorovlar: InternetSorov[] = (Array.isArray(so.sorovlar) ? so.sorovlar.slice(0, 8) : []).map(t => { const x = (t ?? {}) as Record<string, unknown>;
        return { id: clip(x.id, 60), nom: clip(x.nom, 300), birlik: clip(x.birlik, 30) || null, kat: clip(x.kat, 20) || null }; })
        .filter(s => /^[A-Za-z0-9_-]{1,60}$/.test(s.id) && s.nom.length >= 3 && s.kat !== 'ЧЕЛ');
      if (!sorovlar.length) return fail('SOROV_INVALID');
      const hudud = clip(so.hudud, 80) || null;
      const actor = sess.foydalanuvchi_id as number;
      // Diagnosis 2026-11-05: one web search shared by 8 resources found pages for 6 of 24 — now ONE search per resource
      // (bilingual query, preferred UZ domains, region), in parallel; each priced resource is one metered call.
      const chaqir = (req: AiRequest) => aiHisobli(ctx.env, actor, kompaniyaId, 'smeta_ai', 'smeta_narx_internet', { ...req, model: INTERNET_MODEL, web: { maxResults: INTERNET_NATIJA } });
      const domenlar = await internetDomenlari(ctx.env, actor, kompaniyaId);
      // Monthly cache (Supabase — mutable business data): a repeat within the month is free; `qayta: true` re-searches.
      const kalitlar = sorovlar.map(s => keshKalit(s.nom, s.birlik ?? '', hudud));
      const kesh = so.qayta === true ? new Map<string, InternetNatija>() : await keshOqi(ctx.env, actor, kompaniyaId, kalitlar);
      let model: string = INTERNET_MODEL;
      const yangi: Array<{ kalit: string; natija: InternetNatija }> = [];
      const natijalar: InternetNatija[] = await parallel(sorovlar, 8, async (s, i): Promise<InternetNatija> => {
        const k = kesh.get(kalitlar[i]);
        if (k) return { ...k, id: s.id, kesh: true };
        const { r, obj } = await ishonchliChaqir(chaqir,
          { system: internetTizimMatni(s, hudud, domenlar), text: internetQidiruvMatni(s, hudud),
            tier: 'fast' as AiTier, temperature: 0, reasoning: TANLOV_FIKR, maxOutputTokens: 3000, jsonSchema: INTERNET_NARX_SXEMA }, ['natijalar']);
        model = r.model;
        const d = internetJavobiniTekshir(obj && Array.isArray(obj.natijalar) ? { natijalar: (obj.natijalar as Array<Record<string, unknown>>).map(x => ({ ...x, id: s.id })) } : obj, [s])
          .get(s.id) ?? { davolar: [], izoh: 'model javob bermadi' };
        const manbalar: InternetManba[] = await Promise.all(d.davolar.map(async (v): Promise<InternetManba> => {
          const u = vebUrlTekshir(v.url);
          const bugun = new Date().toISOString().slice(0, 10);
          if (!u.ok) return manbaniBahola(v, s, '', { ok: false, xato: u.xato }, bugun);
          // Any public https page (SSRF-checked, text only, 1 MB, 8 s); its text is scanned by code only, never sent to a model.
          const p = await vebOl(v.url, async () => true, fetch, 200_000);
          return manbaniBahola(v, s, u.domen, p.ok ? { ok: true, url: p.url, matn: p.matn } : { ok: false, xato: p.xato }, bugun);
        }));
        const x = internetXulosa(manbalar, domenlar);
        const natija: InternetNatija = { id: s.id, narx: x.narx, ishonch: x.ishonch, tarqoq: x.tarqoq, manbalar, izoh: d.izoh };
        yangi.push({ kalit: kalitlar[i], natija });
        return natija;
      });
      if (yangi.length) await keshYoz(ctx.env, actor, kompaniyaId, yangi);
      return Response.json({ ok: true, natijalar, model }, { headers: { 'Cache-Control': 'no-store' } });
    }
    // Preferred internet price domains (company-editable; the default list when nothing is saved).
    if (so.amal === 'narx_domenlar') {
      if (Array.isArray(so.domenlar) || typeof so.domenlar === 'string') {
        const domenlar = domenlarniTozala(so.domenlar);
        const r = await rpcData(ctx.env, 't2_narx_internet_domen_yoz_v1', { p_actor_id: sess.foydalanuvchi_id, p_kompaniya_id: kompaniyaId, p_domenlar: domenlar }).catch(() => null);
        if (!r?.ok) return fail('DOMEN_YOZILMADI', r?.status ?? 503, 'Domenlar saqlanmadi (migratsiya qo‘llanmagan bo‘lishi mumkin)');
        return Response.json({ ok: true, domenlar, sukut: false }, { headers: { 'Cache-Control': 'no-store' } });
      }
      const saqlangan = await domenOqi(ctx.env, sess.foydalanuvchi_id as number, kompaniyaId);
      return Response.json({ ok: true, domenlar: saqlangan ?? [...UZ_DOMENLAR_SUKUT], sukut: saqlangan == null }, { headers: { 'Cache-Control': 'no-store' } });
    }
    if (so.amal === 'kp_oqi') {
      const f = (so.fayl ?? null) as { mimeType?: unknown; data?: unknown } | null;
      const matn = clip(so.matn, 120_000).trim();
      const fayl = f && typeof f.mimeType === 'string' && typeof f.data === 'string' && /^(image\/(png|jpeg|webp)|application\/pdf)$/.test(f.mimeType) && /^[A-Za-z0-9+/=]+$/.test(f.data.slice(0, 200))
        ? { mimeType: f.mimeType, data: f.data } : null;
      if (!fayl && !matn) return fail('KP_FAYL_INVALID');
      const chaqir = (req: AiRequest) => aiHisobli(ctx.env, sess.foydalanuvchi_id as number, kompaniyaId, 'smeta_ai', 'smeta_kp_oqish', req);
      const { r, obj } = await ishonchliChaqir(chaqir,
        { system: KP_OQISH_TIZIM, text: matn ? `<HUJJAT>\n${matn}\n</HUJJAT>` : 'Ilova qilingan hujjatni o‘qing.', ...(fayl ? { attachment: fayl } : {}),
          tier: 'fast' as AiTier, temperature: 0, reasoning: TANLOV_FIKR, maxOutputTokens: 16000, jsonSchema: KP_SXEMA },
        ['qatorlar', 'nds_holati']);
      return Response.json({ ok: true, kp: kpJavobiniTekshir(obj), model: r.model }, { headers: { 'Cache-Control': 'no-store' } });
    }
    return fail('AMAL_INVALID');
  } catch (e) {
    if (e instanceof AiByudjetXatosi) return fail(e.kod, 402, e.xabar);
    const p = aiPublicError(e);
    return fail(p.code === 'not_configured' ? 'AI_NOT_CONFIGURED' : 'AI_UNAVAILABLE', 503, p.message);
  }
};
