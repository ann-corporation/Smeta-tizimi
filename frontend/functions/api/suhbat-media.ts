/**
 * /api/suhbat-media — suhbatdagi fayl va rasmlar.
 *  POST multipart {fayl, suhbat, klient_id, matn?, javob_seq?, eskiz?}: a'zolik (Worker) -> diskka yozish (hmYukla: ruxsat + kvota + R2) -> xabar.
 *    Hajm egasi: kompaniya guruhida kompaniya diski, 1:1 va shaxsiy guruhda yuboruvchining o'z diski. Kompaniya diskiga yozish huquqi yo'q xodimning fayli
 *    o'z diskiga tushadi (usta ham rasm yubora olsin). Media metani faqat shu yer tuzadi - mijozdan kelgan kalitga ishonilmaydi.
 *  GET ?suhbat&seq[&korish=1]: har so'rovda Worker a'zolikni qayta tekshiradi; o'chirilgan xabar fayli berilmaydi. Javobda faqat bayt (kalit chiqmaydi).
 * Aktor FAQAT sessiyadan (suhbatAktor), cookie yoki Bearer.
 */
import { hmRpc, hmYukla, mimeTozala, nomTozala, rpcOk, yuklashSarlavha, type HmEnv } from '../_shared/hujjat-maydoni';
import { r2Oqi } from '../_shared/r2-saqlash';
import { dmYozish, ichkiSorov, json, klientIdmi, originYaroqli, suhbatAktor, suhbatIdmi, worker, type SuhbatEnv } from './suhbat';

type Env = SuhbatEnv & HmEnv;
type J = Record<string, unknown>;
/** Bitta fayl: Worker xotirasi 128 MB, fayl butunligicha o'qiladi. Kattasi - Disk bo'limi orqali. */
export const SUHBAT_FAYL_MAX = 25 * 1024 * 1024;
const ESKIZ_MAX = 24_000;
const xato = (code: string, status: number, q: J = {}) => json({ ok: false, code, ...q }, status);
const kod = (w: { body: J }) => String(w.body.kod ?? w.body.code ?? 'ICHKI_XATO');

export async function mediaAmal(env: Env, aktor: { u: number; k: number[] }, request: Request): Promise<Response> {
  if (request.method === 'GET') {
    const q = new URL(request.url).searchParams;
    const sid = q.get('suhbat'); const seq = q.get('seq') ?? '';
    if (!suhbatIdmi(sid) || !/^[1-9]\d{0,15}$/.test(seq)) return xato('TALAB_NOTOGRI', 400);
    const w = await worker(env, ichkiSorov(aktor, `/v1/suhbat/${sid}/xabar/${seq}`));
    if (w.body.ok !== true) return xato(kod(w), w.status);
    const x = (w.body.xabar ?? {}) as J; const m = x.media as J | null | undefined;
    if (!m || typeof m.kalit !== 'string' || x.ochirildi === true) return xato('FAYL_TOPILMADI', 404);
    const o = env.R2_CANONICAL ? await r2Oqi(env.R2_CANONICAL, m.kalit) : null;
    if (!o) return xato('FAYL_TOPILMADI', 404);
    return new Response(o.body, { headers: yuklashSarlavha(typeof m.nom === 'string' && m.nom ? m.nom : 'fayl', String(m.mime), Number(m.bayt) || 0, q.get('korish') === '1') });
  }

  if (Number(request.headers.get('Content-Length') ?? 0) > SUHBAT_FAYL_MAX + 200_000) return xato('FILE_TOO_LARGE', 413);
  let f: FormData;
  try { f = await request.formData(); } catch { return xato('BODY_INVALID', 400); }
  const fayl = f.get('fayl') as unknown as File | string | null; const sid = f.get('suhbat'); const klient = f.get('klient_id');
  const matn = f.get('matn'); const eskiz = f.get('eskiz'); const jv = f.get('javob_seq');
  if (!fayl || typeof fayl === 'string' || !suhbatIdmi(sid) || !klientIdmi(klient) || (jv != null && !/^[1-9]\d{0,15}$/.test(String(jv)))) return xato('TALAB_NOTOGRI', 400);
  if (fayl.size > SUHBAT_FAYL_MAX) return xato('FILE_TOO_LARGE', 413);
  if (typeof matn === 'string' && [...matn.trim()].length > 4096) return xato('MATN_UZUN', 400);

  // Avval huquq, keyin disk: begona suhbatga fayl yozib bo'lmaydi va kvota yechilmaydi
  const i = await worker(env, ichkiSorov(aktor, `/v1/suhbat/${sid}`));
  if (i.body.ok !== true) return xato(kod(i), i.status);
  const rad = await dmYozish(env, aktor.u, sid);
  if (rad) return rad;
  if (!env.R2_CANONICAL) return xato('DISK_OCHIQ_EMAS', 503);
  const kompaniya = typeof (i.body.info as J | undefined)?.kompaniya_id === 'number' ? ((i.body.info as J).kompaniya_id as number) : null;

  const nom = nomTozala(fayl.name); const mime = mimeTozala(fayl.type); const bayt = new Uint8Array(await fayl.arrayBuffer());
  // Diskda nom takrorlanmaydi (bir xil nomli fayl eskisining yangi versiyasi bo'lib qolmasin); suhbatda asl nom ko'rinadi
  const diskNom = `Suhbat ${klient.slice(0, 8)} ${nom}`.slice(0, 200);
  const yukla = async (k: number | null) => { const r = await hmYukla(env, { actorId: aktor.u, kompaniyaId: k, papkaId: null, faylId: null, nom: diskNom, mime, bayt, operationId: klient }); return { status: r.status, body: ((await r.json().catch(() => null)) ?? {}) as J }; };
  let egasi = kompaniya;
  let y = await yukla(egasi);
  if (egasi !== null && y.body.code === 'RUXSAT_YOQ') { egasi = null; y = await yukla(null); }
  if (y.body.ok !== true) {
    const { ishlatilgan, limit } = y.body;
    return xato(String(y.body.code ?? 'ICHKI_XATO'), y.status >= 400 ? y.status : 502, y.body.code === 'KVOTA_TUGADI' ? { ishlatilgan, limit, kompaniya: egasi !== null } : {});
  }
  const v = await hmRpc(env, 't2_hm_yuklab_v1', { p_actor: aktor.u, p_fayl_id: y.body.fayl_id, p_raqam: y.body.raqam });
  if (!rpcOk(v) || typeof v.body.kalit !== 'string') return xato('ICHKI_XATO', 502);
  const media = {
    kalit: v.body.kalit, sha256: v.body.sha256, bayt: bayt.byteLength, mime, nom, davomiylik_ms: null,
    eskiz: typeof eskiz === 'string' && eskiz.length <= ESKIZ_MAX && /^data:image\/(jpeg|png|webp);base64,[A-Za-z0-9+/=]+$/.test(eskiz) && mime.startsWith('image/') ? eskiz : null,
    hisob: egasi !== null ? { turi: 'kompaniya', id: egasi } : { turi: 'foydalanuvchi', id: aktor.u },
  };
  const w = await worker(env, ichkiSorov(aktor, `/v1/suhbat/${sid}/maxsus`, { method: 'POST', body: { klient_id: klient, matn: typeof matn === 'string' && matn.trim() ? matn : null, javob_seq: jv == null ? null : Number(jv), media } }));
  return w.body.ok === true ? json({ ok: true, xabar: w.body.xabar }) : xato(kod(w), w.status);
}

const kirish: PagesFunction<Env> = async (ctx) => {
  if (!ctx.env.SUHBAT) return xato('SUHBAT_OCHIQ_EMAS', 503);
  if (!originYaroqli(ctx.request)) return xato('ORIGIN_INVALID', 403);
  const aktor = await suhbatAktor(ctx.request, ctx.env);
  return aktor instanceof Response ? aktor : mediaAmal(ctx.env, aktor, ctx.request);
};
export const onRequestGet = kirish;
export const onRequestPost = kirish;
