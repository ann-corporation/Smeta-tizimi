/**
 * uy-ochiq.ts — UY SOTISH OCHIQ SAHIFASI (shaxmatka) uchun snapshot R2 keshi va so'rov (lid) yuki.
 * Migratsiya: 20270212004300_t2_sotuv_ochiq_v1.sql. Namuna: obyekt-paket-r2.ts (#983).
 *
 * Qoida: ochiq sahifa har ko'rishda Postgres'ga KIRMAYDI.
 *   Ko'rish  : edge kesh (Cache API, 60 s) -> R2 `kesh/uy-ochiq/v1/<slug>.json` (muhr bilan) -> faqat R2 da yo'q bo'lsa bir marta bazadan qurib R2 ga yoziladi.
 *   Qayta qurish: sotuvchi sotuv yozuvini (birlik, narx, bron, bitim, sozlama) saqlaganda shlyuz (sb-yoz) `uyOchiqYangila` ni fonda chaqiradi:
 *     kompaniya sahifalari ro'yxati + muhri BITTA RPC da; muhri R2 dagidan farq qilgandagina snapshot qayta quriladi.
 *   Zaxira: R2 dagi nusxa 10 daqiqadan eski bo'lsa, ko'rish fonda bitta yengil muhr so'rovi yuboradi (MCP/SQL orqali o'zgargan bo'lsa ham tuzaladi);
 *     o'chirilgan sahifa R2 dan olib tashlanadi. Demak bazaga yuk: sahifaga ko'pi bilan 6 ta indeksli so'rov/soat, ko'rishlar soniga bog'liq emas.
 * Har qanday R2 xatosi = kesh yo'q (bazadan quriladi). R2 ga yozish faqat r2Yoz orqali (yagona yozish nuqtasi qoidasi).
 * Snapshotda shaxsiy ma'lumot YO'Q (mijoz, telefon, bitim, to'lov, eskrou) — RPC shuni kafolatlaydi.
 */
import { r2Yoz, r2Ochir, r2Oqi, r2Bosh, type R2Bucket as R2B } from './r2-saqlash';
import { supabaseBaseUrl } from './supabase-url';

export const UY_R2_PREFIKS = 'kesh/uy-ochiq/v1/';
export const UY_SLUG = /^[a-z0-9][a-z0-9-]{2,48}$/;
export const UY_MAX_BAYT = 8 * 1024 * 1024;
/** R2 nusxasi shundan eski bo'lsa, ko'rish fonda muhrni tekshiradi. */
export const UY_TEKSHIR_S = 600;
/** Yo'q (noma'lum/o'chirilgan) slug belgisi: tasodifiy slug bilan bazani qidirishni to'sadi (M4). R2 uploaded yoshi shu muddatdan oshsa qayta tekshiriladi. */
export const UY_YOQ_PREFIKS = UY_R2_PREFIKS + '_yoq/';
export const UY_YOQ_S = 600;
export const UY_EDGE_KESH = 'public, max-age=15, s-maxage=60, stale-while-revalidate=300';

export type UyEnv = { SUPABASE_URL: string; SUPABASE_KEY: string; PAKET_KESH_R2?: R2Bucket; UY_OCHIQ_R2?: string; TURNSTILE_SECRET?: string };

export const uyKalit = (slug: string) => UY_R2_PREFIKS + slug + '.json';
export const yoqKalit = (slug: string) => UY_YOQ_PREFIKS + slug;
export const slugOl = (v: unknown): string | null => {
  const s = typeof v === 'string' ? v.trim().toLowerCase() : '';
  return UY_SLUG.test(s) ? s : null;
};
export const uyBucket = (env: UyEnv): R2B | null => (env.UY_OCHIQ_R2 === '0' || !env.PAKET_KESH_R2 ? null : (env.PAKET_KESH_R2 as unknown as R2B));

/** Sotuvchi yozuvlaridan qaysilari ochiq sahifa ko'rinishini o'zgartirishi mumkin (grafik/to'lov — YO'Q). */
export const UY_OCHIQ_TA_SIR = new Set([
  'sotuv_loyiha_saqla_v1', 'sotuv_birlik_saqla_v1', 'sotuv_narx_ozgartir_v1', 'sotuv_birlik_holat_v1',
  'sotuv_bitim_saqla_v1', 'sotuv_bron_v1', 'sotuv_bron_bekor_v1', 'sotuv_ochiq_sozla_v1',
]);

async function rpc(env: UyEnv, nom: string, body: unknown): Promise<{ status: number; json: Record<string, unknown> | null }> {
  const r = await fetch(supabaseBaseUrl(env.SUPABASE_URL) + '/rest/v1/rpc/' + nom, {
    method: 'POST',
    headers: { apikey: env.SUPABASE_KEY, Authorization: 'Bearer ' + env.SUPABASE_KEY, 'Content-Type': 'application/json' },
    body: JSON.stringify(body),
  });
  const json = await r.json().catch(() => null) as Record<string, unknown> | null;
  return { status: r.status, json: json && typeof json === 'object' ? json : null };
}

export type SnapshotNatija =
  | { ok: true; matn: string; muhr: string }
  | { ok: false; code: 'TOPILMADI' | 'SERVER_YANGILANMAGAN' | 'SERVER_XATO' };

/** BAZADAN quradi (faqat R2 da yo'q yoki muhr o'zgargan holatda). */
export async function snapshotQur(env: UyEnv, slug: string): Promise<SnapshotNatija> {
  try {
    const r = await rpc(env, 't2_sotuv_ochiq_snapshot_v1', { p_slug: slug });
    if (r.status === 404) return { ok: false, code: 'SERVER_YANGILANMAGAN' };
    if (r.status >= 400 || !r.json) return { ok: false, code: 'SERVER_XATO' };
    if (r.json.ok !== true) return { ok: false, code: r.json.code === 'TOPILMADI' ? 'TOPILMADI' : 'SERVER_XATO' };
    const matn = JSON.stringify(r.json);
    return { ok: true, matn, muhr: String(r.json.muhr ?? '') };
  } catch { return { ok: false, code: 'SERVER_XATO' }; }
}

export async function muhrOl(env: UyEnv, slug: string): Promise<{ ok: true; muhr: string } | { ok: false; topilmadi: boolean }> {
  try {
    const r = await rpc(env, 't2_sotuv_ochiq_muhr_v1', { p_slug: slug });
    if (r.json?.ok === true) return { ok: true, muhr: String(r.json.muhr) };
    return { ok: false, topilmadi: r.json?.code === 'TOPILMADI' };
  } catch { return { ok: false, topilmadi: false }; }
}

export async function snapshotYoz(bucket: R2B, slug: string, matn: string, muhr: string): Promise<boolean> {
  try {
    const bayt = new TextEncoder().encode(matn);
    if (bayt.byteLength === 0 || bayt.byteLength > UY_MAX_BAYT || !muhr) return false;
    await r2Yoz(bucket, uyKalit(slug), bayt, { httpMetadata: { contentType: 'application/json; charset=utf-8' }, customMetadata: { muhr } });
    return true;
  } catch { return false; }
}

export type R2Nusxa = { matn: string; muhr: string; yoshS: number };
export async function snapshotOqi(bucket: R2B, slug: string, hozir = Date.now()): Promise<R2Nusxa | null> {
  try {
    const obj = await r2Oqi(bucket, uyKalit(slug));
    if (!obj) return null;
    const muhr = String(obj.customMetadata?.muhr ?? '');
    if (!muhr) { await obj.body?.cancel?.().catch?.(() => {}); return null; }
    const matn = await new Response(obj.body).text();
    const yuk = obj.uploaded instanceof Date ? obj.uploaded.getTime() : hozir;
    return { matn, muhr, yoshS: Math.max(0, Math.floor((hozir - yuk) / 1000)) };
  } catch { return null; }
}

/** Salbiy kesh: slug yo'q deb belgilangan va belgi yangi (<10 daq) bo'lsa true. R2 xatosi = false (kesh yo'q). */
export async function yoqBelgisiBormi(bucket: R2B, slug: string, hozir = Date.now()): Promise<boolean> {
  try {
    const h = await r2Bosh(bucket, yoqKalit(slug)) as { uploaded?: Date } | null;
    if (!h) return false;
    const yuk = h.uploaded instanceof Date ? h.uploaded.getTime() : 0;
    return hozir - yuk < UY_YOQ_S * 1000;
  } catch { return false; }
}
export async function yoqBelgisiYoz(bucket: R2B, slug: string): Promise<void> {
  try { await r2Yoz(bucket, yoqKalit(slug), new Uint8Array([48]), { httpMetadata: { contentType: 'text/plain' } }); } catch { /* kesh ixtiyoriy */ }
}
/** Sahifa o'chirilganda: snapshot (va yo'q-belgisi) darhol olib tashlanadi. */
export async function uyOchiqTozala(env: UyEnv, slug: string | null | undefined): Promise<boolean> {
  const b = uyBucket(env); const s = slugOl(slug);
  if (!b || !s) return false;
  try { await r2Ochir(b, uyKalit(s)); return true; } catch { return false; }
}
/** Sotuv yozuvidan keyin (fonda): kompaniyaning ochiq sahifalari muhri R2 dagidan farq qilsa qayta quriladi; o'chirilgan sahifa R2 dan olinadi. */
export async function uyOchiqYangila(env: UyEnv, kompaniyaId: number, eskiSlug?: string | null): Promise<{ qurildi: number; ochirildi: number }> {
  const b = uyBucket(env);
  const natija = { qurildi: 0, ochirildi: 0 };
  if (!b || !Number.isSafeInteger(kompaniyaId) || kompaniyaId <= 0) return natija;
  try {
    const r = await rpc(env, 't2_sotuv_ochiq_slug_royxat_v1', { p_kompaniya_id: kompaniyaId });
    if (r.json?.ok !== true || !Array.isArray(r.json.sahifalar)) return natija;
    const faol = new Map<string, string>();
    for (const x of r.json.sahifalar as Array<{ slug?: unknown; muhr?: unknown }>) {
      const s = slugOl(x.slug); if (s) faol.set(s, String(x.muhr));
    }
    // Slug almashgan yoki sahifa o'chirilgan: eski nusxa R2 da qolmasligi shart.
    const es = slugOl(eskiSlug);
    if (es && !faol.has(es)) { await r2Ochir(b, uyKalit(es)).catch(() => {}); natija.ochirildi++; }
    for (const [slug, muhr] of faol) {
      await r2Ochir(b, yoqKalit(slug)).catch(() => {}); // yangi yoqilgan slug: salbiy belgi qolmasin
      const h = await r2Bosh(b, uyKalit(slug)).catch(() => null) as { customMetadata?: Record<string, string> } | null;
      if (h?.customMetadata?.muhr === muhr) continue;
      const q = await snapshotQur(env, slug);
      if (q.ok && await snapshotYoz(b, slug, q.matn, q.muhr)) natija.qurildi++;
    }
  } catch { /* kesh ixtiyoriy: sotuvchi yozuvi buzilmaydi */ }
  return natija;
}

/** Yuklash: ochiq sahifa bitta so'rovda (R2 -> bazadan faqat miss). `fon` — waitUntil. */
export async function snapshotBer(env: UyEnv, slug: string, fon: (p: Promise<unknown>) => void): Promise<SnapshotNatija> {
  const b = uyBucket(env);
  if (b) {
    const n = await snapshotOqi(b, slug);
    if (n) {
      if (n.yoshS > UY_TEKSHIR_S) {
        fon((async () => {
          const m = await muhrOl(env, slug);
          if (m.ok && m.muhr === n.muhr) { await snapshotYoz(b, slug, n.matn, n.muhr); return; } // yoshini yangilaydi (bitta put)
          if (!m.ok && m.topilmadi) { await r2Ochir(b, uyKalit(slug)).catch(() => {}); await yoqBelgisiYoz(b, slug); return; }
          if (m.ok) { const q = await snapshotQur(env, slug); if (q.ok) await snapshotYoz(b, slug, q.matn, q.muhr); }
        })());
      }
      return { ok: true, matn: n.matn, muhr: n.muhr };
    }
  }
  // R2 da yo'q: avval salbiy belgi (R2), keyin arzon indeksli mavjudlik tekshiruvi; faqat mavjud bo'lsa snapshot quriladi (M4).
  if (b && await yoqBelgisiBormi(b, slug)) return { ok: false, code: 'TOPILMADI' };
  const m = await muhrOl(env, slug);
  if (!m.ok && m.topilmadi) { if (b) fon(yoqBelgisiYoz(b, slug)); return { ok: false, code: 'TOPILMADI' }; }
  const q = await snapshotQur(env, slug);
  if (q.ok && b) fon(snapshotYoz(b, slug, q.matn, q.muhr));
  return q;
}

/* ───────────── so'rov (lid) yuki ───────────── */
const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[1-8][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i;
export type LidYuk = { ok: true; slug: string; p: Record<string, unknown>; op: string } | { ok: false; code: string };

/** Tana oq ro'yxatdan; hamma matn kesiladi. Honeypot (`sayt`) to'lgan bo'lsa — code 'BOT' (shlyuz jim muvaffaqiyat qaytaradi). */
export function lidYuk(tana: unknown): LidYuk {
  if (!tana || typeof tana !== 'object' || Array.isArray(tana)) return { ok: false, code: 'TALAB_NOTOGRI' };
  const t = tana as Record<string, unknown>;
  const slug = slugOl(t.slug);
  if (!slug) return { ok: false, code: 'TALAB_NOTOGRI' };
  if (typeof t.sayt === 'string' && t.sayt.trim() !== '') return { ok: false, code: 'BOT' };
  const op = String(t.operation_id ?? '');
  if (!UUID.test(op)) return { ok: false, code: 'OPERATION_ID' };
  const s = (v: unknown, n: number) => (typeof v === 'string' ? v.slice(0, n) : '');
  const bid = Number(t.birlik_id);
  const p: Record<string, unknown> = {
    ism: s(t.ism, 100), telefon: s(t.telefon, 30), telegram: s(t.telegram, 40), usul: s(t.usul, 12) || 'qongiroq',
    izoh: s(t.izoh, 300), rozilik: t.rozilik === true,
    ...(Number.isSafeInteger(bid) && bid > 0 ? { birlik_id: bid } : {}),
  };
  return { ok: true, slug, p, op };
}

export const LID_XATO: Record<string, { status: number; xabar: string }> = {
  TALAB_NOTOGRI: { status: 400, xabar: 'So‘rov noto‘g‘ri.' },
  OPERATION_ID: { status: 400, xabar: 'So‘rov identifikatori noto‘g‘ri.' },
  ISM_NOTOGRI: { status: 400, xabar: 'Ismingizni kiriting.' },
  TELEFON_NOTOGRI: { status: 400, xabar: 'Telefon raqami noto‘g‘ri.' },
  TELEGRAM_NOTOGRI: { status: 400, xabar: 'Telegram nomi noto‘g‘ri.' },
  TELEGRAM_KERAK: { status: 400, xabar: 'Telegram nomingizni kiriting.' },
  USUL_NOTOGRI: { status: 400, xabar: 'Aloqa usuli noto‘g‘ri.' },
  ROZILIK_KERAK: { status: 400, xabar: 'Ma’lumotlarni qayta ishlashga rozilik kerak.' },
  TOPILMADI: { status: 404, xabar: 'Sahifa topilmadi.' },
  KOP_SOROV: { status: 429, xabar: 'So‘rovlar juda ko‘p. Birozdan keyin urinib ko‘ring.' },
  SERVER_YANGILANMAGAN: { status: 503, xabar: 'Xizmat hozir mavjud emas.' },
  SERVER_XATO: { status: 500, xabar: 'Xizmat hozir mavjud emas.' },
};

/** Lid RPC chaqiruvi; natija shlyuz javobiga (status + xavfsiz tana). */
export async function lidYubor(env: UyEnv, slug: string, p: Record<string, unknown>, op: string): Promise<{ status: number; tana: Record<string, unknown> }> {
  try {
    const r = await rpc(env, 't2_sotuv_ochiq_lid_v1', { p_slug: slug, p, p_operation_id: op });
    if (r.status === 404) return { status: 503, tana: { ok: false, code: 'SERVER_YANGILANMAGAN' } };
    if (r.status >= 400 || !r.json) return { status: 500, tana: { ok: false, code: 'SERVER_XATO' } };
    if (r.json.ok === true) return { status: 200, tana: { ok: true, birlik_band: r.json.birlik_band === true } };
    const code = typeof r.json.code === 'string' && LID_XATO[r.json.code] ? r.json.code : 'SERVER_XATO';
    return { status: LID_XATO[code].status, tana: { ok: false, code, error: LID_XATO[code].xabar } };
  } catch { return { status: 500, tana: { ok: false, code: 'SERVER_XATO' } }; }
}
