/**
 * SUBPUDRATCHI PRORABI: hajm bor, narx yo'q (egasi qarori 2026-12-31).
 * Kelishuvdan tug'ilgan obyektda (oyna, t2_sub_qamrov.oyna_obyekt_id) smeta narxi = bosh pudratchi bilan kelishilgan narx. Prorab rolida `narx.read`
 * bor va u kompaniyaning O'Z obyektlarida o'zgarmaydi; shu obyektlarda esa server narxni bermaydi. `financial.read` berilgan prorabga cheklov yo'q
 * (rahbar alohida ruxsat bilan ochadi). Bazadagi juftligi: `_t2_sub_pul_korinadi_v1` (20270303190000).
 *
 * Qoida: RUXSAT RO'YXATI (oyna-narx-royxat.ts). Ro'yxatda yo'q yo'l yopiq; hajm kerak bo'lgan yo'lda pul null + `narx_yopiq`.
 * Qo'shimcha DB so'rovi faqat shu rolga (60 s kesh); o'qib bo'lmasa — yopiq (503).
 */
import type { Sess } from './auth';
import { supabaseBaseUrl } from './supabase-url';
import { OYNA_PULSIZ_JADVAL, oynaQaror } from './oyna-narx-royxat';

type Env = { SUPABASE_URL: string; SUPABASE_KEY: string };
const KESH_MS = 60_000;
const kesh = new Map<number, { vaqt: number; idlar: number[] }>();
export const oynaKeshTozala = () => kesh.clear();

/** Kompaniyaning oyna obyektlari; `null` = o'qib bo'lmadi. Modul bazada yo'q (404) = oyna yo'q. */
async function oynalar(env: Env, kompaniya: number): Promise<number[] | null> {
  const k = kesh.get(kompaniya);
  if (k && Date.now() - k.vaqt < KESH_MS) return k.idlar;
  try {
    const r = await fetch(supabaseBaseUrl(env.SUPABASE_URL) + `/rest/v1/t2_sub_qamrov?sub_kompaniya_id=eq.${kompaniya}&oyna_obyekt_id=not.is.null&select=oyna_obyekt_id&limit=1000`,
      { headers: { apikey: env.SUPABASE_KEY, Authorization: 'Bearer ' + env.SUPABASE_KEY } });
    if (!r.ok && r.status !== 404) return null;
    const idlar = r.ok ? ((await r.json()) as { oyna_obyekt_id: number }[]).map((x) => Number(x.oyna_obyekt_id)).filter((x) => Number.isSafeInteger(x) && x > 0) : [];
    if (kesh.size > 2000) kesh.clear();
    kesh.set(kompaniya, { vaqt: Date.now(), idlar });
    return idlar;
  } catch { return null; }
}

const R_BOSH = (env: Env) => ({ headers: { apikey: env.SUPABASE_KEY, Authorization: 'Bearer ' + env.SUPABASE_KEY } });
const PULLI_RUXSAT = /^(narx|smeta|f2)\./;
const raqam = (v: unknown): number | null => { const n = typeof v === 'number' ? v : typeof v === 'string' && /^\s*\d+\s*$/.test(v) ? Number(v) : NaN; return Number.isSafeInteger(n) && n > 0 ? n : null; };

type NishonJadval = 't2_obyekt' | 't2_akt' | 't2_qator';
const OXIR = '(_?id|_?ids|_?idlar|lar)?';
const NISHON_KALITI: ReadonlyArray<readonly [RegExp, NishonJadval]> = [
  [new RegExp(`(^|_)(obyekt|object)${OXIR}$`, 'i'), 't2_obyekt'],
  [/(^|_)akt(_?id|_?ids|_?idlar)$/i, 't2_akt'],
  [/(^|_)(qator|bolim|razdel)(_?id|_?ids|_?idlar|_a|_b)$/i, 't2_qator'],
];
const nishonJadvali = (kalit: string): NishonJadval | null => NISHON_KALITI.find(([re]) => re.test(kalit))?.[1] ?? null;
/** Bir so'rovdagi qatorlar shu sondan ko'p bo'lsa (katta F-2 qoralamasi) obyekt yoki akt raqami majburiy. */
const QATOR_CHEGARA = 1000;

export type OynaNishonlar = { idlar: Record<NishonJadval, Set<number>>; kalitlar: Set<string>; nomalum: boolean };
/** So'rovda tilga olingan HAMMA obyekt, akt va qator: tana (ichma-ich), manzil parametrlari va `filtr` ning har bo'lagi. Bittasi ham tashlab ketilmaydi. */
export function oynaNishonlar(tana: Record<string, unknown>, q: URLSearchParams): OynaNishonlar {
  const n: OynaNishonlar = { idlar: { t2_obyekt: new Set(), t2_akt: new Set(), t2_qator: new Set() }, kalitlar: new Set(), nomalum: false };
  const qosh = (kalit: string, v: unknown) => {
    const jadval = nishonJadvali(kalit);
    if (!jadval || v == null || v === '') return;
    const royxat = Array.isArray(v) ? v : typeof v === 'string' && /^\s*\d+(\s*,\s*\d+)+\s*$/.test(v) ? v.split(',') : [v];
    for (const x of royxat) { const id = raqam(x); if (id) { n.idlar[jadval].add(id); n.kalitlar.add(kalit); } }
  };
  const yur = (v: unknown, chuqurlik: number) => {
    if (!v || typeof v !== 'object') return;
    if (chuqurlik > 8) { n.nomalum = true; return; }
    if (Array.isArray(v)) { for (const x of v) yur(x, chuqurlik + 1); return; }
    for (const [k, x] of Object.entries(v)) { qosh(k, x); yur(x, chuqurlik + 1); }
  };
  yur(tana, 0);
  q.forEach((v, k) => qosh(k, v));
  for (const bolak of String(tana.filtr && typeof tana.filtr === 'string' ? tana.filtr : '').split('&')) {
    const i = bolak.indexOf('='); if (i < 0 || !nishonJadvali(bolak.slice(0, i))) continue;
    const m = /^(?:eq\.(\d+)|in\.\(([\d,]+)\))$/.exec(bolak.slice(i + 1));
    if (m) qosh(bolak.slice(0, i), m[1] ?? m[2].split(',')); else n.nomalum = true; // gt, neq, not... - qaysi obyekt ekani noma'lum
  }
  return n;
}

/** Hamma nishon yopiq bo'lmagan obyektdanmi. `true` - ha; `false` - yo'q yoki aniqlab bo'lmaydi; `null` - bazadan o'qib bo'lmadi. */
async function ozObyektimi(env: Env, n: OynaNishonlar, yopiq: ReadonlySet<number>): Promise<boolean | null> {
  const { t2_obyekt: ob, t2_akt: akt, t2_qator: qator } = n.idlar;
  if (n.nomalum || !(ob.size + akt.size + qator.size) || ob.size + akt.size > 500) return false;
  if ([...ob].some((x) => yopiq.has(x))) return false;
  if (qator.size > QATOR_CHEGARA && !(ob.size + akt.size)) return false;
  for (const [jadval, idlar] of [['t2_akt', [...akt]], ['t2_qator', [...qator].slice(0, QATOR_CHEGARA)]] as const) {
    for (let i = 0; i < idlar.length; i += 200) {
      const bolak = idlar.slice(i, i + 200);
      try {
        const r = await fetch(`${supabaseBaseUrl(env.SUPABASE_URL)}/rest/v1/${jadval}?id=${bolak.length === 1 ? `eq.${bolak[0]}` : `in.(${bolak.join(',')})`}&select=obyekt_id&limit=${bolak.length}`, R_BOSH(env));
        if (!r.ok) return null;
        const q = (await r.json()) as { obyekt_id: number | null }[];
        if (q.length < bolak.length || q.some((x) => !x.obyekt_id || yopiq.has(Number(x.obyekt_id)))) return false; // topilmagan yoki obyektsiz - o'ziniki emas
      } catch { return null; }
    }
  }
  return true;
}

/** Odam prorab bo'lgan va pul huquqi alohida berilmagan kompaniyalar (bazaga bormaydi). */
export const oynaKompaniyalari = (a: Sess): number[] => (a.rol === 'superadmin' || !a.permissionsByCompany ? []
  : (a.kompaniyalar ?? []).filter((k) => k.rol === 'prorab' && !a.permissionsByCompany![k.kompaniya_id]?.includes('financial.read')).map((k) => k.kompaniya_id));

export type OynaNatija = 'ok' | 'rad' | 'ai' | 'xato' | 'niqob';
/**
 * Darvozada bir marta, hamma yo'l uchun (SCOPED_APIS da bo'lmaganlari ham). Ro'yxat - oyna-narx-royxat.ts; unda yo'q narsa yopiq.
 * `niqob` - ishlovchi javobidan `niqobJavob` o'tkaziladi. `authority` faqat TORAYADI, hech qachon kengaymaydi.
 */
export async function oynaNarxCheklov(env: Env, authority: Sess, p: { api: string; method: string; ruxsat: string; tana: Record<string, unknown>; q: URLSearchParams }): Promise<OynaNatija> {
  const kidlar = oynaKompaniyalari(authority);
  if (!kidlar.length) return 'ok';
  const pulliRuxsat = p.ruxsat.split('|').some((x) => PULLI_RUXSAT.test(x));
  const qaror = oynaQaror(p.api, { method: p.method, tana: p.tana, q: p.q, pulliRuxsat });
  if (qaror.tur === 'ochiq' && p.api !== 'ai-savol') return 'ok';
  const royxat = await Promise.all(kidlar.map((k) => oynalar(env, k)));
  // Hajm yozish (fakt) kelishuv ro'yxati o'qilmasa ham to'xtamaydi: javobi pulsiz qaytadi.
  if (royxat.some((x) => x === null)) return p.api === 'sb-yoz' && !pulliRuxsat ? 'niqob' : 'xato';
  const yopiqKomp = kidlar.filter((_, i) => royxat[i]!.length);
  const yopiq = (royxat as number[][]).flat();
  if (!yopiq.length) return 'ok';
  authority.narxYopiqObyektlar = yopiq; authority.narxYopiqKompaniyalar = yopiqKomp;
  if (qaror.tur === 'ochiq' || qaror.tur === 'jadval') return 'ok'; // jadval qatorlari sb.ts da yopiladi (oynaJadval)
  const n = oynaNishonlar(p.tana, p.q);
  const oz = await ozObyektimi(env, n, new Set(yopiq));
  if (oz === null) return 'xato';
  if (qaror.tur === 'obyekt' && oz && qaror.kalit.some((k) => n.kalitlar.has(k))) return 'ok';
  // Boshqa kompaniyasida (u yerda prorab emas) ishlayotgan odam: ishlovchi faqat shu kompaniyani o'qiydi.
  if ('kompaniya' in qaror && qaror.kompaniya) {
    const manba = p.method === 'GET' ? p.q.getAll('kompaniya_id') : [p.tana.kompaniya_id, ...p.q.getAll('kompaniya_id')];
    const komp = manba.filter((x) => x != null && x !== '').map(raqam);
    const nishonsiz = !n.nomalum && !(n.idlar.t2_obyekt.size + n.idlar.t2_akt.size + n.idlar.t2_qator.size);
    if (komp.length && komp.every((x) => x !== null && !yopiqKomp.includes(x)) && (oz || nishonsiz)) return 'ok';
  }
  if (qaror.tur === 'yopiq') return qaror.ai ? 'ai' : 'rad';
  if (qaror.tur === 'obyekt' && qaror.boshqa === 'yopiq') return 'rad';
  return 'niqob';
}

/** Ishlovchiga beriladigan vakolat: narx, smeta, F-2 huquqlarisiz (o'zi ruxsatga qarab summa qo'shadigan handlerlar uchun). */
export const oynaTorayt = (a: Sess): Sess => ({ ...a, permissionsByCompany: { ...a.permissionsByCompany,
  ...Object.fromEntries((a.narxYopiqKompaniyalar ?? []).map((k) => [k, (a.permissionsByCompany?.[k] ?? []).filter((x) => !PULLI_RUXSAT.test(x))])) } });

/* ───────── Qattiq niqob: raqam faqat hajm / soni / id kalitida qoladi, qolgan har raqam null ───────── */
const RAQAM_OCHIQ = /^(id|soni|jami_soni|hajm|norma|miqdor|versiya|daraja|tartib|raund|limit|offset|total_rows|status|ms|oy|oy_son|yil|kun|kunlar|soat|brigada|smena|lat|lng|hajm_\w+|size_bytes|zip_olcham)$|_(id|ids|idlar|hajm|hajmi|soni|kun|soat|qty|versiya|foydalanuvchi)$|Id$/i;
const MATN_OCHIQ = /^(raqam|kod|shifr|nom|nomi|razdel|poz|telefon|inn|stir|oy|davr|sana|kalit|token)$|_(raqam|kod|nom|nomi|sana|vaqt|telefon|inn|stir)$/i;
const RAQAMLI_MATN = /^\s*-?\d[\d\s.,'\u00a0]*\s*$/;
export const pulMatniTozala = (s: string): string => s
  .replace(/-?\d[\d\s.,\u00a0]*(?:\s*(?:mln|mlrd|млн|млрд|ming|тыс)\.?)?\s*(?:so['‘’ʻʼ`]?m|сум|сўм|UZS)/giu, '—')
  .replace(/((?:summa|narx|jami|maosh|сумма|цена)\w*["']?\s*[=:]\s*["']?)-?\d[\d\s.,]*/giu, '$1—');
export function niqobQattiq(v: unknown, kalit = ''): unknown {
  if (typeof v === 'number') return RAQAM_OCHIQ.test(kalit) ? v : null;
  if (typeof v === 'string') return RAQAMLI_MATN.test(v) ? (RAQAM_OCHIQ.test(kalit) || MATN_OCHIQ.test(kalit) ? v : null) : pulMatniTozala(v);
  if (Array.isArray(v)) return v.map((x) => niqobQattiq(x, kalit));
  if (!v || typeof v !== 'object') return v;
  return Object.fromEntries(Object.entries(v as Record<string, unknown>).map(([k, x]) => [k, niqobQattiq(x, k)]));
}
/** Ishlovchi javobi: JSON - qattiq niqobdan o'tadi; boshqa turdagi javob (fayl, matn) berilmaydi. Xato javoblari o'zgarmaydi, faqat puli tozalanadi. */
export async function niqobJavob(r: Response): Promise<Response> {
  if (r.status === 204 || r.status === 304) return r;
  const rad = () => Response.json({ ok: false, code: 'PERMISSION_DENIED', error: 'Bu ma’lumotda narx bor, u sizga ochiq emas.' }, { status: 403, headers: { 'Cache-Control': 'no-store' } });
  if (!/application\/json/i.test(r.headers.get('Content-Type') ?? '')) return rad();
  let j: unknown;
  try { j = await r.json(); } catch { return rad(); }
  const h = new Headers(r.headers); h.delete('Content-Length'); h.delete('Content-Encoding'); h.delete('ETag'); h.set('Cache-Control', 'no-store');
  const n = niqobQattiq(j);
  return new Response(JSON.stringify(n && typeof n === 'object' && !Array.isArray(n) ? { ...n, narx_yopiq: true } : n), { status: r.status, headers: h });
}

const PUL_USTUN = /narx|summa|price|amount|snapshot|koef|ustama|byudjet|stavka|itogo|tolangan|qarz|^nds$|_nds$|^jami|_jami$|^(chel|mash|mat|ob)$/i;
const HAJM_USTUN = /^jami_(hajm|soni)$|^narx_yopiq$/;
const pulmi = (k: string) => PUL_USTUN.test(k) && !HAJM_USTUN.test(k);

/** Javobdagi yopiq obyekt qatorlarida pul maydonlari null (0 emas) + `narx_yopiq`. `hammasi` — butun javob yopiq obyektniki. */
export function narxNiqob<T>(v: T, yopiq: readonly number[] | undefined, idUstun = 'obyekt_id', hammasi = false): T {
  if (!yopiq?.length || v === null || typeof v !== 'object') return v;
  if (Array.isArray(v)) return v.map((x) => narxNiqob(x, yopiq, idUstun, hammasi)) as T;
  const q = v as Record<string, unknown>;
  const shu = hammasi || (q[idUstun] != null && yopiq.includes(Number(q[idUstun])));
  const chiq = Object.fromEntries(Object.entries(q).map(([k, x]) => [k, shu && pulmi(k) ? null : narxNiqob(x, yopiq, idUstun, shu)]));
  if (shu) chiq.narx_yopiq = true;
  return chiq as T;
}

/** Pul ustuni bor jadvallar -> obyekt ustuni. */
const PULLI_JADVAL: Readonly<Record<string, string>> = {
  t2_obyekt_jami: 'id', t2_qator: 'obyekt_id', t2_daraxt: 'obyekt_id', t2_qator_holat: 'obyekt_id', t2_akt: 'obyekt_id', t2_akt_qator: 'obyekt_id', t2_akt_reestr: 'obyekt_id',
  t2_f2_kat_oy: 'obyekt_id', t2_f2_tafsilot: 'obyekt_id', t2_narx: 'obyekt_id', t2_narx_dalil_holat: 'obyekt_id', t2_narx_protokol_qator: 'obyekt_id', t2_narx_qol_xavf: 'obyekt_id',
  t2_obyekt_nakrutka: 'obyekt_id', t2_topilmaganlar: 'obyekt_id', t2_viborka: 'obyekt_id', t2_viborka_holat: 'obyekt_id',
};

const qatorNiqob = (x: unknown): unknown => (x && typeof x === 'object' ? { ...(niqobQattiq(x) as object), narx_yopiq: true } : x);

/** Jadval o'qishi: qatorlar niqoblanadi; qatorni tanib bo'lmasa yoki pul bo'yicha qidirilsa/tartiblansa — yopiq obyekt qatorlari umuman o'qilmaydi.
 *  Ikkala ro'yxatda ham yo'q jadval (shartnoma, versiya, protokol...): hamma qatorda pul null, pul bo'yicha qidiruv rad (`rad`). */
export function oynaJadval(jadval: string, so: { filtr?: string; ustunlar?: string; tartib?: string }, yopiq: readonly number[] | undefined, yopiqKomp: readonly number[] = []): { filtr?: string; rad?: true; niqob: (r: unknown[]) => unknown[] } {
  const ozgarmas = { niqob: (r: unknown[]) => r };
  if (!yopiq?.length || OYNA_PULSIZ_JADVAL.has(jadval)) return ozgarmas;
  const bolaklar = (so.filtr ?? '').split('&');
  // Boshqa kompaniyasi aniq so'ralgan (filtrlar AND bilan qo'shiladi): u yerda odam prorab emas.
  const komp = bolaklar.map((x) => /^kompaniya_id=eq\.(\d+)$/.exec(x)?.[1]).filter(Boolean).map(Number);
  if (yopiqKomp.length && komp.some((x) => !yopiqKomp.includes(x))) return ozgarmas;
  const pulBoyicha = [...bolaklar.map((x) => x.split(/=|->/)[0]), ...(so.tartib ?? '').split(',').map((x) => x.split('.')[0])].some(pulmi);
  const ust = PULLI_JADVAL[jadval];
  if (!ust) return pulBoyicha ? { rad: true, niqob: () => [] } : { niqob: (r) => r.map(qatorNiqob) };
  const aniq = bolaklar.map((x) => new RegExp(`^${ust}=eq\\.(\\d+)$`).exec(x)?.[1]).filter(Boolean).map(Number);
  if (aniq.some((x) => !yopiq.includes(x))) return ozgarmas; // boshqa obyekt; takror filtr AND bo'lgani uchun yopiq obyekt qatori qaytmaydi
  const ustunlar = (so.ustunlar ?? '').split(',').map((x) => x.trim()).filter(Boolean);
  const taniladi = !!aniq.length || !ustunlar.length || ustunlar.includes('*') || ustunlar.includes(ust);
  if (!taniladi || pulBoyicha) return { filtr: `or=(${ust}.is.null,${ust}.not.in.(${yopiq.join(',')}))`, niqob: ozgarmas.niqob };
  return { niqob: (r) => r.map((x) => (aniq.length || yopiq.includes(Number((x as Record<string, unknown> | null)?.[ust])) ? qatorNiqob(x) : x)) };
}
