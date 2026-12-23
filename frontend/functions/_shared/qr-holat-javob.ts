/**
 * _shared/qr-holat-javob.ts - QR xulosasining YAGONA hisobi. /api/qr-holat (QR skaner, Android) va /api/imzo-kod (/tekshir/<kod>) shu yerdan oladi:
 * bitta qog'oz haqida ikki xil javob chiqmaydi. Huquq - SQL `t2_nashr_holat_v1` da; tezlik cheklovi va HTTP - chaqiruvchida.
 */
import { cachedAuthority } from './permission-policy';
import { tekshir } from './auth';
import { roleAuthority } from './role-authority';
import { imzoKorinish, imzoRpc, zanjirTekshir, type ImzoEnv, type ImzoXom } from './imzo';
import { holatJavobi, imzolarBilan, imzoXulosasi, KORISH_IZOHI, qrAmal, xulosaMatni, type QrHolat } from '../../src/lib/imzo/qr-holat';
import { qrImzoYoli } from '../../src/lib/imzo/qr-dalil';
import { turiKaliti, turiNomi } from '../../src/lib/imzo/turi';
import { tokenMi } from '../../src/lib/imzo/yadro';

export type QrEnv = ImzoEnv & { SESSIYA_KALIT: string };
export type QrJavob = { status: number; body: Record<string, unknown> };
const json = (body: Record<string, unknown>, status = 200): QrJavob => ({ status, body });
const topilmadi = () => json({ ok: false, code: 'TOPILMADI', ...xulosaMatni('topilmadi', 'topilmadi') }, 404);
const xato = (code: 'SERVER_XATO' | 'SERVER_YANGILANMAGAN') => json({ ok: false, code }, code === 'SERVER_XATO' ? 500 : 503);
const matn = (v: unknown): string | null => (typeof v === 'string' && v ? v : null);

/** Sessiya egasi yoki null (kirmagan, muddati o'tgan, bekor qilingan, vakolat o'qilmadi) - bunda ochiq ko'rinish: kam ma'lumot, xato emas. */
export async function qrAktor(ctx: { request: Request; env: QrEnv; data?: unknown }): Promise<number | null> {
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

/** QR (yoki imzo) tokeni bo'yicha to'liq xulosa. `id` - sessiyadan olingan foydalanuvchi yoki null. Tezlik cheklovi - chaqiruvchida. */
export async function qrHolatJavobi(env: QrEnv, token: string | null, id: number | null): Promise<QrJavob> {
  if (!tokenMi(token)) return topilmadi();
  // Imzo QR i ham, nashr QR i ham bir xil havola: /t/<token>
  const im = await imzoRpc(env, 't2_imzo_ochiq_v1', { p_token: token });
  const imzoQr = im?.ok === true && Array.isArray(im.imzolar);
  if (!imzoQr && im?.code !== 'TOPILMADI' && im?.code !== 'SERVER_YANGILANMAGAN') return xato('SERVER_XATO');

  if (!imzoQr) {
    const [n, h, dalil] = await Promise.all([imzoRpc(env, 't2_nashr_ochiq_v1', { p_token: token }), imzoRpc(env, 't2_nashr_holat_v1', { p_token: token, p_actor_id: id }), dalilOl(env, token, id)]);
    if (n?.code === 'SERVER_YANGILANMAGAN') return xato('SERVER_YANGILANMAGAN');
    if (n?.code === 'TOPILMADI') return topilmadi();
    if (n?.ok !== true || !Array.isArray(n.imzolar) || !n.nashr) return xato('SERVER_XATO');   // o'qilmadi != topilmadi
    const q = h?.code === 'SERVER_YANGILANMAGAN' ? eskiServer(n.nashr as Record<string, unknown>, token) : holatJavobi(h, token);
    if (!q) return xato('SERVER_XATO');
    const imzolar = await tekshirilgan(n.imzolar as ImzoXom[], null);
    return json({ ...imzolarBilan(q, imzolar.map((s) => s.holat)), imzolar, imzo_yoli: yoli(q, dalil, imzolar) });
  }

  const [imzolar, b] = await Promise.all([tekshirilgan(im.imzolar as ImzoXom[], token), imzoRpc(env, 't2_nashr_imzodan_v1', { p_token: token })]);
  if (!b) return xato('SERVER_XATO');
  const shu = imzolar.find((s) => s.joriy);
  const [x, sabab] = imzoXulosasi(shu?.holat ?? null);
  if (b.ok === true && tokenMi(b.nashr_token)) {
    const [h0, dalil] = await Promise.all([imzoRpc(env, 't2_nashr_holat_v1', { p_token: b.nashr_token, p_actor_id: id }), dalilOl(env, b.nashr_token, id)]);
    const q0 = holatJavobi(h0, b.nashr_token);
    if (!q0) return xato('SERVER_XATO');   // manba holati o'qilmadi - «amalda» ham, «noma'lum» ham deb aytmaymiz
    const q = imzolarBilan(q0, imzolar.map((s) => s.holat));
    const almashgan = x === 'yangi_tahrir' && (q.xulosa === 'amalda' || q.xulosa === 'kuzatilmaydi' || q.xulosa === 'qoralama');
    return json({ ...q, ...(almashgan ? xulosaMatni(x, sabab) : {}), tur: 'imzo', imzolar, imzo_yoli: yoli(q, dalil, imzolar) });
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
  return json({ ...q, imzolar, imzo_yoli: yoli(q, null, imzolar, true) });
}

/** Kim, qachon, qanday (t2_nashr_dalil_v1). O'qilmasa yoki funksiya hali yo'q bo'lsa null: xulosa baribir chiqadi, ro'yxat o'rnida sababi aytiladi. */
async function dalilOl(env: QrEnv, token: string, id: number | null): Promise<Record<string, unknown> | null> {
  const d = await imzoRpc(env, 't2_nashr_dalil_v1', { p_token: token, p_actor_id: id }).catch(() => null);
  return d?.ok === true ? d : null;
}
const yoli = (q: QrHolat, dalil: Record<string, unknown> | null, imzolar: Awaited<ReturnType<typeof tekshirilgan>>, nashrsiz = false) =>
  qrImzoYoli(dalil, imzolar, { tomon: q.tomon, kompaniya: q.hujjat.kompaniya, chiqarilgan: q.hujjat.chiqarilgan, nashrsiz });

async function tekshirilgan(xom: ImzoXom[], token: string | null) {
  const natija = await zanjirTekshir(xom, xom.length >= 50);
  return xom.map((s, i) => ({ ...imzoKorinish(s, natija[i], false), joriy: token != null && s.token === token }));
}
