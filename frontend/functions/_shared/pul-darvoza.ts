/**
 * Pul yozuvi oldidan shlyuz tekshiruvlari (hisob raqamlariga va arifmetikaga TEGMAYDI, faqat o'qiydi):
 *  - to'lov: qo'lda kiritishdagi dublikat tasdig'i HAMMA yo'lda (akt-sverka, AI yordamchi, API) bir xil;
 *  - kassa kirimini storno qilish kassani manfiyga tushirmaydi (kassa orderlari qoidasi: KASSA_MANFIY + mavjud qoldiq).
 */
import { supabaseBaseUrl } from './supabase-url';

type PulEnv = { SUPABASE_URL: string; SUPABASE_KEY: string };

const bosh = (env: PulEnv) => ({ apikey: env.SUPABASE_KEY, Authorization: 'Bearer ' + env.SUPABASE_KEY, 'Content-Type': 'application/json' });
const obj = (x: unknown): Record<string, unknown> | null => (x && typeof x === 'object' && !Array.isArray(x) ? (x as Record<string, unknown>) : null);

async function rpc(env: PulEnv, nom: string, yuk: Record<string, unknown>): Promise<Response> {
  return fetch(`${supabaseBaseUrl(env.SUPABASE_URL)}/rest/v1/rpc/${nom}`, { method: 'POST', headers: bosh(env), body: JSON.stringify(yuk) });
}
async function jadval(env: PulEnv, yol: string): Promise<unknown[]> {
  const r = await fetch(`${supabaseBaseUrl(env.SUPABASE_URL)}/rest/v1/${yol}`, { headers: bosh(env) });
  const j: unknown = await r.json();
  if (!r.ok || !Array.isArray(j)) throw new Error('o‘qib bo‘lmadi');
  return j;
}

/**
 * Shu shartnomada shunday to'lov bor bo'lsa — tasdiq so'raydigan javob; aks holda null.
 * Qo'lda kiritishdagi kabi: tekshiruv ishlamasa to'lov avvalgidek saqlanadi (ogohlantirish, to'siq emas).
 * Ayni `operation_id` bilan qayta yuborish (tarmoq uzilishi) dublikat hisoblanmaydi.
 */
export async function tolovTakrorJavobi(env: PulEnv, p: Record<string, unknown>): Promise<Record<string, unknown> | null> {
  try {
    const r = await rpc(env, 't2_tolov_dublikat_tekshir_v1', {
      p_actor_id: p.p_actor_id, p_kompaniya_id: p.p_kompaniya_id, p_shartnoma_id: p.p_shartnoma_id, p_summa: p.p_summa,
      p_sana: p.p_sana, p_hujjat_raqam: null, p_tur: p.p_tur,
    });
    if (!r.ok) return null;
    const d = obj(await r.json());
    if (!d || !Array.isArray(d.dublikatlar) || d.dublikatlar.length === 0) return null;
    const bor = await jadval(env, `t2_tolov?select=id&operation_id=eq.${encodeURIComponent(String(p.p_operation_id))}&kompaniya_id=eq.${Number(p.p_kompaniya_id)}&limit=1`).catch(() => []);
    if (bor.length) return null;
    return { ok: false, code: 'DUBLIKAT_OGOH', tasdiq_kerak: true, dublikatlar: d.dublikatlar, error: 'Shu shartnomada shunday to‘lov bor. Ikkinchisi kerak bo‘lsagina tasdiqlab saqlang.' };
  } catch { return null; }
}

const TEKSHIRIB_BOLMADI = { ok: false, code: 'KASSA_TEKSHIRILMADI', error: 'Kassa qoldig‘ini tekshirib bo‘lmadi — storno qilinmadi. Birozdan keyin qayta urinib ko‘ring.' };

type Kitob = { kassa_hisob: string; kunlar: Array<{ sana: string; qoldiq: unknown }>; orderlar: Array<Record<string, unknown>> };

/**
 * Kassa kirimini storno qilish (order yoki jurnaldagi qo'lda provodka) shu sanadan keyingi biror kunni manfiyga
 * tushirsa — rad javobi (mavjud = shu davrdagi eng kichik qoldiq); aks holda null. O'qib bo'lmasa — storno yo'q.
 */
export async function kassaStornoJavobi(env: PulEnv, amal: 'bux_kassa_bekor_v1' | 'bux_storno_v1', p: Record<string, unknown>): Promise<Record<string, unknown> | null> {
  try {
    const kompaniya = Number(p.p_kompaniya_id);
    const r = await rpc(env, 't2_bux_kassa_kitob_v1', { p_kompaniya_id: kompaniya, p_actor_id: p.p_actor_id, p_dan: '1900-01-01', p_gacha: '9999-12-31' });
    if (r.status === 404) return null; // kassa kitobi bu bazada yo'q — kassa orderlari ham yo'q
    const k = obj(await r.json()) as (Kitob & Record<string, unknown>) | null;
    if (!r.ok || !k || k.ok !== true || typeof k.kassa_hisob !== 'string' || !Array.isArray(k.kunlar) || !Array.isArray(k.orderlar)) return TEKSHIRIB_BOLMADI;

    let sana: string; let summa: number;
    if (amal === 'bux_kassa_bekor_v1') {
      const o = k.orderlar.find((x) => Number(x.id) === Number(p.p_order_id));
      if (!o || o.tur !== 'kirim' || o.holat === 'bekor') return null; // topilmadi/bekor — sababini server aytadi
      sana = String(o.sana); summa = Number(o.summa);
    } else {
      const id = Number(p.p_provodka_id);
      const q = obj((await jadval(env, `t2_bux_provodka?select=sana,dt_kod,summa,tur&id=eq.${id}&kompaniya_id=eq.${kompaniya}&limit=1`))[0]);
      if (!q || q.tur === 'storno' || q.dt_kod !== k.kassa_hisob || !(Number(q.summa) > 0)) return null;
      if ((await jadval(env, `t2_bux_provodka?select=id&storno_id=eq.${id}&kompaniya_id=eq.${kompaniya}&limit=1`)).length) return null;
      sana = String(q.sana); summa = Number(q.summa);
    }
    const qoldiqlar = k.kunlar.filter((d) => String(d.sana) >= sana).map((d) => Number(d.qoldiq));
    if (!Number.isFinite(summa) || !qoldiqlar.length || qoldiqlar.some((x) => !Number.isFinite(x))) return TEKSHIRIB_BOLMADI;
    const mavjud = Math.min(...qoldiqlar);
    if (Math.round(summa * 100) <= Math.round(mavjud * 100)) return null;
    return { ok: false, code: 'KASSA_MANFIY', hisob: k.kassa_hisob, sana, mavjud, summa,
      xabar: `Kassada mablag‘ yetmaydi: ${sana.split('-').reverse().join('.')} holatiga ${k.kassa_hisob} hisobida ${mavjud} bor, storno ${summa}.` };
  } catch { return TEKSHIRIB_BOLMADI; }
}
