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
 * POST { amal: 'royxat' | 'dm' | 'guruh' | 'info' | 'tarix' | 'yubor' | 'oqildi' | 'qidir' | 'sozlama' | 'sozlama_yoz' | 'blok' | 'kontakt' | 'telefon' | 'faollik', ... }
 */
import { sessiyaOl, type Sess } from '../_shared/auth';
import { roleAuthority, sessiyaYaroqsizmi, yaroqsizSessiyaJavob } from '../_shared/role-authority';
import { supabaseBaseUrl } from '../_shared/supabase-url';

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

async function rpc(env: SuhbatEnv, nom: string, yuk: J): Promise<J | null> {
  try {
    const r = await fetch(supabaseBaseUrl(env.SUPABASE_URL) + '/rest/v1/rpc/' + nom, {
      method: 'POST', headers: { apikey: env.SUPABASE_KEY, Authorization: 'Bearer ' + env.SUPABASE_KEY, 'Content-Type': 'application/json' }, body: JSON.stringify(yuk),
    });
    if (!r.ok) return null;
    const j = await r.json();
    return j && typeof j === 'object' ? (j as J) : null;
  } catch { return null; }
}

async function worker(env: SuhbatEnv, req: Request): Promise<{ status: number; body: J }> {
  try {
    const r = await env.SUHBAT!.fetch(req);
    const body = (await r.json().catch(() => null)) as J | null;
    return { status: r.status, body: body ?? { ok: false, code: 'ICHKI_XATO' } };
  } catch { return { status: 502, body: { ok: false, code: 'SUHBAT_ULANMADI' } }; }
}

async function profillar(env: SuhbatEnv, u: number, idlar: Iterable<number | null | undefined>): Promise<J> {
  const uniq = [...new Set([...idlar].filter((x): x is number => typeof x === 'number' && x > 0))].slice(0, 200);
  if (!uniq.length) return {};
  const j = await rpc(env, 't2_suhbat_profillar_v1', { p_actor_id: u, p_idlar: uniq });
  return j?.ok === true && j.profillar && typeof j.profillar === 'object' ? (j.profillar as J) : {};
}

const chiqar = (w: { status: number; body: J }, qoshimcha: J = {}) =>
  json(w.body.ok === true ? { ...w.body, ...qoshimcha } : { ok: false, code: String(w.body.kod ?? w.body.code ?? 'ICHKI_XATO') }, w.status);

export async function suhbatAmal(env: SuhbatEnv, aktor: { u: number; k: number[] }, b: J): Promise<Response> {
  const talab = () => xato('TALAB_NOTOGRI', 400);
  const sid = typeof b.suhbat === 'string' && SUHBAT_ID.test(b.suhbat) ? b.suhbat : null;

  switch (b.amal) {
    case 'royxat': {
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
      if (sid.startsWith('dm-')) {
        // blok keyin qo'yilgan bo'lishi mumkin: har yuborishda serverda qayta tekshiriladi
        const [x, y] = sid.slice(3).split('-').map(Number);
        const r = await rpc(env, 't2_suhbat_yozish_mumkin_v1', { p_actor_id: aktor.u, p_hamroh_id: x === aktor.u ? y : x });
        if (!r) return xato('AUTHORITY_UNAVAILABLE', 503);
        if (r.ok !== true || r.mumkin !== true) return xato('RUXSAT_YOQ', 403);
      }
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
      const r = await rpc(env, 't2_suhbat_odam_qidir_v1', { p_actor_id: aktor.u, p_soz: b.soz.slice(0, 64), p_limit: 20 });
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
      return r.ok === true ? json({ ok: true }) : xato(String(r.code ?? 'ICHKI_XATO'), r.code === 'LIMIT' ? 429 : 400);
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
      return r.ok === true ? json({ ok: true, korinadi: Array.isArray(r.korinadi) ? r.korinadi : [] }) : xato(String(r.code ?? 'ICHKI_XATO'), 400);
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
  return suhbatAmal(ctx.env, aktor, b);
};
