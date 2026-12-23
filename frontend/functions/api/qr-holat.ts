/**
 * /api/qr-holat - QR HOLATI (faqat GET): skaner qilingan qog'oz haqiqiymi, amaldami va AYNAN SHU odamdan nima kutilmoqda. Sayt (/t/<token>) va Android bitta javobni oladi.
 *
 *   GET ?token=<22 belgi>  -> QrHolat (src/lib/imzo/qr-holat.ts) + imzolar[]; shakl: docs/HUJJAT_ISHONCH.md
 *
 * Sessiya IXTIYORIY: kim ekanini va nima ko'rishini SERVER hal qiladi (cookie -> yangi vakolat -> SQL `t2_nashr_holat_v1`), mijoz bayrog'i yo'q.
 * Kirmagan/begona odamga: xulosa, tur, qog'ozdagi raqam/sana, tomon nomlari, mazmun xeshi, imzolar. Summa hech kimga qaytmaydi; ichki id - faqat tomonga, amal havolasida.
 * Topilmagan va shakli noto'g'ri token - bir xil 404. Server xatosi «topilmadi» deb ko'rsatilmaydi (500/503). IP bo'yicha 30/daqiqa. no-store.
 */
import { cachedAuthority } from '../_shared/permission-policy';
import { tekshir } from '../_shared/auth';
import { roleAuthority } from '../_shared/role-authority';
import { imzoKorinish, imzoRpc, tezlikOmbori, zanjirTekshir, type ImzoEnv, type ImzoXom } from '../_shared/imzo';
import { NO_STORE } from '../_shared/imzo-ochiq';
import { holatJavobi, imzolarBilan, imzoXulosasi, KORISH_IZOHI, qrAmal, xulosaMatni, type QrHolat } from '../../src/lib/imzo/qr-holat';
import { turiKaliti, turiNomi } from '../../src/lib/imzo/turi';
import { tokenMi } from '../../src/lib/imzo/yadro';

type Env = ImzoEnv & { SESSIYA_KALIT: string };
export const holatUrinish = tezlikOmbori();
const json = (b: unknown, status = 200, h: Record<string, string> = {}) => Response.json(b, { status, headers: { ...NO_STORE, ...h } });
const topilmadi = () => json({ ok: false, code: 'TOPILMADI', ...xulosaMatni('topilmadi', 'topilmadi') }, 404);
const xato = (code: 'SERVER_XATO' | 'SERVER_YANGILANMAGAN') => json({ ok: false, code }, code === 'SERVER_XATO' ? 500 : 503);
const matn = (v: unknown): string | null => (typeof v === 'string' && v ? v : null);

/** Sessiya egasi yoki null (kirmagan, muddati o'tgan, bekor qilingan, vakolat o'qilmadi) - bunda ochiq ko'rinish: kam ma'lumot, xato emas. */
async function aktor(ctx: { request: Request; env: Env; data?: unknown }): Promise<number | null> {
  const v = await tekshir(ctx.request.headers.get('Cookie'), ctx.env.SESSIYA_KALIT);
  if (!v || !Number.isSafeInteger(v.foydalanuvchi_id) || !v.foydalanuvchi_id) return null;
  const s = cachedAuthority(ctx) ?? await roleAuthority(v, ctx.env).catch(() => null);
  return s?.foydalanuvchi_id ?? null;
}

/** Yangi SQL funksiyasi hali qo'llanmagan server: eski ochiq ma'lumotdan ehtiyotkor xulosa («amalda» deb aytilmaydi). */
function eskiServer(n: Record<string, unknown>, token: string): QrHolat | null {
  const eskirgan = n.joriy === false && tokenMi(n.joriy_token);
  return holatJavobi({ ok: true, xulosa: eskirgan ? 'yangi_tahrir' : 'kuzatilmaydi', sabab: eskirgan ? 'yangi_nashr' : 'server_yangilanmagan', joriy_token: eskirgan ? n.joriy_token : null,
    hujjat: { turi: n.turi, kompaniya: n.kompaniya, chiqarilgan: n.sana }, dalil: { mazmun_xesh: n.mazmun_xesh }, korish: 'ochiq' }, token);
}

export const onRequestGet: PagesFunction<Env> = async (ctx) => {
  const ip = ctx.request.headers.get('CF-Connecting-IP') || 'noma\'lum';
  if (holatUrinish.oshdi('q:' + ip, 30, 60_000)) return json({ ok: false, code: 'KOP_URINISH' }, 429, { 'Retry-After': '60' });
  const token = new URL(ctx.request.url).searchParams.get('token');
  if (!tokenMi(token)) return topilmadi();
  const env = ctx.env; const id = await aktor(ctx);

  // Imzo QR i ham, nashr QR i ham bir xil havola: /t/<token>
  const im = await imzoRpc(env, 't2_imzo_ochiq_v1', { p_token: token });
  const imzoQr = im?.ok === true && Array.isArray(im.imzolar);
  if (!imzoQr && im?.code !== 'TOPILMADI' && im?.code !== 'SERVER_YANGILANMAGAN') return xato('SERVER_XATO');

  if (!imzoQr) {
    const [n, h] = await Promise.all([imzoRpc(env, 't2_nashr_ochiq_v1', { p_token: token }), imzoRpc(env, 't2_nashr_holat_v1', { p_token: token, p_actor_id: id })]);
    if (n?.code === 'SERVER_YANGILANMAGAN') return xato('SERVER_YANGILANMAGAN');
    if (n?.code === 'TOPILMADI') return topilmadi();
    if (n?.ok !== true || !Array.isArray(n.imzolar) || !n.nashr) return xato('SERVER_XATO');   // o'qilmadi != topilmadi
    const q = h?.code === 'SERVER_YANGILANMAGAN' ? eskiServer(n.nashr as Record<string, unknown>, token) : holatJavobi(h, token);
    if (!q) return xato('SERVER_XATO');
    const imzolar = await tekshirilgan(n.imzolar as ImzoXom[], null);
    return json({ ...imzolarBilan(q, imzolar.map((s) => s.holat)), imzolar });
  }

  const [imzolar, b] = await Promise.all([tekshirilgan(im.imzolar as ImzoXom[], token), imzoRpc(env, 't2_nashr_imzodan_v1', { p_token: token })]);
  if (!b) return xato('SERVER_XATO');
  const shu = imzolar.find((s) => s.joriy);
  const [x, sabab] = imzoXulosasi(shu?.holat ?? null);
  if (b.ok === true && tokenMi(b.nashr_token)) {
    const q0 = holatJavobi(await imzoRpc(env, 't2_nashr_holat_v1', { p_token: b.nashr_token, p_actor_id: id }), b.nashr_token);
    if (!q0) return xato('SERVER_XATO');   // manba holati o'qilmadi - «amalda» ham, «noma'lum» ham deb aytmaymiz
    const q = imzolarBilan(q0, imzolar.map((s) => s.holat));
    const almashgan = x === 'yangi_tahrir' && (q.xulosa === 'amalda' || q.xulosa === 'kuzatilmaydi' || q.xulosa === 'qoralama');
    return json({ ...q, ...(almashgan ? xulosaMatni(x, sabab) : {}), tur: 'imzo', imzolar });
  }
  // Nashrga bog'lanmagan imzolangan hujjat: xulosa faqat imzodan, manba yozuvi kuzatilmaydi
  const hj = (im.hujjat ?? {}) as Record<string, unknown>;
  const r = id ? await imzoRpc(env, 't2_imzo_hujjat_ruxsat_v1', { p_actor_id: id, p_token: token }) : null;
  const och = r?.ok === true ? qrAmal('hujjat_och', { token, id: Number(r.hujjat_id) || null, m: { jadval: null, id: null, obyekt_id: null } }) : null;
  const korish = och ? 'tomon' as const : id && r?.code === 'RUXSAT_YOQ' ? 'begona' as const : 'ochiq' as const;
  const q: QrHolat = {
    ok: true, tur: 'imzo', ...xulosaMatni(x, sabab),
    hujjat: { turi: turiKaliti(hj.turi), turi_nom: turiNomi(hj.turi), raqam: null, sana: null, oy: null, kompaniya: matn(hj.kompaniya), ikkinchi_tomon: null, chiqarilgan: matn(hj.sana) },
    dalil: { mazmun_xesh: matn(shu?.mazmun_xesh), manba_mos: null, ozgargan: [], tekshirildi: new Date().toISOString() },
    joriy_havola: null, korish, korish_izoh: KORISH_IZOHI[korish], amallar: och ? [och] : [], tomon: null,
  };
  return json({ ...q, imzolar });
};

async function tekshirilgan(xom: ImzoXom[], token: string | null) {
  const natija = await zanjirTekshir(xom, xom.length >= 50);
  return xom.map((s, i) => ({ ...imzoKorinish(s, natija[i], false), joriy: token != null && s.token === token }));
}
