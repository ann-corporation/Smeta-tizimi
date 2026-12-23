/**
 * FAQAT LOKAL SINOV (deploy qilinmaydi): ilova (Android / Windows) suhbat klientini HAQIQIY server kodiga qarshi tekshirish.
 * Haqiqiy: sayt Pages Functions (`/api/suhbat`, `/api/suhbat-media`, `/api/suhbat-ws`, `/api/mobil/bff`, `/api/_middleware`, qurilma Bearer tekshiruvi)
 * va suhbat Worker'i (marshrut + SuhbatChat / SuhbatUser Durable Object'lari, WebSocket, lokal R2).
 * Soxta: faqat Supabase RPC javoblari (pastdagi `baza`) — sintetik ikki foydalanuvchi va ularning qurilma tokenlari.
 *
 * Ishga tushirish: README o'rniga `SuhbatServerSinovTest.kt` boshidagi izoh.
 */
import worker from '../src/index';
import type { Env as WorkerEnv } from '../src/do';
import { onRequest as apiMiddleware } from '../../../frontend/functions/api/_middleware';
import { onRequestPost as suhbatPost } from '../../../frontend/functions/api/suhbat';
import { onRequestGet as mediaGet, onRequestPost as mediaPost } from '../../../frontend/functions/api/suhbat-media';
import { onRequestGet as wsGet } from '../../../frontend/functions/api/suhbat-ws';
import { onRequestPost as bffPost } from '../../../frontend/functions/api/mobil/bff';
// Foto va fayl yuklash yo'llari (YuklashServerSinovTest.kt): ilova ishlatadigan hamma yuklash nuqtasi, haqiqiy handler va haqiqiy lokal R2.
import { onRequestPost as mobilYukla } from '../../../frontend/functions/api/mobil/yukla';
import { onRequestPost as mobilDisk } from '../../../frontend/functions/api/mobil/hujjat-yukla';
import { onRequestPost as mobilYukDalil } from '../../../frontend/functions/api/mobil/yuk-dalil';
import { onRequestGet as avatarGet, onRequestPost as avatarPost } from '../../../frontend/functions/api/mobil/avatar';

export { SuhbatChat, SuhbatUser } from '../src/index';

const BAZA = 'http://baza.invalid';
/** Sintetik tokenlar (32 bayt, base64url) — faqat shu lokal server taniydi. Testda ham shu qiymatlar. */
const TOKENLAR: Record<string, number> = { [token(1)]: 1, [token(2)]: 2, [token(3)]: 3 };   // 3 — direktor (yuklash sinovi)
/** Kanonik reyestr o'rni: hujjat -> { kalit, tugadi }. Foto faqat baytlari yakunlangan hujjatga bog'lanadi (bazadagi qoida). */
const hujjatlar = new Map<number, { kalit: string; tugadi: boolean }>();
function token(n: number): string { return btoa(String.fromCharCode(...new Uint8Array(32).fill(n))).replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, ''); }
const ISMLAR: Record<number, string> = { 1: 'Sinov Bir', 2: 'Sinov Ikki' };
const fayllar = new Map<number, string>();
let faylRaqami = 0;

async function hash(t: string): Promise<string> {
  return Array.from(new Uint8Array(await crypto.subtle.digest('SHA-256', new TextEncoder().encode(t))), b => b.toString(16).padStart(2, '0')).join('');
}

async function baza(nom: string, a: Record<string, unknown>): Promise<unknown> {
  switch (nom) {
    case 't2_desktop_qurilma_tekshir_v2': {
      for (const [t, u] of Object.entries(TOKENLAR)) {
        if (await hash(t) === a.p_token_hash) {
          const kelajak = Date.now() + 3_600_000;
          return { ok: true, device_id: `00000000-0000-4000-8000-00000000000${u}`, foydalanuvchi_id: u, tugaydi: kelajak, sessiya_exp: kelajak, versiya: 1 };
        }
      }
      return { ok: false, code: 'TOKEN_NOTOGRI' };
    }
    case 't2_document_canonical_reserve_v1': {
      const n = hujjatlar.size + 1; const kalit = `kanonik/${a.p_kompaniya_id}/${n}`; hujjatlar.set(n, { kalit, tugadi: false });
      return { ok: true, document_id: n, r2_key: kalit, canonical_storage_status: 'reserved' };
    }
    case 't2_document_canonical_share_v1': return { ok: false, code: 'MOS_MANBA_YOQ' };
    case 't2_document_canonical_finalize_v1': {
      const h = hujjatlar.get(Number(a.p_document_id)); if (!h || h.kalit !== a.p_r2_key) return { ok: false, code: 'DOCUMENT_NOT_FOUND' };
      h.tugadi = true; return { ok: true, sha256: a.p_sha256, sha256_verified: a.p_sha256_verified, revision_seq: 1, versiya: 1 };
    }
    case 't2_disk_tizim_yoz_v1': return { ok: true, fayl_id: 1, raqam: 1 };
    case 't2_foto_dalil_bogla_v1': return hujjatlar.get(Number(a.p_document_id))?.tugadi ? { ok: true, id: 100 + Number(a.p_document_id) } : { ok: false, code: 'DOCUMENT_NOT_FOUND' };
    case 't2_foto_dalil_yangila_v1': return { ok: true, id: a.p_id };
    case 't2_men_v1': if (a.p_actor_id === 3) return { ok: true, foydalanuvchi: { holat: 'faol' }, context_kompaniyalar: [{ kompaniya_id: 7, effective_role: 'boss', permissions: ['company.read', 'object.read', 'fakt.read', 'document.read', 'document.write'] }] };
      return { ok: true, foydalanuvchi: { holat: 'faol' }, context_kompaniyalar: [{ kompaniya_id: 7, effective_role: 'pto', permissions: ['company.read', 'object.read'] }] };
    case 't2_suhbat_faollik_yoz_v1': return { ok: true };
    case 't2_suhbat_profillar_v1': return { ok: true, profillar: Object.fromEntries((a.p_idlar as number[]).map(u => [u, { id: u, ism: ISMLAR[u] ?? `#${u}` }])) };
    case 't2_suhbat_hamroh_ruxsat_v1': return { ok: true, ruxsat: a.p_idlar, profillar: Object.fromEntries((a.p_idlar as number[]).map(u => [u, { id: u, ism: ISMLAR[u] }])) };
    case 't2_suhbat_yozish_mumkin_v1': return { ok: true, mumkin: true };
    case 't2_hm_yuklash_reserve_v1': { const n = ++faylRaqami; fayllar.set(n, `sinov/${n}`); return { ok: true, fayl_id: n, versiya_id: n, raqam: 1, r2_kalit: `sinov/${n}` }; }
    case 't2_hm_yuklash_tasdiq_v1': return { ok: true, fayl_id: a.p_versiya_id, raqam: 1 };
    case 't2_hm_yuklab_v1': return { ok: true, kalit: fayllar.get(Number(a.p_fayl_id)), sha256: '0'.repeat(64) };
    case 't2_suhbat_bog_royxat_v1': return { ok: true, boglar: (a.p_suhbatlar as string[]).map(suhbat => ({ suhbat, loyiha_id: null, shartnoma_id: null, obyekt_id: 5 })) };
    default: return { ok: false, code: 'SINOVDA_YOQ' };
  }
}

const asl = globalThis.fetch;
globalThis.fetch = (async (input: RequestInfo | URL, init?: RequestInit) => {
  const url = typeof input === 'string' ? input : input instanceof URL ? input.href : input.url;
  if (!url.startsWith(BAZA)) return asl(input, init);
  const nom = new URL(url).pathname.split('/').pop()!;
  // middleware: obyekt / hujjat qaysi kompaniyaniki
  if (new URL(url).pathname === '/rest/v1/t2_obyekt') return Response.json([{ kompaniya_id: 7 }]);
  if (new URL(url).pathname === '/rest/v1/t2_document_registry') return Response.json(hujjatlar.has(Number(new URL(url).searchParams.get('id')?.slice(3))) ? [{ kompaniya_id: 7 }] : []);
  const tana = typeof init?.body === 'string' ? (JSON.parse(init.body) as Record<string, unknown>) : {};
  return Response.json(await baza(nom, tana));
}) as typeof fetch;

type Sinov = WorkerEnv & { R2_CANONICAL: R2Bucket };
type Handler = (ctx: unknown) => Response | Promise<Response>;
const YOLLAR: Record<string, Handler> = {
  'POST /api/suhbat': suhbatPost as unknown as Handler,
  'GET /api/suhbat-media': mediaGet as unknown as Handler,
  'POST /api/suhbat-media': mediaPost as unknown as Handler,
  'GET /api/suhbat-ws': wsGet as unknown as Handler,
  'POST /api/mobil/bff': bffPost as unknown as Handler,
  'POST /api/mobil/yukla': mobilYukla as unknown as Handler,
  'POST /api/mobil/hujjat-yukla': mobilDisk as unknown as Handler,
  'POST /api/mobil/yuk-dalil': mobilYukDalil as unknown as Handler,
  'GET /api/mobil/avatar': avatarGet as unknown as Handler,
  'POST /api/mobil/avatar': avatarPost as unknown as Handler,
};

export default {
  async fetch(request: Request, env: Sinov, ectx: ExecutionContext): Promise<Response> {
    // Sinov uchun: lokal R2 dagi baytlar (saqlangani mijoz yuborgani bilan bir xilmi).
    const joy = new URL(request.url);
    if (joy.pathname === '/sinov/r2') { const o = await env.R2_CANONICAL.get(joy.searchParams.get('k') ?? ''); return o ? new Response(o.body as never) : new Response('yoq', { status: 404 }); }
    const h = YOLLAR[`${request.method} ${new URL(request.url).pathname}`];
    // Marshruti yo'q yo'l ham middleware'dan o'tadi: `/api/suhbat-bog` ga to'g'ridan Bearer bilan murojaat saytdagidek rad etiladi.
    const e = {
      ...env, SUPABASE_URL: BAZA, SUPABASE_KEY: 'sinov', SESSIYA_KALIT: 'sinov-kaliti-32-belgidan-uzun-qator',
      SUHBAT: { fetch: (r: Request) => worker.fetch!(r as never, env, ectx) },
    };
    const data: Record<string, unknown> = {};
    const ctx = { request, env: e, data, params: {}, waitUntil: (p: Promise<unknown>) => ectx.waitUntil(p), next: async () => (h ? h({ request, env: e, data, params: {}, waitUntil: (p: Promise<unknown>) => ectx.waitUntil(p) }) : new Response('yoq', { status: 404 })) };
    return (apiMiddleware as unknown as Handler)(ctx);
  },
};
