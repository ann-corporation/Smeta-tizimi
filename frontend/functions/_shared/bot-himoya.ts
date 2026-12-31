/**
 * bot-himoya.ts — botlardan va ortiqcha so'rovdan himoya (egasi 2026-12-04, C12 «MUHIM»).
 * Supabase Free/Nano bazasi IO-chegaralangan: so'rovlar to'dasi uni allaqachon bir marta yiqitgan. Qatlamlar (hammasi bazasiz, xotirada):
 *   1) so'rov hajmi: URL/query va tana (Content-Length) chegaralari — bazaga yetmasdan 414/413;
 *   2) IP bo'yicha token-bucket (sinf bo'yicha: auth qattiq, ochiq o'rtacha, umumiy keng) + sessiya bo'yicha bucket;
 *   3) «DB guard»: /api/sb va /api/sb-yoz uchun bir vaqtdagi so'rovlar soni (isolate bo'yicha) va sessiya bo'yicha — oshsa qisqa navbat, keyin 503 + Retry-After.
 * Hamma rad etish: izchil JSON { ok:false, code, error } + Retry-After; log PII siz (IP/cookie/email yo'q — faqat sinf, kod, yo'l).
 * Eslatma: xotira har isolate'ga alohida — bu «pol». Global limit uchun Cloudflare WAF Rate Limiting qoidasi (docs/ops/BOT_HIMOYA.md).
 * Sozlama (ixtiyoriy, sir emas): BOT_HIMOYA_OFF=1 (o'chirish), BOT_HIMOYA_SCALE=2 (barcha limitlarni 2 baravar kengaytirish).
 */

export type HimoyaEnv = { BOT_HIMOYA_OFF?: string; BOT_HIMOYA_SCALE?: string };

/* ───────── token-bucket ───────── */
export type BucketSoz = { sig: number; soniyada: number };
export function tokenOmbor(maksKalit = 5000) {
  const m = new Map<string, { t: number; v: number }>();
  return {
    /** Bitta token olishga urinadi. ok=false bo'lsa — qayta urinish uchun soniya (>=1). */
    ol(kalit: string, s: BucketSoz, hozir = Date.now()): { ok: true } | { ok: false; qaytaS: number } {
      let b = m.get(kalit);
      if (!b) {
        while (m.size >= maksKalit) { const eski = m.keys().next().value; if (eski === undefined) break; m.delete(eski); }
        b = { t: hozir, v: s.sig };
      } else {
        b.v = Math.min(s.sig, b.v + Math.max(0, hozir - b.t) / 1000 * s.soniyada);
        b.t = hozir;
        m.delete(kalit); // LRU: oxiriga
      }
      m.set(kalit, b);
      if (b.v >= 1) { b.v -= 1; return { ok: true }; }
      return { ok: false, qaytaS: Math.max(1, Math.ceil((1 - b.v) / s.soniyada)) };
    },
    olcham: () => m.size,
    tozala: () => m.clear(),
  };
}

/* ───────── DB guard (bir vaqtdagi so'rovlar chegarasi) ───────── */
export type GuardSoz = { maks: number; navbat: number; kutMs: number };
export function dbGuard(s: GuardSoz) {
  let faol = 0;
  const kutuvchi: Array<(ok: boolean) => void> = [];
  const berish = () => { faol--; const n = kutuvchi.shift(); if (n) { faol++; n(true); } };
  return {
    /** release funksiyasi qaytaradi; joy/vaqt bo'lmasa null (chaqiruvchi 503 beradi). */
    async kir(): Promise<(() => void) | null> {
      let berildi = false;
      const qayt = () => { if (!berildi) { berildi = true; berish(); } };
      if (faol < s.maks) { faol++; return qayt; }
      if (kutuvchi.length >= s.navbat) return null;
      const ok = await new Promise<boolean>((res) => {
        const f = (v: boolean) => { clearTimeout(tm); res(v); };
        const tm = setTimeout(() => { const i = kutuvchi.indexOf(f); if (i >= 0) kutuvchi.splice(i, 1); res(false); }, s.kutMs);
        kutuvchi.push(f);
      });
      return ok ? qayt : null;
    },
    holat: () => ({ faol, kutmoqda: kutuvchi.length }),
  };
}

/* ───────── sinflar ───────── */
export type Sinf = 'auth' | 'kod' | 'ochiq' | 'uy' | 'xato' | 'webhook' | 'tick' | 'yuklash' | 'umumiy';
export const SINF_BUCKET: Record<Sinf, BucketSoz | null> = {
  auth: { sig: 10, soniyada: 10 / 60 },     // parol/Google/Telegram/taklif: 10 burst, 10/daq (IP bo'yicha, yo'l bo'yicha alohida)
  kod: { sig: 5, soniyada: 5 / 60 },        // email kod yuborish (pochta xarajati): 5 burst, 5/daq
  ochiq: { sig: 30, soniyada: 30 / 60 },    // sessiyasiz o'qish (bozor/tender/imzo tekshiruvi)
  uy: { sig: 20, soniyada: 20 / 60 },       // uy sotish ochiq snapshot: tasodifiy slug bilan bazani qidirish (M4) — ochiq sinfidan qattiqroq
  xato: { sig: 10, soniyada: 10 / 60 },     // frontend xato jurnali
  webhook: { sig: 300, soniyada: 10 },      // Telegram/Didox: IP umumiy, keng
  tick: null,                               // cron/ichki: o'z sirlari bor — limitlanmaydi
  yuklash: { sig: 60, soniyada: 2 },
  umumiy: { sig: 400, soniyada: 20 },       // IP bo'yicha 1200/daq (ofis NAT uchun keng)
};
/** Sessiya bo'yicha qo'shimcha bucket (cookie/Authorization xeshi): 600/daq. */
export const SESSIYA_BUCKET: BucketSoz = { sig: 150, soniyada: 10 };
/** Tana chegarasi (bayt). null — tekshirilmaydi. */
export const TANA_CHEGARA: Record<Sinf, number | null> = {
  auth: 16_384, kod: 8_192, ochiq: 16_384, uy: 16_384, xato: 8_192, webhook: 1_048_576, tick: null, yuklash: null, umumiy: 8_388_608,
};
export const SB_TANA_CHEGARA = 1_048_576;
export const URL_CHEGARA = { search: 16_384, param: 100 };

const AUTH = new Set(['kirish', 'kirish-google', 'kirish-telegram', 'kirish-taklif', 'royxat', 'royxat-ozi', 'ilova-kirish', 'web-kirish', 'telegram-kirish']);
const KOD = new Set(['kirish-email', 'royxat-email-kod', 'telefon-tasdiq']);   // telefon-tasdiq: har kod pullik (Telegram Gateway) — 5 burst, 5/daq
const OCHIQ = new Set(['bozor-ochiq', 'tender-ochiq', 'imzo-ochiq', 'qr-holat', 'uy-ochiq-lid', 'bozor-rasm', 'web-bilet', 'soglik']);
const WEBHOOK = new Set(['webhook', 'didox-webhook']);
const TICK = /(?:^|-)tick$|^(?:bildirishnoma-yetkaz|kunlik|monitor|reliz|arxiv-tick|ai-ishchi-bajar|ai-salomatlik|db-hajm|kanal)$/;
const YUKLASH = /(?:^|-)yukla(?:sh)?$|^(?:avatar|yuk-dalil|foto-dalil|foto-ai|hujjat-maydoni-yukla|hujjat-yukla|smeta-yukla|hujjat-ol|f2-moslash|loyiha-ai-oqish)$/;
const DB_GUARD_YO = new Set(['sb', 'sb-yoz', 'kesh']);

/**
 * Kanonik bo'lmagan /api yo'li (audit 2026-12-30). Pages yo'naltirgichi harf registrini farqlamaydi: `/api/Gas` ham gas.ts ga boradi,
 * lekin ruxsat (SCOPED_APIS), qulf, modul va so'rov chegarasi oxirgi bo'lakni AYNAN solishtiradi - katta harfli yo'l ularning hammasidan o'tib ketardi.
 * Barcha endpoint fayllari kichik lotin harf, raqam, `.`, `_`, `-` dan iborat; boshqa ko'rinish (katta harf, %-kodlash) bazaga yetmasdan 404 oladi.
 */
export const apiYolNotogri = (pathname: string): boolean =>
  /^\/api(?:\/|$)/i.test(pathname) && !/^\/api(?:\/[a-z0-9._-]+)*\/?$/.test(pathname);

export function sinfla(pathname: string, method: string): { sinf: Sinf; api: string } | null {
  if (!pathname.startsWith('/api/')) return null;
  const qismlar = pathname.split('/').filter(Boolean);
  const api = qismlar.at(-1) ?? '';
  if (method === 'OPTIONS' || method === 'HEAD') return null;
  let sinf: Sinf = 'umumiy';
  if (KOD.has(api)) sinf = 'kod';
  else if (AUTH.has(api) && (method !== 'GET' || api === 'kirish-taklif')) sinf = 'auth';
  else if (api === 'xato') sinf = 'xato';
  else if (WEBHOOK.has(api) || /^\/api\/tolov\/(payme|click\/(prepare|complete))$/.test(pathname)) sinf = 'webhook';   // Payme/Click callbacklari: provayder IP si, keng
  else if (api === 'uy-ochiq') sinf = 'uy';
  else if (OCHIQ.has(api)) sinf = 'ochiq';
  else if (TICK.test(api)) sinf = 'tick';
  else if (YUKLASH.test(api)) sinf = 'yuklash';
  return { sinf, api };
}

/* ───────── javoblar ───────── */
const KOD_XABAR: Record<string, string> = {
  KOP_SOROV: 'Juda ko‘p so‘rov. Birozdan keyin qayta urinib ko‘ring.',
  BAZA_BAND: 'Tizim hozir band. Bir necha soniyadan keyin qayta urinib ko‘ring.',
  TANA_KATTA: 'So‘rov hajmi juda katta.',
  URL_UZUN: 'So‘rov manzili juda uzun.',
};
export function rad(kod: 'KOP_SOROV' | 'BAZA_BAND' | 'TANA_KATTA' | 'URL_UZUN', status: number, qaytaS?: number): Response {
  const h: Record<string, string> = { 'Cache-Control': 'no-store' };
  if (qaytaS) h['Retry-After'] = String(qaytaS);
  return Response.json({ ok: false, code: kod, error: KOD_XABAR[kod], ...(qaytaS ? { retry_after: qaytaS } : {}) }, { status, headers: h });
}
/** Jurnal PII siz: IP, cookie, email, so'rov tanasi yozilmaydi. */
function jurnal(sinf: string, kod: string, api: string) {
  try { console.warn(JSON.stringify({ t: 'bot-himoya', sinf, kod, api })); } catch { /* jurnal himoyani buzmasin */ }
}

/** FNV-1a — sessiya belgisi (cookie/Authorization qiymati saqlanmaydi, qaytarib bo'lmaydi). */
export function belgi(s: string): string {
  let h = 0x811c9dc5;
  for (let i = 0; i < s.length; i++) { h ^= s.charCodeAt(i); h = Math.imul(h, 0x01000193) >>> 0; }
  return h.toString(36);
}
const sessiyaBelgi = (r: Request): string | null => {
  const c = r.headers.get('Cookie')?.match(/(?:^|;\s*)sess=([^;]+)/)?.[1];
  const a = r.headers.get('Authorization');
  const q = c || a;
  return q ? belgi(q) : null;
};

/* ───────── holat (isolate bo'yicha) ───────── */
const ipOmbor = tokenOmbor(); const sessOmbor = tokenOmbor();
const sbGuard = dbGuard({ maks: 12, navbat: 24, kutMs: 4000 });
const sbYozGuard = dbGuard({ maks: 6, navbat: 12, kutMs: 4000 });
const sessFaol = new Map<string, number>(); // sessiya bo'yicha bir vaqtdagi /api/sb
export const SESSIYA_PARALLEL = 10;
export const himoyaTozala = () => { ipOmbor.tozala(); sessOmbor.tozala(); sessFaol.clear(); };

const olcha = (env: HimoyaEnv) => { const n = Number(env.BOT_HIMOYA_SCALE); return Number.isFinite(n) && n >= 0.1 && n <= 100 ? n : 1; };
const kengaytir = (b: BucketSoz, k: number): BucketSoz => ({ sig: b.sig * k, soniyada: b.soniyada * k });

/** null — o'tkazish; Response — rad. Tana o'qilmaydi (faqat Content-Length), shuning uchun ctx.next() ga zarar qilmaydi. */
export function himoyaTekshir(req: Request, env: HimoyaEnv = {}, hozir = Date.now()): Response | null {
  if (String(env.BOT_HIMOYA_OFF ?? '') === '1') return null;
  const url = new URL(req.url);
  const s = sinfla(url.pathname, req.method);
  if (!s) return null;
  const { sinf, api } = s;
  const k = olcha(env);

  if (url.search.length > URL_CHEGARA.search || [...url.searchParams.keys()].length > URL_CHEGARA.param) { jurnal(sinf, 'URL_UZUN', api); return rad('URL_UZUN', 414); }
  if (req.method !== 'GET') {
    const cl = Number(req.headers.get('Content-Length'));
    const chegara = api === 'sb' ? SB_TANA_CHEGARA : TANA_CHEGARA[sinf];
    if (chegara !== null && Number.isFinite(cl) && cl > chegara) { jurnal(sinf, 'TANA_KATTA', api); return rad('TANA_KATTA', 413); }
  }

  const soz = SINF_BUCKET[sinf];
  if (!soz) return null;
  const ip = req.headers.get('CF-Connecting-IP');
  if (ip) {
    // Auth/kod/ochiq: yo'l bo'yicha alohida kalit; umumiy: IP bo'yicha bitta.
    const kalit = sinf === 'umumiy' ? 'u|' + ip : sinf + '|' + api + '|' + ip;
    const r = ipOmbor.ol(kalit, kengaytir(soz, k), hozir);
    if (!r.ok) { jurnal(sinf, 'KOP_SOROV', api); return rad('KOP_SOROV', 429, r.qaytaS); }
  }
  if (sinf === 'umumiy' || sinf === 'yuklash') {
    const sb = sessiyaBelgi(req);
    if (sb) {
      const r = sessOmbor.ol(sb, kengaytir(SESSIYA_BUCKET, k), hozir);
      if (!r.ok) { jurnal(sinf, 'KOP_SOROV_SESSIYA', api); return rad('KOP_SOROV', 429, r.qaytaS); }
    }
  }
  return null;
}

/** /api/sb va /api/sb-yoz uchun bir vaqtdagi so'rovlar chegarasi. Handler tugagach release chaqiriladi. */
export async function dbGuardBilanOt(req: Request, env: HimoyaEnv, bajar: () => Promise<Response>): Promise<Response> {
  if (String(env.BOT_HIMOYA_OFF ?? '') === '1' || req.method !== 'POST') return bajar();
  const api = new URL(req.url).pathname.split('/').filter(Boolean).at(-1) ?? '';
  if (!new URL(req.url).pathname.startsWith('/api/') || !DB_GUARD_YO.has(api)) return bajar();
  const sb = sessiyaBelgi(req);
  if (sb && (sessFaol.get(sb) ?? 0) >= SESSIYA_PARALLEL * olcha(env)) { jurnal('dbguard', 'SESSIYA_BAND', api); return rad('BAZA_BAND', 503, 2); }
  const kamaytir = () => { if (!sb) return; const n = (sessFaol.get(sb) ?? 1) - 1; if (n <= 0) sessFaol.delete(sb); else sessFaol.set(sb, n); };
  if (sb) sessFaol.set(sb, (sessFaol.get(sb) ?? 0) + 1); // navbatda kutayotganlar ham hisobda (sinxron, poyga yo'q)
  const rel = await (api === 'sb' || api === 'kesh' ? sbGuard : sbYozGuard).kir();
  if (!rel) { kamaytir(); jurnal('dbguard', 'BAZA_BAND', api); return rad('BAZA_BAND', 503, 3); }
  try { return await bajar(); } finally { rel(); kamaytir(); }
}
export const guardHolat = () => ({ sb: sbGuard.holat(), sbYoz: sbYozGuard.holat() });
