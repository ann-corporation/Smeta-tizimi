import { SESSIYA_MUDDAT_MS, type Sess } from './auth';
import { supabaseBaseUrl } from './supabase-url';
import { sbMuddat, sbUrinish, SbTimeoutError } from './sb-fetch';

/** Ruxsat talabi: |b — bittasi yetarli (masalan naryad «bajarildi»: usta self.work.write YOKI prorab smeta.write). Oddiy nom — aynan shu. */
export const ruxsatBormi = (list: readonly string[] | undefined, permission: string): boolean => !!list && permission.split('|').some((p) => list.includes(p));

const WRITERS = new Set(['superadmin', 'admin', 'boss', 'pto', 'prorab', 'bugalter']);
/** All resolved target companies must authorize the write, even without a body company_id. */
export function mayWriteCompanies(sess: Sess, companyIds: readonly number[], permission?: string): boolean {
  if (!sess.kompaniyalar) return false;
  /* Nishonsiz buyruq (masalan shaxsiy taklif kodi): aniq ruxsat berilgan bo'lsa rol nomi emas, shu ruxsat hal qiladi. */
  if (!companyIds.length) return sess.kompaniyalar.some(a => permission && sess.permissionsByCompany ? ruxsatBormi(sess.permissionsByCompany[a.kompaniya_id], permission) : WRITERS.has(a.rol));
  return companyIds.every(id => sess.kompaniyalar!.some(a => a.kompaniya_id === id && (permission && sess.permissionsByCompany ? ruxsatBormi(sess.permissionsByCompany[id], permission) : WRITERS.has(a.rol))));
}

/** Egasi 2026-10-21: «PTO bo'lib kirgan bo'lsam tizim eslab qolishi yetarli — Jarvis'ga har so'rovda qayta tekshirish
 *  ortiqcha». DB vakolati (t2_men_v1) shu isolate xotirasida qisqa muddat saqlanadi. Cookie'dagi rolga ishonilmaydi —
 *  kesh faqat DB javobidan; rol olib tashlansa ko'pi bilan VAKOLAT_KESH_MS ichida kuchga kiradi. Xato javob keshlanmaydi. */
export const VAKOLAT_KESH_MS = 60_000;
type Vakolat = Pick<Sess, 'rol' | 'kompaniyalar' | 'permissionsByCompany' | 'explicitDenialsByCompany' | 'modullarOffByCompany'>;
/** `bekor` — t2_foydalanuvchi.sessiya_bekor_dan (ms). Kesh bilan birga saqlanadi, shunda keshdan o'qilganda ham amal qiladi. */
const vakolatKesh = new Map<number, { vaqt: number; qiymat: Vakolat; bekor?: number; azolik: AzoKompaniya[] }>();
/** Haqiqiy faol a'zolik (t2_men_v1.azoliklar). `context_kompaniyalar` dan farqi: superadmin uchun ham BARCHA kompaniya emas. */
export type AzoKompaniya = { kompaniya_id: number; nom: string; rol: string };
/** `doira: 'azolik'` sessiyasi: superadmin oddiy a'zoga aylanadi — a'zo bo'lmagan kompaniya va platforma huquqi yo'q. */
function doiraQolla(s: Sess, azolik: readonly AzoKompaniya[]): Sess {
  if (s.doira !== 'azolik' || s.rol !== 'superadmin') return s;
  const ochiq = new Set((s.kompaniyalar ?? []).map((k) => k.kompaniya_id));
  const kompaniyalar = azolik.filter((a) => ochiq.has(a.kompaniya_id))
    .map((a) => ({ kompaniya_id: a.kompaniya_id, rol: a.rol === 'superadmin' ? 'boss' : a.rol }));
  const faqat = <T>(m: Record<number, T> | undefined) => m && Object.fromEntries(kompaniyalar.filter((k) => k.kompaniya_id in m).map((k) => [k.kompaniya_id, m[k.kompaniya_id]]));
  return { ...s, toraytirilgan: true, rol: (kompaniyalar[0]?.rol as Sess['rol']) ?? 'rahbar', kompaniyalar, permissionsByCompany: faqat(s.permissionsByCompany),
    explicitDenialsByCompany: faqat(s.explicitDenialsByCompany), modullarOffByCompany: faqat(s.modullarOffByCompany) };
}
/** Foydalanuvchining a'zo kompaniyalari (nomi bilan) — shu isolate keshidan; kesh yo'q/eskirgan bo'lsa null. */
export function azoKompaniyalarKeshdan(foydalanuvchiId: number): readonly AzoKompaniya[] | null {
  const k = vakolatKesh.get(foydalanuvchiId);
  return k && Date.now() - k.vaqt < VAKOLAT_KESH_MS ? k.azolik : null;
}
/** Soat siljishi uchun yumshatish: cookie bekor qilishdan 2 soniya oldin chiqarilgan bo'lsa ham yaroqli deb sanaladi. */
export const SESSIYA_BEKOR_TOLERANS_MS = 2000;
/** Sessiya chiqarilgan vaqt (iat) = exp − SESSIYA_MUDDAT_MS. Bekor qilish vaqtidan oldin bo'lsa — sessiya bekor. */
export function sessiyaBekorQilingan(sess: Pick<Sess, 'exp'>, bekor: number | undefined): boolean {
  if (bekor == null || !Number.isFinite(bekor)) return false;
  return sess.exp - SESSIYA_MUDDAT_MS + SESSIYA_BEKOR_TOLERANS_MS < bekor;
}
/** Sessiya ANIQ yaroqsiz (bekor qilingan yoki hisob faol emas/birlashtirilgan) — vaqtinchalik DB xatosidan farqi:
 *  bunday holatda javob 401 bo'lishi kerak (qayta kirish), 503 emas (qayta urinish). Kalit — roleAuthority'ga berilgan sess obyekti. */
const yaroqsizSessiyalar = new WeakSet<object>();
/** `sekin` - DB muddatida javob bermadi (rad EMAS, ruxsat ham emas). `men` - shu o'qishning xom javobi (kesh qilinmaydi). */
type DbVakolat = { authority: Sess | null; bekor?: number; yaroqsiz?: boolean; azolik?: AzoKompaniya[]; sekin?: boolean; men?: unknown };
type UchishYozuv = { t0: number; p: Promise<DbVakolat>; qaytasiz: boolean };
const sekinSessiyalar = new WeakSet<object>();
/** roleAuthority null qaytarganda: sababi DB sekinligimi (javobga `sekin: true` belgisi). */
export function sessiyaSekinmi(sess: object | null | undefined): boolean { return !!sess && sekinSessiyalar.has(sess); }
export type VakolatTanlov = {
  /** true - muddat o'tsa shlyuz jim qayta urinmaydi, «sekin» belgisi qaytadi (klient ramka ustida kutishni ko'rsatadi). */
  sekinQaytasiz?: boolean;
  /** Shu chaqiruvda DB dan yangi o'qilgan t2_men_v1 javobi (keshdan olinsa chaqirilmaydi). */
  men?: (j: unknown) => void;
};
const vakolatUchishda = new Map<number, UchishYozuv>();
export const AUTHORITY_UMUMIY_MUDDAT_MS = 12_000;
/** Qo'shilgan so'rov umumiy va'dani O'Z taymeri bilan (qolgan muddat + zaxira) kutadi: odatda umumiy va'da o'zi avval hal
 *  bo'ladi; faqat yaratgan so'rov uzilib, uning taymeri o'lgan bo'lsa shu taymer ishlaydi va so'rov o'zi yangidan so'raydi. */
export const AUTHORITY_QOSHILISH_ZAXIRA_MS = 500;
export function sessiyaYaroqsizmi(sess: object | null | undefined): boolean { return !!sess && yaroqsizSessiyalar.has(sess); }
/** Yaroqsiz sessiya uchun yagona javob: 401 + cookie tozalanadi. */
export function yaroqsizSessiyaJavob(): Response {
  return Response.json({ ok: false, code: 'SESSIYA_YAROQSIZ', error: 'Sessiya yopilgan. Tizimga qayta kiring.' },
    { status: 401, headers: { 'Set-Cookie': 'sess=; HttpOnly; Secure; SameSite=Lax; Path=/; Max-Age=0', 'Cache-Control': 'no-store' } });
}
export function vakolatKeshTozala(foydalanuvchiId?: number) { if (foydalanuvchiId == null) vakolatKesh.clear(); else vakolatKesh.delete(foydalanuvchiId); }

/** DB authority (keshlangan, ≤60 s); signed login role is not a live permission. */
export async function roleAuthority(sess: Sess, env: { SUPABASE_URL: string; SUPABASE_KEY: string }, tanlov: VakolatTanlov = {}): Promise<Sess | null> {
  if (!Number.isSafeInteger(sess.foydalanuvchi_id) || !sess.foydalanuvchi_id) return null;
  const id = sess.foydalanuvchi_id as number;
  const k = vakolatKesh.get(id);
  if (k && Date.now() - k.vaqt < VAKOLAT_KESH_MS) {
    if (sessiyaBekorQilingan(sess, k.bekor)) { yaroqsizSessiyalar.add(sess); return null; }
    return doiraQolla({ ...sess, ...k.qiymat }, k.azolik);
  }
  // Single-flight: bir sahifa yuklanishi o'nlab parallel /api so'rov yuboradi; kesh sovuq bo'lsa har biri alohida t2_men_v1
  // (~200 ms DB) chaqirardi. Endi bir foydalanuvchi uchun bitta uchishdagi so'rov hammaga umumiy; xato ham umumiy, keshlanmaydi.
  // ⚠️ L0 2026-12-17 (prod hodisa): Workers'da va'dani YARATGAN so'rov uzilsa (mijoz bekor qildi), uning fetch va taymerlari
  // ham bekor bo'ladi — umumiy va'da HECH QACHON hal bo'lmaydi va .finally ishlamaydi. Natija: shu foydalanuvchining shu
  // isolate'dagi barcha keyingi so'rovlari cheksiz osilardi. Endi: (1) eskirgan yozuv vaqt bo'yicha almashtiriladi;
  // (2) qo'shilgan har so'rov O'Z taymeri bilan kutadi va muddat o'tsa o'zi yangidan so'raydi.
  const yangiUchish = (): UchishYozuv => {
    const y: UchishYozuv = { t0: Date.now(), p: undefined as unknown as Promise<DbVakolat>, qaytasiz: !!tanlov.sekinQaytasiz };
    y.p = sbMuddat('t2_men_v1', roleAuthorityDb(sess, env, !!tanlov.sekinQaytasiz), AUTHORITY_UMUMIY_MUDDAT_MS)
      .catch((): DbVakolat => ({ authority: null, sekin: true })) // fail closed: timeout = vakolat yo'q (503), hech qachon ruxsat emas
      .finally(() => { if (vakolatUchishda.get(id) === y) vakolatUchishda.delete(id); });
    vakolatUchishda.set(id, y);
    return y;
  };
  let y = vakolatUchishda.get(id);
  if (y && Date.now() - y.t0 >= AUTHORITY_UMUMIY_MUDDAT_MS) { vakolatUchishda.delete(id); y = undefined; }
  let natija: DbVakolat;
  if (!y) natija = await yangiUchish().p;
  else {
    const bor = y;
    const qolgan = Math.max(1000, AUTHORITY_UMUMIY_MUDDAT_MS - (Date.now() - bor.t0) + AUTHORITY_QOSHILISH_ZAXIRA_MS);
    natija = await sbMuddat('t2_men_v1', bor.p, qolgan).catch((): Promise<DbVakolat> => {
      if (vakolatUchishda.get(id) === bor) vakolatUchishda.delete(id);
      return yangiUchish().p;
    });
    /* Qayta urinmaydigan so'rovga qo'shilib «sekin» olgan oddiy so'rov o'z qayta urinishli o'qishini saqlaydi. */
    if (natija.sekin && bor.qaytasiz && !tanlov.sekinQaytasiz) natija = await (vakolatUchishda.get(id) ?? yangiUchish()).p;
  }
  const { authority: yangi, bekor, yaroqsiz, azolik = [] } = natija;
  if (natija.sekin) sekinSessiyalar.add(sess);
  if (natija.men !== undefined) tanlov.men?.(natija.men);
  if (yaroqsiz) yaroqsizSessiyalar.add(sess);
  if (yangi) {
    if (vakolatKesh.size > 5000) vakolatKesh.clear();
    vakolatKesh.set(id, { vaqt: Date.now(), qiymat: { rol: yangi.rol, kompaniyalar: yangi.kompaniyalar, permissionsByCompany: yangi.permissionsByCompany, explicitDenialsByCompany: yangi.explicitDenialsByCompany, modullarOffByCompany: yangi.modullarOffByCompany }, bekor, azolik });
  } else vakolatKesh.delete(id);
  if (yangi && sessiyaBekorQilingan(sess, bekor)) { yaroqsizSessiyalar.add(sess); return null; }
  // Umumiy natija boshqa sessiya obyektidan yasalgan bo'lishi mumkin: faqat vakolat maydonlari olinadi, qolgani — shu so'rovning o'z sessiyasi.
  return yangi ? doiraQolla({ ...sess, rol: yangi.rol, kompaniyalar: yangi.kompaniyalar, permissionsByCompany: yangi.permissionsByCompany, explicitDenialsByCompany: yangi.explicitDenialsByCompany, modullarOffByCompany: yangi.modullarOffByCompany }, azolik) : null;
}

async function roleAuthorityDb(sess: Sess, env: { SUPABASE_URL: string; SUPABASE_KEY: string }, sekinQaytasiz: boolean): Promise<DbVakolat> {
  try {
    // Timeout 5 s + 1 qayta urinish (t2_men_v1 — idempotent o'qish). Timeout/tarmoq xatosi catch ga tushadi → authority: null →
    // chaqiruvchilar 503 AUTHORITY_UNAVAILABLE qaytaradi (FAIL CLOSED: hech qachon «ruxsat» yoki sukut rol emas).
    const jav = await sbUrinish('t2_men_v1', async (signal) => {
      const r = await fetch(supabaseBaseUrl(env.SUPABASE_URL) + '/rest/v1/rpc/t2_men_v1', {
        method: 'POST', headers: { apikey: env.SUPABASE_KEY, Authorization: 'Bearer ' + env.SUPABASE_KEY, 'Content-Type': 'application/json' },
        body: JSON.stringify({ p_actor_id: sess.foydalanuvchi_id }), signal,
      });
      return r.ok ? await r.json() : null;
    }, { timeoutQayta: !sekinQaytasiz });
    if (!jav) return { authority: null };
    const j = jav as { ok?: boolean; platform_role?: string; foydalanuvchi?: { holat?: string; sessiya_bekor_dan?: string | null }; context_kompaniyalar?: { kompaniya_id: number; effective_role: string; permissions?: string[]; explicit_denials?: string[]; modullar_off?: string[] }[]; azoliklar?: { kompaniya_id: number; nom?: string; rol: string; faol?: boolean }[] };
    // Hisob bazada yo'q yoki boshqa hisobga birlashtirilgan (t2_men_v1 → ACTOR_NOT_FOUND) — cookie yaroqsiz, vaqtinchalik
    // xato emas: 401 + cookie tozalash (aks holda eski «admin» cookie'si bilan 503 «Server bilan aloqa yo'q» da qotib qoladi).
    if (!j.ok) return j && (j as { code?: string }).code === 'ACTOR_NOT_FOUND' ? { authority: null, yaroqsiz: true } : { authority: null };
    // Hisob topildi, lekin faol emas (bloklangan yoki boshqa hisobga birlashtirilgan) — vaqtinchalik xato emas.
    if (j.foydalanuvchi?.holat && j.foydalanuvchi.holat !== 'faol') return { authority: null, yaroqsiz: true };
    if (j.foydalanuvchi?.holat !== 'faol') return { authority: null };
    const bekorMs = j.foydalanuvchi?.sessiya_bekor_dan ? Date.parse(j.foydalanuvchi.sessiya_bekor_dan) : NaN; // maydon yo'q (eski DB) → NaN → cheklov yo'q
    const bekor = Number.isFinite(bekorMs) ? bekorMs : undefined;
    // Older DB response remains least-privilege: never trust cookie superadmin.
    const superadmin = j.platform_role === 'superadmin';
    const kompaniyalar = j.context_kompaniyalar?.map(k => ({ kompaniya_id: k.kompaniya_id, rol: k.effective_role }))
      ?? j.azoliklar?.filter(a => a.faol !== false).map(a => ({ kompaniya_id: a.kompaniya_id, rol: a.rol })) ?? [];
    if (!superadmin && kompaniyalar.some(k => k.rol === 'superadmin')) return { authority: null };
    const contexts = j.context_kompaniyalar;
    const authority: Sess = { ...sess, rol: superadmin ? 'superadmin' : (kompaniyalar[0]?.rol as Sess['rol'] ?? 'rahbar'), kompaniyalar,
      permissionsByCompany: contexts?.every(k => Array.isArray(k.permissions)) ? Object.fromEntries(contexts.map(k => [k.kompaniya_id,k.permissions!])) : undefined,
      explicitDenialsByCompany: contexts ? Object.fromEntries(contexts.map(k=>[k.kompaniya_id,k.explicit_denials ?? []])) : undefined,
      // T4: faqat DB aniq qaytargan bo'lsa (eski javobda maydon yo'q → cheklov yo'q).
      modullarOffByCompany: contexts?.some(k => Array.isArray(k.modullar_off)) ? Object.fromEntries(contexts.map(k => [k.kompaniya_id, Array.isArray(k.modullar_off) ? k.modullar_off : []])) : undefined };
    const azolik = (j.azoliklar ?? []).filter(a => a.faol !== false).map(a => ({ kompaniya_id: a.kompaniya_id, nom: String(a.nom ?? ''), rol: a.rol }));
    return { authority, bekor, azolik, men: j };
  } catch (e) { return { authority: null, sekin: e instanceof SbTimeoutError }; }
}
