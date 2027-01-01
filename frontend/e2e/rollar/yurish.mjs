// IDORA YURISHI: bitta rol nomidan HAMMA menyu sahifasi va ko'ringan har tugma haqiqiy brauzerda (haqiqiy shlyuz + SQL, uydirma ma'lumot). Hisobot: YURISH_CHIQISH/<rol>.json + rasmlar.
//   npx vite build && PGLITE_DIR=... node e2e/rollar/yurish.mjs pto
import { mkdirSync, readFileSync, writeFileSync } from 'node:fs';
import { chromium } from '@playwright/test';
import { jonliServer } from '../../../supabase/tests/lib/jonli/server.mjs';
import { idoraQosh, KANAREYKA as KAN0 } from './yurish-sahna.mjs';
const KANAREYKA = { ...KAN0, f2: 22560000, f2Beton: 10560000, smeta: 45600000, shartnoma: 1120000000, betonNarx: 1760000 };

const [rol, komp = 'K'] = process.argv.slice(2); const CH = (process.env.YURISH_CHIQISH ?? 'yurish') + '/' + komp; mkdirSync(`${CH}/${rol}`, { recursive: true });
const TUGMA_MUDDAT = Date.now() + Number(process.env.YURISH_DAQIQA ?? 22) * 60_000;
const gen = readFileSync(new URL('../../src/lib/sayt-xaritasi/generated.ts', import.meta.url), 'utf8');
const YOLLAR = [...gen.match(/"menuRoutes": \[([\s\S]*?)\]/)[1].matchAll(/"([^"]+)"/g)].map((m) => m[1]);
const s = await jonliServer({ port: 0, kesh: process.env.SINOV_KESH ?? '/tmp/sahna-kesh' }); await idoraQosh(s); const { S, asos } = s;
const br = await chromium.launch(); const ctx = await br.newContext({ viewport: { width: 1366, height: 1000 }, timezoneId: 'Asia/Tashkent', locale: 'uz-UZ', serviceWorkers: 'block', acceptDownloads: true });
const page = await ctx.newPage(); page.setDefaultTimeout(6000);
await ctx.route((u) => /^https?:$/.test(u.protocol) && u.hostname !== '127.0.0.1', (r) => r.abort());
let req = [], xato = [], kut = 0, oxir = Date.now(), dlg = [], yuk = 0, pop = 0;
const api = (u) => { const p = new URL(u).pathname; return p.startsWith('/api/') && !/^\/api\/suhbat/.test(p); };
const nomi = (r) => { const u = new URL(r.url()); let i = ''; try { const b = JSON.parse(r.postData() ?? 'null'); i = String(b?.amal ?? b?.soro ?? b?.jadval ?? b?.rpc ?? ''); } catch { /* */ } return `${r.method()} ${u.pathname}${u.search.slice(0, 90)} ${i}`.trim(); };
page.on('request', (r) => { if (api(r.url())) { kut++; oxir = Date.now(); } });
page.on('requestfailed', (r) => { if (api(r.url())) { kut = Math.max(0, kut - 1); oxir = Date.now(); } });
page.on('response', async (r) => { if (!api(r.url())) return; kut = Math.max(0, kut - 1); oxir = Date.now(); const y = { st: r.status(), nom: nomi(r.request()) }; req.push(y); if (y.st >= 400) y.tana = (await r.text().catch(() => '')).slice(0, 240); });
page.on('pageerror', (e) => xato.push('pageerror ' + String(e.stack ?? e).slice(0, 400)));
page.on('console', (m) => { if (m.type() === 'error' && !/Failed to load resource|net::ERR/.test(m.text())) xato.push('konsol ' + m.text().slice(0, 300)); });
page.on('dialog', (d) => { dlg.push(d.type() + ': ' + d.message().slice(0, 200)); void d.dismiss().catch(() => {}); });
page.on('download', () => { yuk++; }); ctx.on('page', (p) => { if (p !== page) { pop++; void p.close().catch(() => {}); } });
const keyin = page.getByRole('dialog').getByRole('button', { name: 'Keyinroq', exact: true }).first();
await page.addLocatorHandler(keyin, async () => { await keyin.click({ timeout: 2000 }).catch(() => {}); }, { noWaitAfter: true });
const tin = async (ms = 9000, jim = 500) => { const t = Date.now(); while (Date.now() - t < ms && (kut > 0 || Date.now() - oxir < jim)) await page.waitForTimeout(80); };
const tozala = () => { req = []; xato = []; dlg = []; yuk = 0; pop = 0; kut = 0; oxir = Date.now(); };
const toliq = (y) => (y === '/admin/holat' ? `/admin/holat/${S.o}` : y) + (y.includes('?') ? '' : `?obyekt=${S.o}`);
const och = async (y) => { tozala(); await page.goto(asos + y, { waitUntil: 'domcontentloaded' }).catch((e) => xato.push('goto ' + e.message)); await page.locator('main').first().waitFor({ timeout: 12000 }).catch(() => xato.push('main chiqmadi')); await tin(); if (await keyin.isVisible().catch(() => false)) await keyin.click().catch(() => {}); };
const norm = (t) => (t ?? '').replace(/[ \u00a0\u202f]+/g, ' ').replace(/\n\s*\n+/g, '\n').trim();
const matn = async () => norm(await page.locator('main').first().innerText().catch(() => ''));
const xatoReq = () => [...new Set(req.filter((r) => r.st >= 400).map((r) => `${r.st} ${r.nom} -> ${r.tana ?? ''}`))];
const kan = (t) => Object.entries(KANAREYKA).filter(([, n]) => t.replace(/[\s\u00a0\u202f]/g, '').includes(String(n))).map(([k]) => k);
const slug = (y) => y.replace(/^\/admin\/?/, '').replace(/[^a-z0-9]+/gi, '_').slice(0, 60) || 'bosh';

const natija = { rol, bosh: null, menyu: [], sahifalar: {}, tugmalar: [], havolalar: {} };
const yoz = () => writeFileSync(`${CH}/${rol}.json`, JSON.stringify(natija, null, 1));
await page.goto(`${asos}/__sinov/kirish?komp=${komp}&rol=${rol}&yol=/admin`); await page.locator('main').first().waitFor(); await tin();
if (await keyin.isVisible().catch(() => false)) await keyin.click().catch(() => {});
natija.boshUrl = page.url().replace(asos, '');

const havola = new Map();
async function korib(y, nom, tel = true) {
  await och(y); const t = await matn(), body = norm(await page.locator('body').textContent().catch(() => ''));
  const rad = /Ruxsat yo‘q/.test(t) && t.length < 700;
  const r = { url: page.url().replace(asos, ''), rad, matn: t.slice(0, 9000), alert: (await page.locator('[role=alert]').allInnerTexts().catch(() => [])).map(norm).filter(Boolean).slice(0, 12), xatoReq: xatoReq(), xato: [...new Set(xato)], kanareyka: kan(body), pul: [...new Set(t.split('\n').filter((x) => /\d[\d ]{6,}|\d ?(mln|mlrd)\b|\d ?so‘m/.test(x)).map((x) => x.trim().slice(0, 110)))].slice(0, 14), g: /\b(NaN|undefined|null|\[object)\b/.exec(t)?.[0] ?? null };
  if (!rad) {
    await page.screenshot({ path: `${CH}/${rol}/${nom}.jpg`, type: 'jpeg', quality: 55, fullPage: true }).catch(() => {});
    for (const h of await page.locator('main a[href^="/"]').evaluateAll((a) => a.filter((x) => x.offsetParent).map((x) => [x.getAttribute('href'), x.innerText.trim().slice(0, 60)])).catch(() => [])) if (!havola.has(h[0])) havola.set(h[0], { dan: y, nom: h[1] });
    /* Bo'sh karta: sarlavhasi bor, ichida boshqa matn va boshqaruv yo'q. */
    r.bosh = await page.locator('main section, main article, main [class*=card], main [class*=Card], main [class*=karta]').evaluateAll((e) => e.filter((x) => x.offsetParent && x.getBoundingClientRect().height > 40 && !x.querySelector('input,button,a,canvas,svg,img,table') && (x.innerText.trim().split('\n').filter(Boolean).length <= 1)).map((x) => (x.innerText.trim() || '(matnsiz) ' + x.className).slice(0, 80))).catch(() => []);
    if (tel) { await page.setViewportSize({ width: 360, height: 780 }); await page.waitForTimeout(350); await tin(3000, 250);
      r.tel = await page.evaluate(() => { const w = document.documentElement.clientWidth; const k = [...document.querySelectorAll('main *')].filter((x) => { const b = x.getBoundingClientRect(); if (!(b.width > 0 && b.right > w + 2)) return false; for (let p = x.parentElement; p; p = p.parentElement) { const o = getComputedStyle(p).overflowX; if (o === 'auto' || o === 'scroll' || o === 'hidden') return false; } return true; }).slice(0, 4).map((x) => x.tagName + '.' + String(x.className).slice(0, 60) + ' "' + (x.innerText ?? '').slice(0, 40) + '"'); return { surilish: document.documentElement.scrollWidth - w, chiqqan: k }; }).catch(() => null);
      await page.screenshot({ path: `${CH}/${rol}/${nom}-360.jpg`, type: 'jpeg', quality: 45 }).catch(() => {}); await page.setViewportSize({ width: 1366, height: 1000 }); }
  }
  return r;
}

natija.sahifalar['/admin'] = await korib('/admin', 'bosh');
natija.menyu = await page.evaluate(() => [...new Set([...document.querySelectorAll('nav a[href], aside a[href]')].map((a) => a.getAttribute('href') + ' | ' + a.textContent.trim().slice(0, 50)))]);
for (const y of YOLLAR) { natija.sahifalar[y] = await korib(toliq(y), slug(y)); yoz(); }
console.log(rol, 'sahifalar tugadi', Object.values(natija.sahifalar).filter((x) => !x.rad).length);

/* Sahifalarda ko'ringan havolalar: ruxsatsiz yoki yiqilgan sahifaga olib bormasin. */
const korilgan = new Set(Object.keys(natija.sahifalar)); let n = 0;
for (const [h, d] of havola) { const p = h.split(/[?#]/)[0]; const e = natija.sahifalar[p]; if (e) { if (e.rad) natija.havolalar[h] = { ...d, rad: true, bilingan: true }; continue; } if (korilgan.has(p) || n > 45) continue; korilgan.add(p); n++; const r = await korib(h, 'h_' + slug(h), false); natija.havolalar[h] = { ...d, ...r, matn: r.matn.slice(0, 1500) }; yoz(); }
console.log(rol, 'havolalar', n);

/* Tugmalar: har biri yangi ochilgan sahifada bosiladi; hech narsa o'zgarmasa — o'lik. */
const bosilgan = new Set();
for (const [y, r] of Object.entries(natija.sahifalar)) {
  if (r.rad || Date.now() > TUGMA_MUDDAT) continue; await och(y === '/admin' ? y : toliq(y)); let toza = true;
  const royxat = await page.locator('main button').evaluateAll((b) => b.map((x, i) => ({ i, nom: (x.getAttribute('aria-label') || x.innerText || x.title || '').trim().replace(/\s+/g, ' ').slice(0, 70), k: !!x.offsetParent, d: x.disabled || x.getAttribute('aria-disabled') === 'true', izoh: x.title, tanlangan: x.getAttribute('aria-selected') === 'true' || x.getAttribute('aria-pressed') === 'true' || x.getAttribute('aria-current') !== null })).filter((x) => x.k));
  let soni = 0; for (const b of royxat) {
    const kalit = y + '|' + b.nom; if (bosilgan.has(kalit) || soni >= 22 || Date.now() > TUGMA_MUDDAT) continue; bosilgan.add(kalit); soni++;
    if (b.d || b.tanlangan) { natija.tugmalar.push({ y, nom: b.nom, holat: b.d ? 'ochirilgan' : 'tanlangan', izoh: b.izoh }); continue; }
    if (!toza) { await och(y === '/admin' ? y : toliq(y)); }
    tozala(); const url = page.url(); const el = page.locator('main button').nth(b.i);
    if ((await el.evaluate((x) => (x.getAttribute('aria-label') || x.innerText || x.title || '').trim().replace(/\s+/g, ' ').slice(0, 70)).catch(() => null)) !== b.nom) { natija.tugmalar.push({ y, nom: b.nom, holat: 'topilmadi' }); toza = false; continue; }
    await page.evaluate(() => { window.__m = 0; window.__fay = 0; new MutationObserver((l) => { window.__m += l.length; }).observe(document.body, { subtree: true, childList: true, attributes: true, characterData: true }); const c = HTMLInputElement.prototype.click; HTMLInputElement.prototype.click = function () { window.__fay++; return c.call(this); }; }).catch(() => {});
    const fokus = await page.evaluate(() => document.activeElement?.tagName).catch(() => ''); let bosX = null;
    await el.click({ timeout: 3000 }).catch((e) => { bosX = e.message.slice(0, 160); }); await page.waitForTimeout(250); await tin(5000, 350);
    const m = await page.evaluate(() => ({ m: window.__m ?? -1, f: document.activeElement?.tagName, fay: window.__fay ?? 0 })).catch(() => ({ m: -1 }));
    const tasir = page.url() !== url ? 'yol ' + page.url().replace(asos, '') : dlg.length ? 'dialog' : yuk ? 'yuklab olish' : pop ? 'oyna' : req.length ? 'sorov' : m.fay ? 'fayl' : m.m > 1 ? 'ekran' : m.f !== fokus && m.f !== 'BUTTON' && m.f !== 'BODY' ? 'fokus' : null;
    const xabar = (await page.locator('[role=alert],[role=status],[data-sonner-toast]').allInnerTexts().catch(() => [])).map(norm).filter(Boolean).filter((x) => !r.alert.includes(x)).slice(0, 4);
    const t = xatoReq(); const e = { y, nom: b.nom, holat: bosX ? 'bosilmadi' : tasir ? 'ok' : 'OLIK', tasir, mut: m.m, ...(bosX && { bosX }), ...(t.length && { xatoReq: t }), ...(xato.length && { xato: [...new Set(xato)] }), ...(dlg.length && { dlg: [...dlg] }), ...(xabar.length && { xabar: xabar.map((x) => x.slice(0, 200)) }) };
    if (tasir?.startsWith('yol')) { const tt = await matn(); if (/Ruxsat yo‘q/.test(tt) && tt.length < 700) e.holat = 'RAD SAHIFA'; }
    const od = await page.getByRole('dialog').allInnerTexts().catch(() => []); if (od.length) e.oyna = norm(od.join('\n')).slice(0, 500);
    const kk = kan(norm(await page.locator('body').textContent().catch(() => ''))); if (kk.length) e.kanareyka = kk;
    natija.tugmalar.push(e); toza = !tasir && !bosX;
  }
  yoz();
}
natija.server = s.xatolar.slice(0, 60); natija.tashqi = [...new Set(s.G.tashqi)]; yoz();
console.log(rol, 'tugmalar', natija.tugmalar.length, 'olik', natija.tugmalar.filter((x) => x.holat === 'OLIK').length); await br.close(); s.yop(); process.exit(0);
