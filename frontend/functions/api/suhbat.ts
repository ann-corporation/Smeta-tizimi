/**
 * /api/suhbat — QURAI ichki messenger BFF (ADR: docs/architecture/SUHBAT_ADR_2026-12.md, kontrakt: workers/suhbat/kontrakt/v1).
 *
 *  - Aktor FAQAT sessiyadan (cookie yoki desktop/Android Bearer — `sessiyaOl`), vakolat yangi DB dan (`roleAuthority`):
 *    Worker'ga faqat foydalanuvchi id va FAOL kompaniyalari sarlavhada uzatiladi. Tanadagi actor/kompaniya ro'yxatiga ishonilmaydi.
 *  - Worker `qurai-suhbat` — faqat service binding (`SUHBAT`); binding yo'q bo'lsa 503 SUHBAT_OCHIQ_EMAS (UI bo'limni yashiradi).
 *  - Kim bilan suhbat ochish mumkin — `t2_suhbat_hamroh_ruxsat_v1`: tizimdagi har qanday FAOL akkaunt (kompaniya sharti yo'q), lekin qabul qiluvchining maxfiylik sozlamalari (kim yoza oladi / guruhga qo'sha oladi) va blok SERVERDA hisobga olinadi; odam qidiruvi — `t2_suhbat_odam_qidir_v1`. Ismlar — `t2_suhbat_profillar_v1`,
 *    idlar faqat Worker a'zoligidan olinadi (shaxsiy 1:1 hamrohi kompaniyadan chiqsa ham ismi ko'rinadi).
 *  - Xabar matni Postgres'ga yozilmaydi va loglanmaydi.
 *
 * POST { amal: 'royxat' | 'dm' | 'guruh' | 'info' | 'tarix' | 'yubor' | 'oqildi' | 'qidir' | 'sozlama' | 'sozlama_yoz' | 'blok' | 'kontakt' | 'telefon' | 'faollik' | 'havola' | 'havola_bekor' | 'taklif_yubor' | 'havola_kirish'
 *        | 'tahrir' | 'ochir' | 'reaksiya' | 'xabar_qidir' | 'sozla' | 'uzat' | 'karta_yubor' | 'kartalar' | 'hujjat_tanla', ... }
 * Fayl va rasm — /api/suhbat-media. Sayt ham, Android/desktop ham (Bearer) shu bitta yo'ldan foydalanadi.
 */
import { sessiyaOl, type Sess } from '../_shared/auth';
import { roleAuthority, sessiyaYaroqsizmi, yaroqsizSessiyaJavob } from '../_shared/role-authority';
import { supabaseBaseUrl } from '../_shared/supabase-url';
import { botIdmi, botProfillari } from '../_shared/bot-katalog';

export type SuhbatEnv = { SESSIYA_KALIT: string; SUPABASE_URL: string; SUPABASE_KEY: string; SUHBAT?: { fetch: (r: Request) => Promise<Response> } };
type J = Record<string, unknown>;

const NO_STORE = { 'Cache-Control': 'no-store' };
export const json = (b: unknown, status = 200) => Response.json(b, { status, headers: NO_STORE });
const xato = (code: string, status: number) => json({ ok: false, code }, status);
const ICHKI = 'https://suhbat.ichki';
const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/;
const SUHBAT_ID = /^(dm-[1-9]\d{0,18}-[1-9]\d{0,18}|g-[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12})$/;
const musbat = (v: unknown): number | null => (typeof v === 'number' && Number.isSafeInteger(v) && v > 0 ? v : null);

/** Sessiya → aktor (id + faol kompaniyalar). Javob — xato Response bo'lishi mumkin. */
export async function suhbatAktor(request: Request, env: SuhbatEnv, keshlangan?: Sess | null): Promise<{ u: number; k: number[] } | Response> {
  const verified = await sessiyaOl(request, env);
  if (!verified || !Number.isSafeInteger(verified.foydalanuvchi_id) || !verified.foydalanuvchi_id) return xato('SESSIYA_YOQ', 401);
  const sess = keshlangan ?? await roleAuthority(verified, env);
  if (!sess && sessiyaYaroqsizmi(verified)) return yaroqsizSessiyaJavob();
  if (!sess) return xato('AUTHORITY_UNAVAILABLE', 503);
  const k = [...new Set((sess.kompaniyalar ?? []).map(a => a.kompaniya_id).filter(id => Number.isSafeInteger(id) && id > 0))];
  return { u: verified.foydalanuvchi_id as number, k };
}

/** Cookie so'rovlarida CSRF himoyasi (Bearer — desktop/Android — o'z originiga ega va cookie ishlatmaydi). */
export function originYaroqli(request: Request): boolean {
  if (request.headers.has('Authorization')) return true;
  const origin = request.headers.get('Origin');
  if (request.headers.get('Sec-Fetch-Site') === 'cross-site') return false;
  return !origin || origin === new URL(request.url).origin;
}

/** Worker so'rovi: aktor sarlavhalari faqat shu yerda qo'yiladi. */
export function ichkiSorov(aktor: { u: number; k: number[] }, yol: string, init: { method?: string; body?: unknown; headers?: HeadersInit } = {}): Request {
  const h = new Headers(init.headers);
  h.set('x-suhbat-u', String(aktor.u));
  h.set('x-suhbat-k', aktor.k.join(','));
  if (init.body !== undefined) h.set('Content-Type', 'application/json');
  return new Request(ICHKI + yol, { method: init.method ?? 'GET', headers: h, body: init.body === undefined ? undefined : JSON.stringify(init.body) });
}

/** Oxirgi faollik (RPC o'zi ham yozuvni cheklaydi). Xato asosiy amalni to'xtatmaydi. «Oxirgi faollik» daqiqa aniqligida emas, taxminiy ko'rsatiladi: shu isolate'da bir foydalanuvchi uchun FAOLLIK_YOZ_MIN_MS ichida takroriy yozuv o'tkazib yuboriladi (KAM-SOROV; Free baza yozuvi). */
export const FAOLLIK_YOZ_MIN_MS = 60_000;
const faollikOxirgi = new Map<number, number>();
export function faollikKeshTozala(): void { faollikOxirgi.clear(); }
export async function faollikYoz(env: SuhbatEnv, u: number): Promise<void> {
  const hozir = Date.now();
  const oxirgi = faollikOxirgi.get(u);
  if (oxirgi !== undefined && hozir - oxirgi < FAOLLIK_YOZ_MIN_MS) return;
  if (faollikOxirgi.size > 5000) faollikOxirgi.clear();
  faollikOxirgi.set(u, hozir);
  await rpc(env, 't2_suhbat_faollik_yoz_v1', { p_actor_id: u });
}

export async function rpc(env: SuhbatEnv, nom: string, yuk: J): Promise<J | null> {
  try {
    const r = await fetch(supabaseBaseUrl(env.SUPABASE_URL) + '/rest/v1/rpc/' + nom, {
      method: 'POST', headers: { apikey: env.SUPABASE_KEY, Authorization: 'Bearer ' + env.SUPABASE_KEY, 'Content-Type': 'application/json' }, body: JSON.stringify(yuk),
    });
    if (!r.ok) return null;
    const j = await r.json();
    return j && typeof j === 'object' ? (j as J) : null;
  } catch { return null; }
}

export async function worker(env: SuhbatEnv, req: Request): Promise<{ status: number; body: J }> {
  try {
    const r = await env.SUHBAT!.fetch(req);
    const body = (await r.json().catch(() => null)) as J | null;
    return { status: r.status, body: body ?? { ok: false, code: 'ICHKI_XATO' } };
  } catch { return { status: 502, body: { ok: false, code: 'SUHBAT_ULANMADI' } }; }
}

async function profillar(env: SuhbatEnv, u: number, idlar: Iterable<number | null | undefined>): Promise<J> {
  const uniq = [...new Set([...idlar].filter((x): x is number => typeof x === 'number' && x > 0))].slice(0, 200);
  if (!uniq.length) return {};
  const botlar = botProfillari(uniq); // F6 xizmat botlari: ism katalogdan (DB chaqirilmaydi)
  const odamlar = uniq.filter(x => !botIdmi(x));
  if (!odamlar.length) return botlar;
  const j = await rpc(env, 't2_suhbat_profillar_v1', { p_actor_id: u, p_idlar: odamlar });
  return { ...botlar, ...(j?.ok === true && j.profillar && typeof j.profillar === 'object' ? (j.profillar as J) : {}) };
}

const chiqar = (w: { status: number; body: J }, qoshimcha: J = {}) =>
  json(w.body.ok === true ? { ...w.body, ...qoshimcha } : { ok: false, code: String(w.body.kod ?? w.body.code ?? 'ICHKI_XATO') }, w.status);

/** Guruh havolasini boshqarish huquqi: faqat kompaniyasiz GURUH egasi/admini. Qaytadi: suhbat id yoki xato javobi. */
async function guruhAdmin(env: SuhbatEnv, aktor: { u: number; k: number[] }, sid: string | null): Promise<Response | null> {
  if (!sid || !sid.startsWith('g-')) return xato('TALAB_NOTOGRI', 400);
  const w = await worker(env, ichkiSorov(aktor, `/v1/suhbat/${sid}`));
  if (w.body.ok !== true) return chiqar(w);
  const info = w.body.info as J;
  const men = ((info.azolar as J[] | undefined) ?? []).find(a => a.u === aktor.u);
  if (info.kompaniya_id != null) return xato('KOMPANIYA_YOPIQ', 403);
  if (!men || (men.rol !== 'egasi' && men.rol !== 'admin')) return xato('RUXSAT_YOQ', 403);
  return null;
}

/** 1:1 suhbatga yozish mumkinmi (blok/maxfiylik har yuborishda serverda qayta tekshiriladi). Guruhda — a'zolikni Worker tekshiradi. */
export async function dmYozish(env: SuhbatEnv, u: number, sid: string): Promise<Response | null> {
  if (!sid.startsWith('dm-')) return null;
  const [x, y] = sid.slice(3).split('-').map(Number);
  const r = await rpc(env, 't2_suhbat_yozish_mumkin_v1', { p_actor_id: u, p_hamroh_id: x === u ? y : x });
  if (!r) return xato('AUTHORITY_UNAVAILABLE', 503);
  return r.ok === true && r.mumkin === true ? null : xato('RUXSAT_YOQ', 403);
}
export const suhbatIdmi = (v: unknown): v is string => typeof v === 'string' && SUHBAT_ID.test(v);
export const klientIdmi = (v: unknown): v is string => typeof v === 'string' && UUID.test(v);

const KARTA_JADVAL = ['t2_akt', 't2_aosr', 't2_erp_taminot'];
const kartaHavola = (v: unknown): { jadval: string; id: number } | null => {
  const o = v && typeof v === 'object' ? (v as J) : null;
  const id = musbat(o?.id);
  return o && id !== null && typeof o.jadval === 'string' && KARTA_JADVAL.includes(o.jadval) ? { jadval: o.jadval, id } : null;
};

const havolaUrl = (origin: string, kod: string) => `${origin}/suhbat?havola=${kod}`;

export async function suhbatAmal(env: SuhbatEnv, aktor: { u: number; k: number[] }, b: J, origin = ''): Promise<Response> {
  const talab = () => xato('TALAB_NOTOGRI', 400);
  const sid = typeof b.suhbat === 'string' && SUHBAT_ID.test(b.suhbat) ? b.suhbat : null;

  switch (b.amal) {
    case 'royxat': {
      await faollikYoz(env, aktor.u);
      const w = await worker(env, ichkiSorov(aktor, '/v1/royxat'));
      if (w.body.ok !== true) return chiqar(w);
      const royxat = Array.isArray(w.body.royxat) ? (w.body.royxat as J[]) : [];
      return chiqar(w, { men: aktor.u, profillar: await profillar(env, aktor.u, royxat.flatMap(e => [e.hamroh as number, e.oxirgi_muallif as number])) });
    }
    case 'dm': {
      const hamroh = musbat(b.hamroh);
      if (hamroh === null || hamroh === aktor.u) return talab();
      const r = await rpc(env, 't2_suhbat_hamroh_ruxsat_v1', { p_actor_id: aktor.u, p_idlar: [hamroh], p_kompaniya_id: null });
      if (!r) return xato('AUTHORITY_UNAVAILABLE', 503);
      if (r.ok !== true || !Array.isArray(r.ruxsat) || !r.ruxsat.includes(hamroh)) return xato('RUXSAT_YOQ', 403);
      const w = await worker(env, ichkiSorov(aktor, '/v1/dm', { method: 'POST', body: { hamroh } }));
      return chiqar(w, { profillar: r.profillar ?? {} });
    }
    case 'guruh': {
      if (typeof b.klient_id !== 'string' || !UUID.test(b.klient_id) || typeof b.nom !== 'string' || !Array.isArray(b.azolar) || b.azolar.length > 199) return talab();
      const azolar = [...new Set(b.azolar.map(musbat))].filter((x): x is number => x !== null && x !== aktor.u);
      if (azolar.length !== b.azolar.filter(x => x !== aktor.u).length) return talab();
      const kompaniya = b.kompaniya_id == null ? null : musbat(b.kompaniya_id);
      if (b.kompaniya_id != null && (kompaniya === null || !aktor.k.includes(kompaniya))) return xato('RUXSAT_YOQ', 403);
      let prof: J = {};
      let qoshiladi = azolar;
      let taklif: number[] = [];
      if (azolar.length) {
        // Umumiy guruh: «kim meni guruhga qo'sha oladi» sozlamasi; ruxsat bermaganlar qo'shilmaydi — taklif havolasi uchun `taklif_kerak`. Kompaniya guruhi ichki: faqat a'zolik.
        const r = await rpc(env, kompaniya === null ? 't2_suhbat_guruh_ruxsat_v1' : 't2_suhbat_hamroh_ruxsat_v1',
          kompaniya === null ? { p_actor_id: aktor.u, p_idlar: azolar } : { p_actor_id: aktor.u, p_idlar: azolar, p_kompaniya_id: kompaniya });
        if (!r) return xato('AUTHORITY_UNAVAILABLE', 503);
        const ok = new Set(Array.isArray(r.ruxsat) ? (r.ruxsat as number[]) : []);
        if (r.ok !== true) return xato('RUXSAT_YOQ', 403);
        if (kompaniya === null) {
          qoshiladi = azolar.filter(x => ok.has(x));
          const tk = new Set(Array.isArray(r.taklif_kerak) ? (r.taklif_kerak as number[]) : []);
          taklif = azolar.filter(x => tk.has(x));
          if (!qoshiladi.length) return json({ ok: false, code: 'RUXSAT_YOQ', taklif_kerak: taklif }, 403);
        } else if (azolar.some(x => !ok.has(x))) return xato('RUXSAT_YOQ', 403);
        prof = (r.profillar as J) ?? {};
      }
      const w = await worker(env, ichkiSorov(aktor, '/v1/guruh', { method: 'POST', body: { klient_id: b.klient_id, nom: b.nom, azolar: qoshiladi, kompaniya_id: kompaniya } }));
      return chiqar(w, { profillar: prof, taklif_kerak: taklif });
    }
    case 'info': {
      if (!sid) return talab();
      const w = await worker(env, ichkiSorov(aktor, `/v1/suhbat/${sid}`));
      if (w.body.ok !== true) return chiqar(w);
      const azolar = ((w.body.info as J)?.azolar as J[] | undefined) ?? [];
      return chiqar(w, { profillar: await profillar(env, aktor.u, azolar.map(a => a.u as number)) });
    }
    case 'tarix': {
      if (!sid) return talab();
      const q = new URLSearchParams();
      if (b.oldin != null) { const o = musbat(b.oldin); if (o === null) return talab(); q.set('oldin', String(o)); }
      if (b.limit != null) { const l = musbat(b.limit); if (l === null) return talab(); q.set('limit', String(l)); }
      return chiqar(await worker(env, ichkiSorov(aktor, `/v1/suhbat/${sid}/xabarlar${q.size ? '?' + q : ''}`)));
    }
    case 'yubor': {
      if (!sid || typeof b.klient_id !== 'string' || typeof b.matn !== 'string') return talab();
      await faollikYoz(env, aktor.u);
      const rad = await dmYozish(env, aktor.u, sid);
      if (rad) return rad;
      return chiqar(await worker(env, ichkiSorov(aktor, `/v1/suhbat/${sid}/xabar`, {
        method: 'POST', body: { klient_id: b.klient_id, matn: b.matn, javob_seq: b.javob_seq ?? null },
      })));
    }
    case 'oqildi': {
      const seq = musbat(b.seq);
      if (!sid || seq === null) return talab();
      return chiqar(await worker(env, ichkiSorov(aktor, `/v1/suhbat/${sid}/oqildi`, { method: 'POST', body: { seq } })));
    }
    case 'qidir': {
      if (typeof b.soz !== 'string') return talab();
      // Ism bo'yicha qidiruv faqat kontakt/hamkasb/chatdagi odamlar orasida: chat hamrohlarini Worker'dan olamiz (ishonchli manba)
      const wr = await worker(env, ichkiSorov(aktor, '/v1/royxat'));
      const peers = wr.body.ok === true && Array.isArray(wr.body.royxat) ? [...new Set((wr.body.royxat as J[]).map(e => e.hamroh).filter((x): x is number => typeof x === 'number' && x > 0))].slice(0, 500) : [];
      const r = await rpc(env, 't2_suhbat_odam_qidir_v1', { p_actor_id: aktor.u, p_soz: b.soz.slice(0, 64), p_limit: 20, p_chat_idlar: peers });
      if (!r) return xato('AUTHORITY_UNAVAILABLE', 503);
      if (r.ok !== true) return xato(String(r.code ?? 'ICHKI_XATO'), r.code === 'LIMIT' ? 429 : 400);
      return json({ ok: true, royxat: r.royxat ?? [] });
    }
    case 'sozlama': {
      const r = await rpc(env, 't2_suhbat_sozlama_ol_v1', { p_actor_id: aktor.u });
      if (!r) return xato('AUTHORITY_UNAVAILABLE', 503);
      return r.ok === true ? json({ ok: true, sozlama: r.sozlama, bloklangan: r.bloklangan, kontaktlar: r.kontaktlar }) : xato(String(r.code ?? 'ICHKI_XATO'), 400);
    }
    case 'sozlama_yoz': {
      if (!b.sozlama || typeof b.sozlama !== 'object' || Array.isArray(b.sozlama)) return talab();
      const r = await rpc(env, 't2_suhbat_sozlama_yoz_v1', { p_actor_id: aktor.u, p_s: b.sozlama });
      if (!r) return xato('AUTHORITY_UNAVAILABLE', 503);
      return r.ok === true ? json({ ok: true }) : xato(String(r.code ?? 'ICHKI_XATO'), 400);
    }
    case 'blok':
    case 'kontakt': {
      const id = musbat(b.id);
      if (id === null || typeof b.yoq !== 'boolean') return talab();
      const r = await rpc(env, b.amal === 'blok' ? 't2_suhbat_blok_v1' : 't2_suhbat_kontakt_v1', { p_actor_id: aktor.u, p_id: id, p_yoq: b.yoq });
      if (!r) return xato('AUTHORITY_UNAVAILABLE', 503);
      // Blok suhbatning o'ziga ham yoziladi: WebSocket orqali yuborish bazaga bormaydi va blokni shu yerdan biladi. Suhbat hali yo'q bo'lsa — e'tiborsiz.
      if (r.ok === true && b.amal === 'blok' && id !== aktor.u && env.SUHBAT) await worker(env, ichkiSorov(aktor, `/v1/suhbat/dm-${Math.min(aktor.u, id)}-${Math.max(aktor.u, id)}/blok`, { method: 'POST', body: { yoq: b.yoq } }));
      return r.ok === true ? json({ ok: true }) : xato(String(r.code ?? 'ICHKI_XATO'), r.code === 'LIMIT' ? 429 : 400);
    }
    case 'tahrir':
    case 'ochir':
    case 'reaksiya': {
      const seq = musbat(b.seq);
      if (!sid || seq === null || (b.amal === 'tahrir' && typeof b.matn !== 'string') || (b.amal === 'reaksiya' && b.e !== null && typeof b.e !== 'string')) return talab();
      if (b.amal !== 'ochir') { const rad = await dmYozish(env, aktor.u, sid); if (rad) return rad; }
      return chiqar(await worker(env, ichkiSorov(aktor, `/v1/suhbat/${sid}/${b.amal}`, { method: 'POST', body: { seq, ...(b.amal === 'tahrir' ? { matn: b.matn } : b.amal === 'reaksiya' ? { e: b.e } : {}) } })));
    }
    case 'xabar_qidir': {
      if (typeof b.soz !== 'string' || (b.suhbat != null && !sid)) return talab();
      const oldin = b.oldin == null ? null : musbat(b.oldin);
      if (b.oldin != null && oldin === null) return talab();
      const w = await worker(env, ichkiSorov(aktor, sid ? `/v1/suhbat/${sid}/qidir` : '/v1/qidir', { method: 'POST', body: sid ? { soz: b.soz, oldin } : { soz: b.soz } }));
      if (w.body.ok !== true) return chiqar(w);
      return chiqar(w, { profillar: await profillar(env, aktor.u, ((w.body.xabarlar as J[] | undefined) ?? []).map(x => x.muallif as number)) });
    }
    case 'sozla': {
      const q = Object.fromEntries(['qadalgan', 'ovozsiz', 'arxiv'].filter(k => typeof b[k] === 'boolean').map(k => [k, b[k]]));
      if (!sid || !Object.keys(q).length) return talab();
      return chiqar(await worker(env, ichkiSorov(aktor, `/v1/suhbat/${sid}/sozla`, { method: 'POST', body: q })));
    }
    case 'uzat': {
      // Manba xabarni aktor O'ZI o'qiy olishi shart (Worker a'zolikni tekshiradi) — mijoz yuborgan matn/faylga ishonilmaydi
      const seq = musbat(b.seq);
      if (!sid || seq === null || !suhbatIdmi(b.qayerga) || !klientIdmi(b.klient_id)) return talab();
      const m = await worker(env, ichkiSorov(aktor, `/v1/suhbat/${sid}/xabar/${seq}`));
      if (m.status === 404) return xato('XABAR_OCHIRILGAN', 404);
      if (m.body.ok !== true) return chiqar(m);
      const x = (m.body.xabar ?? {}) as J;
      const rad = await dmYozish(env, aktor.u, b.qayerga);
      if (rad) return rad;
      const matn = typeof x.matn === 'string' ? (x.karta ? x.matn.split('\n').slice(1).join('\n') : x.matn) : '';
      return chiqar(await worker(env, ichkiSorov(aktor, `/v1/suhbat/${b.qayerga}/maxsus`, { method: 'POST', body: {
        klient_id: b.klient_id, matn: matn.trim() ? matn : null, media: x.media ?? null, karta: x.karta ?? null, forward: x.forward ?? { muallif: x.muallif, vaqt: x.vaqt },
      } })));
    }
    case 'karta_yubor': {
      const havola = kartaHavola(b.karta);
      if (!sid || !havola || !klientIdmi(b.klient_id) || (b.matn != null && typeof b.matn !== 'string')) return talab();
      const r = await rpc(env, 't2_suhbat_hujjat_karta_v1', { p_actor_id: aktor.u, p_havolalar: [havola] });
      if (r?.ok !== true) return xato('FUNKSIYA_YOQ', 503);
      if (((r.kartalar as J[] | undefined) ?? [])[0]?.ochiq !== true) return xato('HUJJAT_YOPIQ', 403);
      const rad = await dmYozish(env, aktor.u, sid);
      if (rad) return rad;
      return chiqar(await worker(env, ichkiSorov(aktor, `/v1/suhbat/${sid}/maxsus`, { method: 'POST', body: { klient_id: b.klient_id, matn: b.matn ?? null, javob_seq: b.javob_seq ?? null, karta: havola } })));
    }
    case 'kartalar': {
      // Har ko'ruvchi O'Z huquqi bo'yicha: ochilmagan karta {ochiq:false} bo'lib qaytadi
      const hv = Array.isArray(b.havolalar) && b.havolalar.length >= 1 && b.havolalar.length <= 50 ? b.havolalar.map(kartaHavola) : [null];
      if (hv.some(x => x === null)) return talab();
      const r = await rpc(env, 't2_suhbat_hujjat_karta_v1', { p_actor_id: aktor.u, p_havolalar: hv });
      return r?.ok === true && Array.isArray(r.kartalar) ? json({ ok: true, kartalar: r.kartalar }) : xato('FUNKSIYA_YOQ', 503);
    }
    case 'hujjat_tanla': {
      const kompaniya = musbat(b.kompaniya_id);
      if (kompaniya === null || typeof b.jadval !== 'string' || !KARTA_JADVAL.includes(b.jadval) || (b.soz != null && typeof b.soz !== 'string')) return talab();
      if (!aktor.k.includes(kompaniya)) return xato('RUXSAT_YOQ', 403);
      const r = await rpc(env, 't2_suhbat_hujjat_tanla_v1', { p_actor_id: aktor.u, p_kompaniya_id: kompaniya, p_jadval: b.jadval, p_soz: typeof b.soz === 'string' ? b.soz.slice(0, 60) : null, p_limit: 20 });
      if (r?.ok === false && r.code === 'RUXSAT_YOQ') return xato('RUXSAT_YOQ', 403);
      return r?.ok === true && Array.isArray(r.royxat) ? json({ ok: true, royxat: r.royxat }) : xato('FUNKSIYA_YOQ', 503);
    }
    case 'telefon': {
      const id = musbat(b.id);
      if (id === null) return talab();
      const r = await rpc(env, 't2_suhbat_telefon_korish_v1', { p_actor_id: aktor.u, p_id: id });
      if (!r) return xato('AUTHORITY_UNAVAILABLE', 503);
      return r.ok === true ? json({ ok: true, telefon: typeof r.telefon === 'string' ? r.telefon : null }) : xato(String(r.code ?? 'ICHKI_XATO'), 400);
    }
    case 'faollik': {
      if (!Array.isArray(b.idlar) || b.idlar.length > 200) return talab();
      const idlar = [...new Set(b.idlar.map(musbat))].filter((x): x is number => x !== null);
      const r = await rpc(env, 't2_suhbat_faollik_korish_v1', { p_actor_id: aktor.u, p_idlar: idlar });
      if (!r) return xato('AUTHORITY_UNAVAILABLE', 503);
      return r.ok === true ? json({ ok: true, korinadi: Array.isArray(r.korinadi) ? r.korinadi : [], holat: r.holat && typeof r.holat === 'object' ? r.holat : {} }) : xato(String(r.code ?? 'ICHKI_XATO'), 400);
    }
    case 'havola': {
      // admin/egasi: joriy faol havolani olish yoki (yaratish:true) yangisini yaratish (eskisi almashadi); soat — ixtiyoriy muddat
      const rad = await guruhAdmin(env, aktor, sid);
      if (rad) return rad;
      let r = await rpc(env, 't2_suhbat_havola_ol_v1', { p_actor_id: aktor.u, p_suhbat: sid });
      if (!r) return xato('AUTHORITY_UNAVAILABLE', 503);
      if (b.yaratish === true) {
        const soat = b.soat == null ? null : musbat(b.soat);
        if (b.soat != null && soat === null) return talab();
        r = await rpc(env, 't2_suhbat_havola_yarat_v1', { p_actor_id: aktor.u, p_suhbat: sid, p_soat: soat });
        if (!r) return xato('AUTHORITY_UNAVAILABLE', 503);
      }
      if (r.ok !== true) return xato(String(r.code ?? 'ICHKI_XATO'), r.code === 'LIMIT' ? 429 : 400);
      return json({ ok: true, kod: r.kod ?? null, url: typeof r.kod === 'string' ? havolaUrl(origin, r.kod) : null, tugaydi: r.tugaydi ?? null });
    }
    case 'havola_bekor': {
      const rad = await guruhAdmin(env, aktor, sid);
      if (rad) return rad;
      const r = await rpc(env, 't2_suhbat_havola_bekor_v1', { p_actor_id: aktor.u, p_suhbat: sid });
      if (!r) return xato('AUTHORITY_UNAVAILABLE', 503);
      return r.ok === true ? json({ ok: true }) : xato(String(r.code ?? 'ICHKI_XATO'), 400);
    }
    case 'taklif_yubor': {
      // Maxfiylik tufayli qo'shib bo'lmagan odamlarga taklif havolasi: ularning «kim menga yoza oladi» qoidasi ruxsat bersa — 1:1 xabar, aks holda havola nusxalash uchun qaytariladi
      const rad = await guruhAdmin(env, aktor, sid);
      if (rad) return rad;
      if (!Array.isArray(b.idlar) || b.idlar.length > 50) return talab();
      const idlar = [...new Set(b.idlar.map(musbat))].filter((x): x is number => x !== null && x !== aktor.u);
      if (!idlar.length) return talab();
      let h = await rpc(env, 't2_suhbat_havola_ol_v1', { p_actor_id: aktor.u, p_suhbat: sid });
      if (!h) return xato('AUTHORITY_UNAVAILABLE', 503);
      if (h.ok === true && h.kod == null) h = await rpc(env, 't2_suhbat_havola_yarat_v1', { p_actor_id: aktor.u, p_suhbat: sid, p_soat: null });
      if (!h || h.ok !== true || typeof h.kod !== 'string') return xato(String(h?.code ?? 'AUTHORITY_UNAVAILABLE'), h ? 400 : 503);
      const url = havolaUrl(origin, h.kod);
      const ru = await rpc(env, 't2_suhbat_hamroh_ruxsat_v1', { p_actor_id: aktor.u, p_idlar: idlar, p_kompaniya_id: null });
      if (!ru) return xato('AUTHORITY_UNAVAILABLE', 503);
      const ok = new Set(Array.isArray(ru.ruxsat) ? (ru.ruxsat as number[]) : []);
      const yuborildi: number[] = [];
      for (const id of idlar.filter(x => ok.has(x))) {
        const dsid = `dm-${Math.min(aktor.u, id)}-${Math.max(aktor.u, id)}`;
        const y = await worker(env, ichkiSorov(aktor, '/v1/dm', { method: 'POST', body: { hamroh: id } }));
        if (y.body.ok !== true) continue;
        const m = await worker(env, ichkiSorov(aktor, `/v1/suhbat/${dsid}/xabar`, { method: 'POST', body: { klient_id: crypto.randomUUID(), javob_seq: null, matn: url } }));
        if (m.body.ok === true) yuborildi.push(id);
      }
      return json({ ok: true, url, yuborildi, nusxa: idlar.filter(x => !yuborildi.includes(x)) });
    }
    case 'havola_kirish': {
      if (typeof b.kod !== 'string') return talab();
      const r = await rpc(env, 't2_suhbat_havola_kirish_v1', { p_actor_id: aktor.u, p_kod: b.kod });
      if (!r) return xato('AUTHORITY_UNAVAILABLE', 503);
      if (r.ok !== true || typeof r.suhbat !== 'string') return xato(String(r.code ?? 'HAVOLA_YOQ'), r.code === 'LIMIT' ? 429 : r.code === 'ACTOR_NOT_FOUND' ? 403 : 404);
      const w = await worker(env, ichkiSorov(aktor, `/v1/suhbat/${r.suhbat}/qosh`, { method: 'POST', body: {} }));
      return chiqar(w, { profillar: w.body.ok === true ? await profillar(env, aktor.u, (((w.body.info as J)?.azolar as J[] | undefined) ?? []).map(a => a.u as number)) : {} });
    }
    default:
      return talab();
  }
}

export const onRequestPost: PagesFunction<SuhbatEnv> = async (ctx) => {
  if (!ctx.env.SUHBAT) return xato('SUHBAT_OCHIQ_EMAS', 503);
  if (!originYaroqli(ctx.request)) return xato('ORIGIN_INVALID', 403);
  const aktor = await suhbatAktor(ctx.request, ctx.env);
  if (aktor instanceof Response) return aktor;
  let b: J;
  try { const p = await ctx.request.json(); if (!p || typeof p !== 'object' || Array.isArray(p)) throw 0; b = p as J; }
  catch { return xato('BODY_INVALID', 400); }
  return suhbatAmal(ctx.env, aktor, b, new URL(ctx.request.url).origin);
};
