/**
 * bitim.ts — Bitim reestri shlyuzi (3-bosqich «Obyekt va bitim», docs/architecture/ekotizim/E9_BITIM_REESTR.md). GET — o'qish; POST (F7, E10):
 * yangi bitim, taklif havolasi, kartalar, mehmon da'vosi (quyida `bitimYozuvi`; yaratish tomoni superadmin eshigi orqasida).
 *
 * /api/kutilmoqda kabi: ixtiyoriy RPC nomi qabul qilinmaydi, actor HAR DOIM sessiyadan. Kirish: middleware (SCOPED_APIS + requestPermission)
 * — `kompaniya_id` (aktorning ish joyi) bo'yicha `company.read`; `obyekt_id` bo'lsa middleware uning egasi kompaniyasini ham tekshiradi.
 * Bitim kompaniyalararo bo'lgani uchun «tomonmi» qoidasi BAZADA (t2_bitim_*_v1 birinchi qatorlari): tomon bo'lmagan kompaniyaga
 * bitim mavjudligi ham bildirilmaydi (TOPILMADI). Shlyuz ruxsat bermaydi — faqat tekshirilgan parametrlarni uzatadi.
 *
 *   GET /api/bitim?kompaniya_id=7[&obyekt_id=31]        -> t2_bitim_royxat_v1 (faqat o'z bitimlari, summasiz)
 *   GET /api/bitim?kompaniya_id=7&bitim_id=12           -> t2_bitim_ol_v1
 *   GET /api/bitim?kompaniya_id=7&obyekt_id=31&pasport=1 -> t2_obyekt_pasport_v1
 *   GET /api/bitim?kompaniya_id=7&obyekt_id=31&sarlavha=1 -> { pasport, bitimlar } (yuqoridagi ikkisi, bitta so'rovda; qobiq Obyekt sarlavhasi)
 */
import { cachedAuthority } from '../_shared/permission-policy';
import { tekshir } from '../_shared/auth';
import { supabaseBaseUrl } from '../_shared/supabase-url';

import { TOKEN_RE, eshikUrl, sessiyaXesh, taklifTokeni, telegramHavola, tokenKalit, tokenXesh } from '../_shared/bitim-eshik';
import { saytUrl } from '../_shared/telegram';
import { ukOqishSorovi, ukYozuvi } from '../_shared/uk-topshirish';

type Env = { SUPABASE_URL?: string; SUPABASE_KEY?: string; SESSIYA_KALIT: string; BITIM_YOZISH_HAMMA?: string; BITIM_TOKEN_KALIT?: string; PUBLIC_ORIGIN?: string; TELEGRAM_SAYT_URL?: string; TELEGRAM_BOT_USERNAME?: string };
type Yuk = Record<string, unknown>;

export const RPC = { royxat: 't2_bitim_royxat_v1', ol: 't2_bitim_ol_v1', pasport: 't2_obyekt_pasport_v1', suhbat: 't2_bitim_suhbat_v1', umumiy: 't2_bitim_obyektlarim_v1' } as const;
const sonmi = (v: unknown) => v != null && v !== '' && Number.isSafeInteger(Number(v)) && Number(v) > 0;

/** So'rovdan RPC nomi va tekshirilgan parametrlar yoki xato matni. */
export function bitimSorovi(q: URLSearchParams): { rpc: string; yuk: Yuk } | string {
  if (!sonmi(q.get('kompaniya_id'))) return 'kompaniya_id kerak';
  const k = Number(q.get('kompaniya_id'));
  const ob = q.get('obyekt_id'); const bid = q.get('bitim_id');
  if (ob != null && ob !== '' && !sonmi(ob)) return 'obyekt_id noto‘g‘ri';
  if (bid != null && bid !== '' && !sonmi(bid)) return 'bitim_id noto‘g‘ri';
  if (bid && q.get('suhbat') === '1') return { rpc: RPC.suhbat, yuk: { p_kompaniya_id: k, p_bitim_id: Number(bid) } };
  // umumiy=1: obyekt umumiy maydon — foydalanuvchi a'zolik yoki bitim orqali bog'langan hamma obyektlar va munosabati (t2_bitim_obyektlarim_v1, pulsiz)
  if (q.get('umumiy') === '1') return { rpc: RPC.umumiy, yuk: { p_sinov: false } };
  if (bid) return { rpc: RPC.ol, yuk: { p_kompaniya_id: k, p_bitim_id: Number(bid) } };
  if (q.get('pasport') === '1') {
    if (!ob) return 'obyekt_id kerak';
    return { rpc: RPC.pasport, yuk: { p_kompaniya_id: k, p_obyekt_id: Number(ob) } };
  }
  return { rpc: RPC.royxat, yuk: { p_kompaniya_id: k, p_obyekt_id: ob ? Number(ob) : null } };
}

/**
 * Obyekt sarlavhasi (qobiq F2): pasport + shu obyektdagi bitimlar BITTA so'rovda (ikki RPC parallel; so'rov byudjeti ≤3).
 * `sarlavha=1` faqat `obyekt_id` bilan; boshqa hamma qoida (tomon bo'lmasa TOPILMADI) o'sha RPC larda.
 */
export function sarlavhaSorovlari(q: URLSearchParams): { pasport: { rpc: string; yuk: Yuk }; royxat: { rpc: string; yuk: Yuk } } | string | null {
  if (q.get('sarlavha') !== '1') return null;
  if (!sonmi(q.get('kompaniya_id'))) return 'kompaniya_id kerak';
  if (!sonmi(q.get('obyekt_id'))) return 'obyekt_id kerak';
  const k = Number(q.get('kompaniya_id')); const ob = Number(q.get('obyekt_id'));
  return {
    pasport: { rpc: RPC.pasport, yuk: { p_kompaniya_id: k, p_obyekt_id: ob } },
    royxat: { rpc: RPC.royxat, yuk: { p_kompaniya_id: k, p_obyekt_id: ob } },
  };
}

/** Egasi bo'lmagan tomonga boshqa ishtirokchilar nomlari ko'rinmaydi: `egasimi` aniq `true` bo'lmasa `ishtirokchilar` olib tashlanadi (fail-closed). */
export function pasportTozala(p: unknown): unknown {
  if (!p || typeof p !== 'object') return null;
  const x = p as Yuk;
  if (x.egasimi === true) return x;
  const { ishtirokchilar: _yashirin, ...qolgan } = x;
  return qolgan;
}

const JAVOB = { headers: { 'Cache-Control': 'no-store' } };

/** PostgREST xatosini tushunarli javobga aylantiradi (ichki matn sizdirilmaydi). */
export function xatoJavobi(text: string): { status: number; body: Yuk } {
  let code = '';
  try { code = (JSON.parse(text) as { code?: string }).code ?? ''; } catch { /* matn emas */ }
  if (code === '42501') return { status: 403, body: { ok: false, code: 'AZO_EMAS', error: 'Siz bu kompaniyaning faol a’zosi emassiz' } };
  if (code === 'PGRST202') return { status: 503, body: { ok: false, code: 'FUNKSIYA_YOQ', error: 'Bu qism serverda hali yoqilmagan' } };
  if (code === '22023') return { status: 400, body: { ok: false, error: 'Noto‘g‘ri so‘rov' } };
  return { status: 502, body: { ok: false, error: 'Server xatosi' } };
}

const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[1-8][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i;
const mtn = (v: unknown, max: number) => (typeof v === 'string' ? v.slice(0, max) : null);
const objekt = (v: unknown) => (v && typeof v === 'object' && !Array.isArray(v) && JSON.stringify(v).length <= 6000 ? v : null);
/** Yaratish tomoni (yangi bitim, taklif) hozircha superadmin eshigi orqasida (egasi 08.12); BITIM_YOZISH_HAMMA=1 hammaga ochadi. */
const YARATISH = new Set(['yangi', 'taklif', 'taklif_bekor', 'mehmon_chiqar']);
const KOD_HOLAT: Record<string, number> = { TOPILMADI: 404, RUXSAT_YOQ: 403, DOIRA_YOQ: 403, VERSIYA_ESKIRGAN: 409, OPERATION_ID_BAND: 409, OZI_TUZATGAN: 403, SIZ_EMAS: 403, LIMIT: 429, ALLAQACHON: 409, TOMON_BAND: 409, O_ZI_TOMON: 409 };

/** Sof: POST amali -> RPC nomi va yuk (actor/kompaniya tashqarida qo'shiladi) yoki xato matni. `token` — taklif uchun oldindan hosil qilingan xesh. */
export function bitimYozuvi(b: Yuk, tokenX: string | null, sessiyaX: string | null): { rpc: string; yuk: Yuk } | string {
  const bid = sonmi(b.bitim_id) ? Number(b.bitim_id) : null;
  const op = String(b.operation_id ?? '');
  switch (b.amal) {
    case 'yangi': {
      if (!UUID.test(op)) return 'operation_id kerak';
      const obs = Array.isArray(b.obyektlar) ? b.obyektlar.map(Number).filter((x) => Number.isSafeInteger(x) && x > 0).slice(0, 50) : [];
      return { rpc: 't2_bitim_yangi_v1', yuk: { p_turi: String(b.turi ?? ''), p_nom: mtn(b.nom, 200), p_qarshi_nom: mtn(b.qarshi_nom, 200), p_obyektlar: obs,
        p_shartnoma_id: sonmi(b.shartnoma_id) ? Number(b.shartnoma_id) : null, p_kirish_usuli: mtn(b.kirish_usuli, 20) || 'havola', p_operation_id: op } };
    }
    case 'taklif':
      if (!bid || !UUID.test(op) || !tokenX) return 'bitim_id va operation_id kerak';
      return { rpc: 't2_bitim_taklif_yarat_v1', yuk: { p_bitim_id: bid, p_token_xesh: tokenX, p_kirish_usuli: mtn(b.kirish_usuli, 20) || 'havola',
        p_soat: sonmi(b.soat) ? Number(b.soat) : 168, p_operation_id: op } };
    case 'taklif_bekor':
      return bid ? { rpc: 't2_bitim_taklif_bekor_v1', yuk: { p_bitim_id: bid } } : 'bitim_id kerak';
    case 'mehmon_chiqar':
      return bid && sonmi(b.mehmon_id) ? { rpc: 't2_bitim_mehmon_chiqar_v1', yuk: { p_bitim_id: bid, p_mehmon_id: Number(b.mehmon_id) } } : 'bitim_id va mehmon_id kerak';
    case 'karta': {
      if (!bid || !UUID.test(op)) return 'bitim_id va operation_id kerak';
      const sarlavha = mtn(b.sarlavha, 200)?.trim();
      if (!sarlavha) return 'sarlavha kerak';
      return { rpc: 't2_bitim_karta_qosh_v1', yuk: { p_bitim_id: bid, p_qadam: String(b.qadam ?? ''), p_turi: String(b.turi ?? ''), p_sarlavha: sarlavha,
        p_matn: mtn(b.matn, 4000), p_malumot: objekt(b.malumot), p_kutilgan_rol: mtn(b.kutilgan_rol, 20) || null,
        p_ota_karta_id: sonmi(b.ota_karta_id) ? Number(b.ota_karta_id) : null, p_operation_id: op } };
    }
    case 'karta_amal':
      if (!bid || !sonmi(b.karta_id)) return 'bitim_id va karta_id kerak';
      return { rpc: 't2_bitim_karta_amal_v1', yuk: { p_bitim_id: bid, p_karta_id: Number(b.karta_id), p_amal: String(b.amal_turi ?? '') } };
    case 'talab':
      return sessiyaX ? { rpc: 't2_bitim_mehmon_talab_v1', yuk: { p_sessiya_xesh: sessiyaX } } : 'sessiya kerak';
    default: return ukYozuvi(b) ?? 'amal noma\'lum';
  }
}

export const onRequestPost: PagesFunction<Env> = async (ctx) => {
  if (!ctx.env.SUPABASE_URL || !ctx.env.SUPABASE_KEY) return Response.json({ ok: false, error: 'Server sozlanmagan' }, { status: 503 });
  const sess = cachedAuthority(ctx) ?? await tekshir(ctx.request.headers.get('Cookie'), ctx.env.SESSIYA_KALIT).catch(() => null);
  if (!sess) return Response.json({ ok: false, error: 'Kirish talab qilinadi' }, { status: 401 });
  const actor = sess.foydalanuvchi_id as number;
  if (!Number.isSafeInteger(actor) || actor <= 0) return Response.json({ ok: false, error: 'Sessiyada foydalanuvchi yo‘q' }, { status: 401 });
  let b: Yuk;
  try { const p = await ctx.request.json(); if (!p || typeof p !== 'object' || Array.isArray(p)) throw new Error('x'); b = p as Yuk; }
  catch { return Response.json({ ok: false, error: 'Noto‘g‘ri tana' }, { status: 400 }); }
  if (!sonmi(b.kompaniya_id)) return Response.json({ ok: false, error: 'kompaniya_id kerak' }, { status: 400 });
  if (YARATISH.has(String(b.amal)) && sess.rol !== 'superadmin' && ctx.env.BITIM_YOZISH_HAMMA !== '1') {
    return Response.json({ ok: false, code: 'HALI_OCHIQ_EMAS', error: 'Yangi bitim hozircha faqat platforma egasi uchun ochiq' }, { status: 403, ...JAVOB });
  }
  const sir = typeof b.sessiya === 'string' && TOKEN_RE.test(b.sessiya) ? b.sessiya : null;
  const token = b.amal === 'taklif' && UUID.test(String(b.operation_id ?? '')) ? await taklifTokeni(tokenKalit(ctx.env), String(b.operation_id)) : null;
  const s = bitimYozuvi(b, token ? await tokenXesh(token) : null, sir ? await sessiyaXesh(sir) : null);
  if (typeof s === 'string') return Response.json({ ok: false, error: s }, { status: 400, ...JAVOB });
  const r = await fetch(supabaseBaseUrl(ctx.env.SUPABASE_URL) + '/rest/v1/rpc/' + s.rpc, {
    method: 'POST', headers: { apikey: ctx.env.SUPABASE_KEY, Authorization: 'Bearer ' + ctx.env.SUPABASE_KEY, 'Content-Type': 'application/json' },
    body: JSON.stringify({ p_actor_id: actor, p_kompaniya_id: Number(b.kompaniya_id), ...s.yuk }),
  });
  const text = await r.text();
  if (!r.ok) { const e = xatoJavobi(text); return Response.json(e.body, { status: e.status, ...JAVOB }); }
  let d: Yuk;
  try { d = JSON.parse(text) as Yuk; } catch { return Response.json({ ok: false, error: 'Noto‘g‘ri javob' }, { status: 502, ...JAVOB }); }
  if (d.ok === false) return Response.json(d, { status: KOD_HOLAT[String(d.code)] ?? 400, ...JAVOB });
  if (b.amal === 'taklif' && token) {
    const o = saytUrl(ctx.env);
    return Response.json({ ...d, havola: eshikUrl(o, token), telegram_havola: telegramHavola(ctx.env, token) }, JAVOB);
  }
  return Response.json(d, JAVOB);
};

export const onRequestGet: PagesFunction<Env> = async (ctx) => {
  if (!ctx.env.SUPABASE_URL || !ctx.env.SUPABASE_KEY) return Response.json({ ok: false, error: 'Server sozlanmagan' }, { status: 503 });
  const sess = cachedAuthority(ctx) ?? await tekshir(ctx.request.headers.get('Cookie'), ctx.env.SESSIYA_KALIT).catch(() => null);
  if (!sess) return Response.json({ ok: false, error: 'Kirish talab qilinadi' }, { status: 401 });
  const actor = sess.foydalanuvchi_id as number;
  if (!Number.isSafeInteger(actor) || actor <= 0) return Response.json({ ok: false, error: 'Sessiyada foydalanuvchi yo‘q' }, { status: 401 });
  const qs = new URL(ctx.request.url).searchParams;
  const rpcChaqir = (x: { rpc: string; yuk: Yuk }) => fetch(supabaseBaseUrl(ctx.env.SUPABASE_URL!) + '/rest/v1/rpc/' + x.rpc, {
    method: 'POST', headers: { apikey: ctx.env.SUPABASE_KEY!, Authorization: 'Bearer ' + ctx.env.SUPABASE_KEY, 'Content-Type': 'application/json' },
    body: JSON.stringify({ p_actor_id: actor, ...x.yuk }),
  });
  const sar = sarlavhaSorovlari(qs);
  if (typeof sar === 'string') return Response.json({ ok: false, error: sar }, { status: 400 });
  if (sar) {
    const [rp, rr] = await Promise.all([rpcChaqir(sar.pasport), rpcChaqir(sar.royxat)]);
    const [tp, tr] = await Promise.all([rp.text(), rr.text()]);
    if (!rp.ok) { const e = xatoJavobi(tp); return Response.json(e.body, { status: e.status, ...JAVOB }); }
    if (!rr.ok) { const e = xatoJavobi(tr); return Response.json(e.body, { status: e.status, ...JAVOB }); }
    try {
      const p = JSON.parse(tp) as Yuk; const l = JSON.parse(tr) as Yuk;
      // Obyekt ko'rinmasa (tomon ham, egasi ham emas) — pasport RPC TOPILMADI qaytaradi: bitimlar ham ko'rsatilmaydi.
      if (p.ok === false) return Response.json(p, JAVOB);
      return Response.json({ ok: true, pasport: pasportTozala(p.pasport), bitimlar: l.ok === false ? [] : (l.bitimlar ?? []) }, JAVOB);
    } catch { return Response.json({ ok: false, error: 'Noto‘g‘ri javob' }, { status: 502, ...JAVOB }); }
  }
  const s = ukOqishSorovi(qs) ?? bitimSorovi(qs);
  if (typeof s === 'string') return Response.json({ ok: false, error: s }, { status: 400 });
  const r = await rpcChaqir(s);
  const text = await r.text();
  if (!r.ok) { const e = xatoJavobi(text); return Response.json(e.body, { status: e.status, ...JAVOB }); }
  try { return Response.json(JSON.parse(text), JAVOB); } catch { return Response.json({ ok: false, error: 'Noto‘g‘ri javob' }, { status: 502, ...JAVOB }); }
};
