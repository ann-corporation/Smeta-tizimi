/*
 * Servis-worker (PWA: telefonda o'rnatiladigan ilova + usta «Bugun» oflayn): FAQAT ilova qobig'i (HTML + heshli /assets/* + ikonkalar) keshlanadi.
 * MOLIYAVIY ILOVA QOIDASI: /api/*, /functions/* (pul bor javoblar), supabase va har qanday boshqa-origin yoki GET-bo'lmagan so'rov
 * HECH QACHON keshlanmaydi — ular to'g'ridan-to'g'ri tarmoqqa ketadi. Kesh versiyasi o'zgarsa eskisi o'chiriladi.
 * Yangilanish: navigatsiya «tarmoq birinchi» — yangi deploy darhol ko'rinadi; yangi versiya haqida banner `_shared/versiya.ts` da.
 */
const VERSIYA = 'smeta-qobiq-v3'; // v3: v2 keshida deploy paytida .js o'rniga HTML saqlanib qolgan yozuvlar bor edi — hammasi o'chiriladi
const ASSET_MAX = 600; // kesh cheksiz o'smasin (v2 da ~3000 yozuv yig'ilgan)
const QOBIQ = '/';

self.addEventListener('install', (e) => { self.skipWaiting(); e.waitUntil(caches.open(VERSIYA).then((c) => c.add(new Request(QOBIQ, { cache: 'reload' }))).catch(() => undefined)); });
self.addEventListener('activate', (e) => {
  e.waitUntil((async () => {
    for (const k of await caches.keys()) if (k !== VERSIYA) await caches.delete(k);
    await self.clients.claim();
  })());
});

self.addEventListener('fetch', (e) => {
  const r = e.request;
  if (r.method !== 'GET') return;
  const u = new URL(r.url);
  if (u.origin !== self.location.origin) return; // supabase va boshqa tashqi manzillar — kesh YO'Q
  if (u.pathname.startsWith('/api/') || u.pathname.startsWith('/functions/') || /supabase/i.test(u.hostname)) return; // pul/tenant ma'lumoti — kesh YO'Q
  if (/^\/(ru\/)?(smeta|f2|ombor|ilova|haqida)\/?$/.test(u.pathname)) return; // statik SEO sahifalar (ilova qobig'i emas) - '/' keshini buzmaydi
  if (r.mode === 'navigate') {
    e.respondWith(fetch(r).then((res) => { if (res.ok) { const k = res.clone(); caches.open(VERSIYA).then((c) => c.put(QOBIQ, k)); } return res; })
      .catch(async () => (await caches.match(QOBIQ)) || Response.error()));
    return;
  }
  if (u.pathname.startsWith('/assets/') || u.pathname.startsWith('/ikonlar/')) {
    e.respondWith((async () => {
      const m = await caches.match(r);
      if (m && turiTogri(u.pathname, m)) return m;
      if (m) { const c = await caches.open(VERSIYA); await c.delete(r); } // buzuq yozuv (masalan .js o'rnida HTML) — tashlanadi
      const res = await fetch(r);
      if (res.ok && turiTogri(u.pathname, res)) {
        const k = res.clone();
        caches.open(VERSIYA).then(async (c) => { await c.put(r, k); await kesimla(c); }).catch(() => undefined);
      }
      return res;
    })());
  }
});
/* Deploy paytida yo'q heshli fayl so'ralsa Pages SPA fallback'i 200 + text/html qaytarishi mumkin — u HECH QACHON asset sifatida
   keshlanmaydi va keshdan berilmaydi (aks holda dinamik import doimiy «Failed to fetch dynamically imported module» beradi). */
function turiTogri(yol, res) {
  const ct = (res.headers.get('content-type') || '').toLowerCase();
  if (ct.includes('text/html')) return false;
  if (/\.m?js$/.test(yol)) return ct.includes('javascript');
  if (/\.css$/.test(yol)) return ct.includes('css');
  return true;
}
async function kesimla(c) {
  const ks = await c.keys();
  const ortiq = ks.length - ASSET_MAX;
  for (let i = 0, o = 0; i < ks.length && o < ortiq; i++) {
    if (new URL(ks[i].url).pathname === QOBIQ) continue;
    await c.delete(ks[i]); o++;
  }
}
