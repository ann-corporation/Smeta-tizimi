// HAQIQIY shlyuz (frontend/functions, Cloudflare Pages Functions) Node ichida, PGlite ustida: cookie -> middleware (ruxsat, tenant) -> handler -> SQL.
// Tarmoqqa chiqish YO'Q: SUPABASE_URL shu jarayondagi PostgREST taqlidiga boradi, boshqa har qanday manzil rad etiladi va jurnalga yoziladi
// (AI, Telegram, R2, pochta chaqirilmaydi — pullik xizmat ishlatib bo'lmaydi).
import { mkdirSync, readdirSync, existsSync, statSync, rmSync } from 'node:fs';
import { join, relative } from 'node:path';
import { createHash } from 'node:crypto';
import { createRequire } from 'node:module';
import { fileURLToPath, pathToFileURL } from 'node:url';
import { postgrest } from './postgrest.mjs';

const FE = fileURLToPath(new URL('../../../../frontend/', import.meta.url));
const FN = join(FE, 'functions');
export const SB = 'https://sb.sinov.invalid';
export const KALIT = 'sinov-uchun-uydirma-kalit-0123456789';

function fayllar(dir, out = []) { for (const n of readdirSync(dir)) { const p = join(dir, n); if (statSync(p).isDirectory()) fayllar(p, out); else if (n.endsWith('.ts') && !/\.(test|d)\.ts$/.test(n)) out.push(p); } return out; }

/** functions/** ni bir marta bundle qiladi (rolldown — vite bilan keladi). Kesh kaliti: fayl nomi+hajmi+vaqti. */
export async function shlyuzYig({ chiqish = join(FE, 'node_modules/.sinov-shlyuz') } = {}) {
  const src = [...fayllar(FN), ...fayllar(join(FE, 'src'))];
  const h = createHash('sha1'); for (const f of src) { const s = statSync(f); h.update(relative(FE, f) + s.size + ':' + s.mtimeMs); }
  const dir = join(chiqish, h.digest('hex').slice(0, 12));
  const kir = {}; for (const f of fayllar(join(FN, 'api'))) kir[relative(FN, f).replace(/\.ts$/, '')] = f;
  kir['_middleware'] = join(FN, '_middleware.ts'); kir['_auth'] = join(FN, '_shared/auth.ts'); kir['_vakolat'] = join(FN, '_shared/role-authority.ts');
  if (!existsSync(join(dir, '_auth.mjs'))) {
    if (existsSync(chiqish)) rmSync(chiqish, { recursive: true });
    mkdirSync(dir, { recursive: true });
    const req = createRequire(join(FE, 'package.json')); const viteReq = createRequire(req.resolve('vite/package.json'));
    const { rolldown } = await import(pathToFileURL(viteReq.resolve('rolldown')).href);
    const b = await rolldown({ input: kir, platform: 'node', logLevel: 'silent', cwd: FE, resolve: { conditionNames: ['workerd', 'worker', 'node', 'import', 'default'] }, moduleTypes: { '.wasm': 'binary' } });
    await b.write({ dir, format: 'esm', entryFileNames: '[name].mjs', chunkFileNames: 'q/[name]-[hash].mjs' });
    await b.close();
  }
  return { dir, yollar: Object.keys(kir).filter((k) => k.startsWith('api/') && !k.endsWith('_middleware')) };
}

export async function darvozaOch(db, { env: qoshimcha = {} } = {}) {
  const { dir, yollar } = await shlyuzYig();
  const mod = (n) => import(pathToFileURL(join(dir, n + '.mjs')).href);
  const pgrst = postgrest(db); const tashqi = []; const sbLog = [];
  const aslFetch = globalThis.fetch;
  const fetchTaqlid = async (kir, init) => {
    const req = new Request(kir, init); const u = new URL(req.url);
    if (u.origin === SB) { sbLog.push(u.pathname); if (sbLog.length > 5000) sbLog.shift(); return pgrst(req); }
    tashqi.push(req.method + ' ' + u.origin + u.pathname);
    throw new TypeError('SINOV: tashqi tarmoq yopiq: ' + u.origin);
  };
  globalThis.caches ??= { default: { match: async () => undefined, put: async () => {}, delete: async () => false }, open: async () => globalThis.caches.default };
  const env = { SUPABASE_URL: SB, SUPABASE_KEY: 'sinov', SESSIYA_KALIT: KALIT, ...qoshimcha };
  const [{ imzola }, vak, bosh, api] = await Promise.all([mod('_auth'), mod('_vakolat'), mod('_middleware'), mod('api/_middleware')]);
  const mws = [bosh.onRequest, api.onRequest].flat();
  const topla = (yol) => { const k = yol.replace(/^\//, '').replace(/\/$/, ''); return yollar.includes(k) ? k : yollar.includes(k + '/index') ? k + '/index' : null; };

  /** Bitta HTTP so'rov butun shlyuzdan o'tadi. */
  async function sorov(request) {
    globalThis.fetch = fetchTaqlid;
    const yol = topla(new URL(request.url).pathname); if (!yol) return Response.json({ ok: false, code: 'YOL_YOQ' }, { status: 404 });
    const m = await mod(yol); const fn = m[`onRequest${request.method[0]}${request.method.slice(1).toLowerCase()}`] ?? m.onRequest;
    if (!fn) return new Response('Method Not Allowed', { status: 405 });
    const zanjir = [...mws, ...[fn].flat()]; const data = {}; const kut = [];
    const yur = (i) => zanjir[i]({ request, env, data, params: {}, functionPath: '/' + yol, waitUntil: (p) => kut.push(Promise.resolve(p).catch(() => {})), passThroughOnException() {}, next: () => yur(i + 1) });
    const r = await yur(0); await Promise.race([Promise.allSettled(kut), new Promise((ok) => setTimeout(ok, 3000))]);
    return r;
  }
  const cookie = async (id, rol = 'rahbar') => `sess=${await imzola({ rol, email: `u${id}@sinov.invalid`, foydalanuvchi_id: id }, KALIT)}`;
  /** Foydalanuvchi nomidan so'rov -> {status, j}. Vakolat keshi (60 s) har safar tozalanadi: test rolni o'zgartirsa darrov ko'rinadi. */
  async function chaqir(foydalanuvchiId, yol, { method, body, rol, headers = {} } = {}) {
    vak.vakolatKeshTozala();
    const m = method ?? (body === undefined ? 'GET' : 'POST');
    const h = { Origin: 'https://qurai.sinov.invalid', ...headers }; if (foydalanuvchiId) h.Cookie = await cookie(foydalanuvchiId, rol);
    if (body !== undefined) h['Content-Type'] = 'application/json';
    const r = await sorov(new Request('https://qurai.sinov.invalid' + yol, { method: m, headers: h, body: body === undefined ? undefined : JSON.stringify(body) }));
    const t = await r.text(); let j; try { j = JSON.parse(t); } catch { j = { _matn: t.slice(0, 300) }; }
    return { status: r.status, j };
  }
  return { sorov, chaqir, cookie, tashqi, sbLog, env, yop: () => { globalThis.fetch = aslFetch; } };
}
