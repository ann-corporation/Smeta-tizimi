#!/usr/bin/env node
// Haqiqiy tizimdan skrinshot va videolar (generatsiya/mock YO'Q). Faqat sozlamadagi sinov kompaniyalar (433..440).
//   node ops/qollanma/suratlar.mjs [--bolim f2] [--id f2-reestr] [--kompaniya 434] [--video] [--faqat-video] [--quruq]
import { mkdirSync, statSync, writeFileSync, rmSync } from 'node:fs';
import { join } from 'node:path';
import { spawnSync } from 'node:child_process';
import { playwright, sozlama, baza, SESSIYA, sessiyaBor, CHIQISH, PAPKA, kompaniyagaOt, xavfsizlikTekshir, stsenariyKompaniya, yuklanishniKut, maskala, qadamlar, modulOynasiniOtkaz } from './lib.mjs';

const arg = process.argv.slice(2);
const bayroq = (n) => { const i = arg.indexOf('--' + n); return i >= 0 ? arg[i + 1] : undefined; };
const bor = (n) => arg.includes('--' + n);
const cfg = sozlama();
const B = baza(cfg);
let royxat = cfg.stsenariylar;
if (bayroq('bolim')) royxat = royxat.filter((s) => s.bolim === bayroq('bolim'));
if (bayroq('id')) royxat = royxat.filter((s) => bayroq('id').split(',').includes(s.id));
if (bayroq('kompaniya')) royxat = royxat.filter((s) => String(stsenariyKompaniya(cfg, s)) === bayroq('kompaniya'));

if (bor('quruq')) { for (const s of royxat) console.log(`${s.bolim}/${s.nn}-${s.nom}.png  <- ${s.yol}  [kompaniya ${s.ochiq ? 'ochiq' : stsenariyKompaniya(cfg, s) ?? 'ID YO\'Q (o\'tkaziladi)'}]`); console.log(royxat.length, 'stsenariy'); process.exit(0); }
if (!sessiyaBor()) { console.error('Sessiya yo\'q. Avval: node ops/qollanma/kirish.mjs'); process.exit(2); }

const { chromium } = playwright();
const brauzer = await chromium.launch({ headless: true });
const natija = []; const xatolar = [];

const yangiKontekst = async (mobil, { ochiq = false, video = false } = {}) => { const c = await brauzer.newContext({
  ...(ochiq ? {} : { storageState: SESSIYA }),
  viewport: mobil ? cfg.viewport.mobil : cfg.viewport.desktop,
  deviceScaleFactor: cfg.deviceScaleFactor,
  isMobile: mobil, hasTouch: mobil, locale: 'uz-UZ',
  ...(video ? { recordVideo: { dir: join(PAPKA, '.tmp-video'), size: { width: 1280, height: 720 } } } : {}),
}); await modulOynasiniOtkaz(c, cfg); return c; };

/** Obyekt talab qiladigan sahifalar: 440-kompaniyaning yagona namunaviy obyekti (580, loyiha 54) bilan ochiladi. */
const OBYEKT = { id: 580, loyiha: 54, kompaniya: 440 };
function obyektliYol(yol, kompaniya) {
  if (kompaniya !== OBYEKT.kompaniya || !yol.startsWith('/q/a/') || /[?&]obyekt=/.test(yol)) return yol;
  if (/^\/q\/a\/holat\/?$/.test(yol)) return `/q/a/holat/${OBYEKT.id}`;
  const nol = ['obyektlar', 'loyiha', 'mindmap', 'grafik', 'ruxsatlar-jadvali', 'smeta-studio', 'narx-manbalari', 'narxlar', 'narx-indekslari', 'loyiha-smeta', 'suhbatlar', 'ai-agentlar', 'tokenlar', 'tomonlar', 'kontragentlar', 'shartnoma-liniya', 'qarzdorlik', 'moliya', 'solishtiruv', 'dashboard', 'buxgalteriya', 'hr', 'erp', 'logistika'];
  if (nol.some((n) => yol.startsWith('/q/a/' + n))) return yol;
  return yol + (yol.includes('?') ? '&' : '?') + `obyekt=${OBYEKT.id}&loyiha=${OBYEKT.loyiha}`;
}

async function yuklandiKut(page, kompaniyaKerak = false) {
  for (let i = 0; i < 60; i++) {
    // sahifa tanishtiruv oynasi («Keyinroq») yuklanish oxirida chiqib qolishi mumkin: yopamiz (faqat localStorage, hech narsa saqlanmaydi)
    if (!(await page.evaluate(() => /hujjatlarni qabul qiling|rozilik/i.test(document.body?.innerText || '')).catch(() => false))) {   // yuridik rozilik oynasiga HECH QACHON tegilmaydi
      await Promise.all(page.frames().map((f) => f.getByText('Keyinroq', { exact: true }).first().click({ timeout: 300 }).catch(() => {})));
    }
    // tayyor = В«YuklanmoqdaВ» yo'q, skelet (animate-pulse/skeleton/aria-busy) yo'q va freymlarda yetarli matn bor
    const holat = await Promise.all(page.frames().map((f) => f.evaluate(() => ({
      yuk: /yuklanmoqda|hisoblanmoqda/i.test(document.body?.innerText || ''),
      skelet: [...document.querySelectorAll('.animate-pulse,[class*="skeleton" i],[class*="shimmer" i],[aria-busy="true"]')].some((e) => { const r = e.getBoundingClientRect(); return r.width > 20 && r.top > 80; }),   // ustki panel (kompaniya chipi) hisobga olinmaydi
      uzunlik: (document.body?.innerText || '').trim().length,
    })).catch(() => ({ yuk: false, skelet: false, uzunlik: 0 }))));
    const yuk = holat.some((h) => h.yuk || h.skelet); const matn = holat.reduce((a, h) => a + h.uzunlik, 0);
    const chip = !kompaniyaKerak || await page.evaluate(() => /SINOV/.test(document.body?.innerText || '')).catch(() => false);   // ustki kompaniya chipi yuklangan
    const band = (await Promise.all(page.frames().map((f) => f.evaluate(() => [...document.querySelectorAll('button[disabled]')].some((b) => /Yangilash/.test(b.innerText || ''))).catch(() => false)))).some(Boolean);
    if (!yuk && matn > 80 && chip && i >= 20) return;   // 40 s dan keyin: fon so'rovlari (polling) bo'lsa ham skelet/«Yuklanmoqda» yo'q bo'lsa yetarli
    if (!yuk && matn > 80 && chip && !band && (page._ochiq?.size ?? 0) === 0) { await page.waitForTimeout(1500); if ((page._ochiq?.size ?? 0) === 0) return; }
    await page.waitForTimeout(2000);
  }
  throw new Error('Timeout: sahifa В«YuklanmoqdaВ» holatida qoldi');
}

/** Sovuq /api/men?kompaniya_id=вЂ¦ ba'zan 90 s+ osilib qoladi (keyingi chaqiruv ~1 s): sahifani ochishdan oldin bir marta isitamiz. */
const isitilgan = new Set();
async function isit(page, kompaniya) {
  if (kompaniya == null || isitilgan.has(kompaniya)) return;
  for (const u of [`/api/men?kompaniya_id=${kompaniya}`, '/api/company?me=1']) {
    for (let i = 0; i < 2; i++) {
      const r = await page.context().request.get(B + u, { timeout: 120000 }).catch(() => null);
      if (r?.ok()) break;
    }
  }
  isitilgan.add(kompaniya);
}

async function sahifaOch(page, yol0, kompaniya, ochiq) {
  if (!ochiq && kompaniya != null) await isit(page, kompaniya);
  const yol = ochiq ? yol0 : obyektliYol(yol0, kompaniya);
  await page.goto(B + (kompaniya != null ? '/q/bosh' : yol), { waitUntil: 'domcontentloaded' });
  if (!ochiq) {
    if (new URL(page.url()).pathname === '/') throw new Error('Sessiya tugagan (kirish sahifasiga qaytdi). kirish.mjs ni qayta ishga tushiring.');
    await kompaniyagaOt(page, cfg, kompaniya);
    if (yol !== '/q/bosh') await page.goto(B + yol, { waitUntil: 'domcontentloaded' });
    await xavfsizlikTekshir(page, cfg, kompaniya);
  }
  await yuklanishniKut(page, cfg);
}

async function surat(s0, mobil) {
  const kid = stsenariyKompaniya(cfg, s0);
  if (kid === undefined) { console.warn(`  - ${s0.id}: kompaniya id berilmagan (yangiTomonKompaniyalar.${s0.kompaniyaKalit}) - o'tkazildi`); return; }
  const s = { ...s0, kompaniya: kid };
  const ctx = await yangiKontekst(mobil, { ochiq: !!s.ochiq });
  const page = await ctx.newPage();
  page.setDefaultTimeout(30000); page.setDefaultNavigationTimeout(60000);
  page._ochiq = new Set();   // tugamagan /api so'rovlari: sahifa tayyor bo'lishi uchun bo'sh bo'lishi kerak
  page.on('request', (r) => { if (r.url().includes('/api/')) page._ochiq.add(r); });
  for (const e of ['requestfinished', 'requestfailed']) page.on(e, (r) => page._ochiq.delete(r));
  try {
    await sahifaOch(page, s.yol, s.kompaniya, s.ochiq);
    await qadamlar(page, cfg, s.oldin);
    if (!s.ochiq) await xavfsizlikTekshir(page, cfg, s.kompaniya);   // surat oldidan yana tekshiruv
    await yuklandiKut(page, !s.ochiq);
    if ((await page.locator('text=/Sahifa topilmadi/').count()) > 0) throw new Error('Sahifa topilmadi (yol xato?)');
    await maskala(page, cfg);
    await page.waitForTimeout(300);
    const dir = join(CHIQISH, s.bolim); mkdirSync(dir, { recursive: true });
    const fayl = join(dir, `${s.nn}-${s.nom}${mobil ? '-mobil' : ''}.png`);
    await page.screenshot({ path: fayl });
    natija.push({ fayl: `${s.bolim}/${s.nn}-${s.nom}${mobil ? '-mobil' : ''}.png`, kompaniya: s.kompaniya, bayt: statSync(fayl).size });
    console.log('  OK ', fayl.replace(CHIQISH, 'qollanma'));
  } catch (e) {
    if (!s0._qayta && /javob bermadi|vaqt tugadi|aniqlanmadi|Timeout/.test(e.message)) { await ctx.close(); console.warn('  ~ qayta urinish:', s.id, e.message.split('\n')[0]); return surat({ ...s0, _qayta: true }, mobil); }
    xatolar.push(`${s.id}${mobil ? ' (mobil)' : ''}: ${e.message.split('\n')[0]}`); console.error('  XATO', s.id, e.message.split('\n')[0]); if (/XAVFSIZLIK|Sessiya tugagan|ROZILIK/.test(e.message)) { await ctx.close(); await brauzer.close(); process.exit(3); } }
  await ctx.close();
}

function mp4gaAylantir(kirish, chiqish, maksMB, maksS) {
  const ff = spawnSync('ffmpeg', ['-version']);
  if (ff.error) { console.warn('  ! ffmpeg topilmadi - mp4 yaratilmadi (webm qoldirildi). ffmpeg o\'rnating.'); return false; }
  for (const [crf, shkala] of [[28, '1280:-2'], [33, '1024:-2'], [37, '854:-2']]) {
    const r = spawnSync('ffmpeg', ['-y', '-i', kirish, '-t', String(maksS), '-vf', `scale=${shkala}`, '-c:v', 'libx264', '-crf', String(crf), '-preset', 'medium', '-pix_fmt', 'yuv420p', '-movflags', '+faststart', '-an', chiqish]);
    if (r.status !== 0) return false;
    if (statSync(chiqish).size <= maksMB * 1024 * 1024) return true;
  }
  console.warn('  ! video 20 MB dan katta qoldi:', chiqish); return false;
}

async function video(v) {
  const tmp = join(PAPKA, '.tmp-video'); mkdirSync(tmp, { recursive: true });
  const ctx = await yangiKontekst(false, { video: true });
  const page = await ctx.newPage();
  try {
    await sahifaOch(page, v.yol, v.kompaniya, false);
    await maskala(page, cfg);
    await qadamlar(page, cfg, v.qadamlar);
    await xavfsizlikTekshir(page, cfg, v.kompaniya);
    await page.waitForTimeout(1500);
  } catch (e) { xatolar.push(`video ${v.nom}: ${e.message.split('\n')[0]}`); console.error('  XATO video', v.nom, e.message.split('\n')[0]); }
  const manba = await page.video().path();
  await ctx.close();
  const dir = join(CHIQISH, v.bolim); mkdirSync(dir, { recursive: true });
  const chiqish = join(dir, `${v.nom}.mp4`);
  const maks = Math.min(v.maks_s ?? 60, cfg.videoChegara.maksSoniya);
  if (mp4gaAylantir(manba, chiqish, cfg.videoChegara.maksMB, maks)) { natija.push({ fayl: `${v.bolim}/${v.nom}.mp4`, kompaniya: v.kompaniya, bayt: statSync(chiqish).size }); console.log('  OK ', chiqish.replace(CHIQISH, 'qollanma')); }
}

if (!bor('faqat-video')) {
  for (const s of royxat) {
    console.log(`[${s.id}]`);
    if (!s.mobilFaqat) await surat(s, false);
    if (s.mobil || s.mobilFaqat) await surat(s, true);
  }
}
if (bor('video') || bor('faqat-video')) {
  for (const v of cfg.videolar.filter((x) => !x.skript && (!bayroq('bolim') || x.bolim === bayroq('bolim')))) { console.log(`[video ${v.nom}] kompaniya ${v.kompaniya}`); await video(v); }
  try { rmSync(join(PAPKA, '.tmp-video'), { recursive: true, force: true }); } catch { /* */ }
}
await brauzer.close();
mkdirSync(CHIQISH, { recursive: true });
writeFileSync(join(CHIQISH, 'manifest.json'), JSON.stringify({ yaratildi: new Date().toISOString(), fayllar: natija }, null, 2) + '\n');
console.log(`\nTayyor: ${natija.length} fayl, ${xatolar.length} xato.`);
for (const x of xatolar) console.log(' -', x);
process.exit(xatolar.length ? 1 : 0);

