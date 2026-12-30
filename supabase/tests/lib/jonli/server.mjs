// JONLI SINOV SERVERI: qurilgan sayt (frontend/dist) + HAQIQIY shlyuz + SQL (rol sahnasi) bitta HTTP portda. Brauzer sinovlari (frontend/e2e/rollar) uchun.
//   PGLITE_DIR=<.../@electric-sql/pglite> SINOV_KESH=<papka> node supabase/tests/lib/jonli/server.mjs [port]
//   /api/*                              -> darvoza.mjs (cookie -> middleware -> handler -> SQL)
//   /__sinov/kirish?komp=K&rol=pto&yol= -> sess cookie qo'yib yo'naltiradi (haqiqiy login yo'q; &rozilik=0 — rozilik oynasi bilan)
//   /__sinov/sahna.json                 -> sahna raqamlari (S)          /__sinov/jurnal.json -> 5xx javoblar va tashqi tarmoqqa urinishlar
// Faqat 127.0.0.1 da tinglaydi, prodga va tarmoqqa chiqmaydi. Mahsulot kodi emas: kirish yo'li bor, hech qachon joylanmaydi.
import { createServer } from 'node:http';
import { createReadStream, existsSync, mkdtempSync, rmSync, statSync } from 'node:fs';
import { extname, join, normalize, sep } from 'node:path';
import { tmpdir } from 'node:os';
import { Readable } from 'node:stream';
import { fileURLToPath } from 'node:url';
import { sahnaOch } from '../rol-sahna.mjs';

const DIST = fileURLToPath(new URL('../../../../frontend/dist/', import.meta.url));
const TUR = { '.html': 'text/html; charset=utf-8', '.js': 'text/javascript; charset=utf-8', '.mjs': 'text/javascript; charset=utf-8', '.css': 'text/css; charset=utf-8', '.json': 'application/json; charset=utf-8', '.webmanifest': 'application/manifest+json',
  '.svg': 'image/svg+xml', '.png': 'image/png', '.jpg': 'image/jpeg', '.webp': 'image/webp', '.ico': 'image/x-icon', '.woff2': 'font/woff2', '.woff': 'font/woff', '.ttf': 'font/ttf', '.wasm': 'application/wasm', '.txt': 'text/plain; charset=utf-8', '.xml': 'application/xml', '.pdf': 'application/pdf' };

/** SPA fayli: aniq fayl -> nom.html -> index.html. Papkadan tashqariga chiqmaydi. */
function statikYol(pathname) {
  let p; try { p = normalize(join(DIST, decodeURIComponent(pathname))); } catch { return null; }
  if (!(p + sep).startsWith(DIST)) return null;
  for (const f of [p, p + '.html']) if (existsSync(f) && statSync(f).isFile()) return f;
  return extname(p) ? null : join(DIST, 'index.html'); // /assets/yo'q.js ga index.html berilmaydi (chunk xatosi yashirinmasin)
}

export async function jonliServer({ port = 0, ...sahna } = {}) {
  if (!existsSync(join(DIST, 'index.html'))) throw new Error('frontend/dist yo\'q: avval `cd frontend && npx vite build`');
  const c = await sahnaOch(sahna); const { S, G } = c; const xatolar = [];
  G.env.BOT_HIMOYA_OFF = '1'; // PGlite bitta oqimda ishlaydi: parallel so'rovlar navbatda turadi, yuklama chegarasi bu yerda sinalmaydi
  // Sahna aloqasi «buyurtmachi» deb yozilgan; sayt taklif oynasi «zakazchik» yozadi (admin/components/taklif-rollari.ts) va «Kimga» ro'yxati faqat shuni taniydi.
  await c.sql(`update t2_tomon_aloqa set qabul_rol = 'zakazchik' where id = $1 and qabul_rol = 'buyurtmachi'`, [S.aloqa.B]);
  const kompaniyalar = Object.fromEntries(Object.entries(S).filter(([, v]) => v?.u && v.id));

  async function kirish(u, res) {
    const komp = u.searchParams.get('komp') ?? 'K'; const rol = u.searchParams.get('rol') ?? 'boss'; const id = kompaniyalar[komp]?.u[rol];
    if (!id) { res.writeHead(404, { 'Content-Type': 'text/plain' }).end(`sahnada yo'q: ${komp}/${rol}`); return; }
    const yol = u.searchParams.get('yol') ?? '/admin';
    if (!/^\/(?!\/)/.test(yol)) { res.writeHead(400).end(); return; }
    const cookie = await G.cookie(id);
    if (u.searchParams.get('rozilik') !== '0') { // huquqiy rozilik oynasi har yangi odamga chiqadi; sinov odami uni oldindan qabul qilgan (haqiqiy yo'l bilan)
      const { j } = await G.chaqir(id, '/api/profil?rozilik=1');
      if (j?.kerak) await G.chaqir(id, '/api/profil', { body: { amal: 'rozilik_qabul', operation_id: crypto.randomUUID(), rozilik: { shartlar: true, maxfiylik: true, shaxsiy_malumot: true, versiyalar: Object.fromEntries(j.joriy.map((x) => [x.hujjat, x.versiya])) } } });
    }
    // Secure yo'q: http://127.0.0.1. Prod cookie'si (functions/api/kirish.ts) HttpOnly + Secure.
    res.writeHead(302, { 'Set-Cookie': `${cookie}; Path=/; HttpOnly; SameSite=Lax`, Location: yol, 'Cache-Control': 'no-store' }).end();
  }

  const server = createServer(async (req, res) => {
    const u = new URL(req.url, `http://${req.headers.host ?? '127.0.0.1'}`);
    try {
      if (u.pathname === '/__sinov/kirish') return await kirish(u, res);
      if (u.pathname === '/__sinov/sahna.json') return void res.writeHead(200, { 'Content-Type': TUR['.json'] }).end(JSON.stringify(S));
      if (u.pathname === '/__sinov/jurnal.json') return void res.writeHead(200, { 'Content-Type': TUR['.json'] }).end(JSON.stringify({ xatolar, tashqi: [...new Set(G.tashqi)] }));
      if (u.pathname.startsWith('/api/')) {
        const bor = req.method !== 'GET' && req.method !== 'HEAD'; const bolak = []; if (bor) for await (const b of req) bolak.push(b);
        const h = new Headers(); for (const [k, v] of Object.entries(req.headers)) if (v !== undefined && !/^(connection|host|keep-alive|transfer-encoding|upgrade)$/i.test(k)) h.set(k, String(v));
        const r = await G.sorov(new Request(u, { method: req.method, headers: h, body: bor ? Buffer.concat(bolak) : undefined }));
        const matn = r.status >= 500 ? await r.clone().text().catch(() => '') : '';
        if (matn && !matn.includes('SUHBAT_OCHIQ_EMAS')) { // suhbat alohida Worker (SUHBAT binding): bu yerda yo'q, sayt bo'limni o'zi yashiradi
          xatolar.push({ status: r.status, yol: req.method + ' ' + u.pathname + u.search, tana: Buffer.concat(bolak).toString('utf8').slice(0, 400), javob: matn.slice(0, 400) }); }
        const jh = {}; r.headers.forEach((v, k) => { if (k !== 'set-cookie' && k !== 'content-length') jh[k] = v; }); const sc = r.headers.getSetCookie(); if (sc.length) jh['Set-Cookie'] = sc;
        res.writeHead(r.status, jh); if (r.body) Readable.fromWeb(r.body).on('error', () => res.destroy()).pipe(res); else res.end(); return;
      }
      if (req.method !== 'GET' && req.method !== 'HEAD') return void res.writeHead(405).end();
      const f = statikYol(u.pathname); if (!f) return void res.writeHead(404, { 'Content-Type': 'text/plain' }).end('topilmadi');
      res.writeHead(200, { 'Content-Type': TUR[extname(f)] ?? 'application/octet-stream', 'Cache-Control': u.pathname.startsWith('/assets/') ? 'public, max-age=31536000, immutable' : 'no-cache' });
      if (req.method === 'HEAD') res.end(); else createReadStream(f).pipe(res);
    } catch (e) {
      xatolar.push({ status: 500, yol: req.method + ' ' + u.pathname + u.search, javob: 'SERVER: ' + (e.stack ?? e) });
      if (!res.headersSent) res.writeHead(500, { 'Content-Type': TUR['.json'] }); res.end(JSON.stringify({ ok: false, code: 'SINOV_SERVER', error: String(e.message ?? e) }));
    }
  });
  await new Promise((ok, yoq) => { server.once('error', yoq); server.listen(port, '127.0.0.1', ok); });
  return { ...c, server, xatolar, asos: `http://127.0.0.1:${server.address().port}`, yop: () => { server.closeAllConnections(); server.close(); return c.db.close(); } };
}

if (process.argv[1] === fileURLToPath(import.meta.url)) {
  const oz = !process.env.SINOV_KESH; const kesh = process.env.SINOV_KESH ?? mkdtempSync(join(tmpdir(), 'rol-jonli-'));
  const s = await jonliServer({ port: Number(process.argv[2] ?? process.env.SINOV_PORT ?? 4174), kesh });
  console.log('SINOV SERVERI: ' + s.asos);
  for (const sig of ['SIGINT', 'SIGTERM']) process.once(sig, () => { if (oz) rmSync(kesh, { recursive: true, force: true }); process.exit(0); });
}
