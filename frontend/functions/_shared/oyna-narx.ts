/**
 * SUBPUDRATCHI PRORABI: hajm bor, narx yo'q (egasi qarori 2026-12-31).
 * Kelishuvdan tug'ilgan obyektda (oyna, t2_sub_qamrov.oyna_obyekt_id) smeta narxi = bosh pudratchi bilan kelishilgan narx. Prorab rolida `narx.read`
 * bor va u kompaniyaning O'Z obyektlarida o'zgarmaydi; shu obyektlarda esa server narxni bermaydi. `financial.read` berilgan prorabga cheklov yo'q
 * (rahbar alohida ruxsat bilan ochadi). Bazadagi juftligi: `_t2_sub_pul_korinadi_v1` (20270303190000).
 *
 * Qoida: jadval o'qishi (`/api/sb`) ishlayveradi, pul ustunlari null + `narx_yopiq`; pul beradigan boshqa yo'llar (paket, F-2, smeta summasi) rad.
 * Qo'shimcha DB so'rovi faqat shu rolga (60 s kesh); o'qib bo'lmasa — yopiq (503).
 */
import type { Sess } from './auth';
import { supabaseBaseUrl } from './supabase-url';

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

export type OynaNishon = { jadval: string; id: number };
/** Qator yoki akt so'ralgan bo'lsa uning obyekti (0 = obyektsiz); `null` = o'qib bo'lmadi. */
async function nishonObyekti(env: Env, n: OynaNishon): Promise<number | null> {
  if (n.jadval === 't2_obyekt') return n.id;
  try {
    const r = await fetch(supabaseBaseUrl(env.SUPABASE_URL) + `/rest/v1/${n.jadval}?id=eq.${n.id}&select=obyekt_id&limit=1`, { headers: { apikey: env.SUPABASE_KEY, Authorization: 'Bearer ' + env.SUPABASE_KEY } });
    return r.ok ? Number(((await r.json()) as { obyekt_id: number | null }[])[0]?.obyekt_id ?? 0) : null;
  } catch { return null; }
}

/** Obyekt so'rovi `object.read`/`document.read` bilan ham summa beradigan yo'llar. */
const PULLI_API = new Set(['object-financials', 'object-ostatka', 'hujjat-yarat']);
const PULLI_SORO = new Set(['ai_kontekst', 'shartnoma_oylik_paket_tekshir_v1']);
/** Javobi jadval yoki RPC qatorlari: niqob kerak bo'lishi mumkin. */
const OQISH_API = new Set(['sb', 'kesh']);
const AI_API = new Set(['agent-ish', 'agent-control', 'ai-savol', 'ai-parse', 'smeta-ai', 'smeta-narx-agent']);
const PULLI_RUXSAT = /^(narx|smeta|f2)\./;

/** Darvozada bir marta: kerak bo'lsa `authority` ni TORAYTIRADI (hech qachon kengaytirmaydi). */
export async function oynaNarxCheklov(env: Env, authority: Sess, p: { api: string; ruxsat: string; tana: Record<string, unknown>; nishon: readonly OynaNishon[]; kompaniyalar: readonly number[] }): Promise<'ok' | 'rad' | 'xato'> {
  const ruxsat = authority.permissionsByCompany;
  if (!ruxsat || authority.rol === 'superadmin') return 'ok';
  // Pul bermaydigan so'rov (fakt, hujjat, tabel yozish) bu qoidaga va uning o'qishiga umuman bog'liq emas.
  if (!OQISH_API.has(p.api) && !PULLI_API.has(p.api) && !AI_API.has(p.api) && !p.ruxsat.split('|').some((x) => PULLI_RUXSAT.test(x))) return 'ok';
  const kidlar = (authority.kompaniyalar ?? []).filter((k) => k.rol === 'prorab' && p.kompaniyalar.includes(k.kompaniya_id) && !ruxsat[k.kompaniya_id]?.includes('financial.read')).map((k) => k.kompaniya_id);
  if (!kidlar.length) return 'ok';
  const royxat = await Promise.all(kidlar.map((k) => oynalar(env, k)));
  if (royxat.some((x) => x === null)) return 'xato';
  const yopiq = (royxat as number[][]).flat();
  if (!yopiq.length) return 'ok';
  const obyektlar = await Promise.all(p.nishon.map((n) => nishonObyekti(env, n)));
  if (obyektlar.some((x) => x === null)) return 'xato';
  const nishonYopiq = obyektlar.some((x) => yopiq.includes(x as number));
  if (p.nishon.length && !nishonYopiq) return 'ok';
  authority.narxYopiqObyektlar = yopiq;
  // AI javobi bir nechta obyekt pulini yig'ishi mumkin: aniq taqiq bor xodim bilan bir xil (SCOPED_AI_REQUIRED).
  if (AI_API.has(p.api)) authority.explicitDenialsByCompany = { ...authority.explicitDenialsByCompany, ...Object.fromEntries(kidlar.map((k) => [k, [...(authority.explicitDenialsByCompany?.[k] ?? []), 'narx.read']])) };
  if (!nishonYopiq || (p.api === 'sb' && !p.tana.soro)) return 'ok'; // jadval o'qishi: pul ustunlari sb.ts da yopiladi
  if (PULLI_API.has(p.api) || (p.api === 'sb' && PULLI_SORO.has(String(p.tana.soro)))) return 'rad';
  authority.permissionsByCompany = { ...ruxsat, ...Object.fromEntries(kidlar.map((k) => [k, (ruxsat[k] ?? []).filter((x) => !PULLI_RUXSAT.test(x))])) };
  return 'ok';
}

const PUL_USTUN = /narx|summa|price|amount|snapshot|koef|ustama|^jami$|_jami$/i;
const HAJM_USTUN = /^jami_hajm$|^narx_yopiq$/;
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

/** Jadval o'qishi: qatorlar niqoblanadi; qatorni tanib bo'lmasa yoki pul bo'yicha qidirilsa/tartiblansa — yopiq obyekt qatorlari umuman o'qilmaydi. */
export function oynaJadval(jadval: string, so: { filtr?: string; ustunlar?: string; tartib?: string }, yopiq: readonly number[] | undefined): { filtr?: string; niqob: (r: unknown[]) => unknown[] } {
  const ozgarmas = { niqob: (r: unknown[]) => r };
  const ust = PULLI_JADVAL[jadval];
  if (!yopiq?.length || !ust) return ozgarmas;
  const aniq = (so.filtr ?? '').match(new RegExp(`(?:^|&)${ust}=eq\\.(\\d+)(?=&|$)`));
  if (aniq && !yopiq.includes(Number(aniq[1]))) return ozgarmas;
  const ustunlar = (so.ustunlar ?? '').split(',').map((x) => x.trim()).filter(Boolean);
  const taniladi = !!aniq || !ustunlar.length || ustunlar.includes('*') || ustunlar.includes(ust);
  const pulBoyicha = [...(so.filtr ?? '').split('&').map((x) => x.split(/=|->/)[0]), ...(so.tartib ?? '').split(',').map((x) => x.split('.')[0])].some(pulmi);
  if (!taniladi || pulBoyicha) return { filtr: `or=(${ust}.is.null,${ust}.not.in.(${yopiq.join(',')}))`, niqob: ozgarmas.niqob };
  return { niqob: (r) => narxNiqob(r, yopiq, ust, !!aniq) };
}
