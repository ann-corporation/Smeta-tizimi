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
if (bayroq('id')) royxat = royxat.filter((s) => s.id === bayroq('id'));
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

async function sahifaOch(page, yol, kompaniya, ochiq) {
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
  try {
    await sahifaOch(page, s.yol, s.kompaniya, s.ochiq);
    await qadamlar(page, cfg, s.oldin);
    if (!s.ochiq) await xavfsizlikTekshir(page, cfg, s.kompaniya);   // surat oldidan yana tekshiruv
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

