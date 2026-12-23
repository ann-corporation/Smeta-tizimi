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

export { SuhbatChat, SuhbatUser } from '../src/index';

const BAZA = 'http://baza.invalid';
/** Sintetik tokenlar (32 bayt, base64url) — faqat shu lokal server taniydi. Testda ham shu qiymatlar. */
const TOKENLAR: Record<string, number> = { [token(1)]: 1, [token(2)]: 2 };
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
    case 't2_men_v1': return { ok: true, foydalanuvchi: { holat: 'faol' }, context_kompaniyalar: [{ kompaniya_id: 7, effective_role: 'pto', permissions: ['company.read', 'object.read'] }] };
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
};

export default {
  async fetch(request: Request, env: Sinov, ectx: ExecutionContext): Promise<Response> {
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
