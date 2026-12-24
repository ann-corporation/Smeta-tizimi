#!/usr/bin/env node
// BIRINCHI stsenariy (boshqalardan OLDIN, BIR MARTA): sun'iy namuna smetani (namuna/namuna-smeta.xlsx) haqiqiy import ekranida yuklaydi.
// Kompaniya 440 (Bosh pudratchi). Qolgan ma'lumot (fakt, F-2) shu import qilingan qatorlar ustiga quriladi.
//   node ops/qollanma/import.mjs [--quruq]       (--quruq: faqat sozlamani tekshiradi)
// Fayl: scenariylar.json > import.fayl yoki QOLLANMA_SMETA_FAYL. Obyekt: import.obyektNomi (boshqa agent bo'sh smeta bilan yaratadi).
// Yozadi: smeta-import/NN-*.png qadam suratlari va smeta-import/import-butun.mp4 (sekin, kursor/bosish belgisi bilan).
import { mkdirSync, existsSync, statSync, rmSync } from 'node:fs';
import { join, resolve } from 'node:path';
import { spawnSync } from 'node:child_process';
import { playwright, sozlama, baza, SESSIYA, sessiyaBor, CHIQISH, PAPKA, kompaniyagaOt, xavfsizlikTekshir, yuklanishniKut, maskala, modulOynasiniOtkaz } from './lib.mjs';

const cfg = sozlama();
const B = baza(cfg);
const fayl = resolve(PAPKA, process.env[cfg.import.faylEnv] || cfg.import.fayl);   // nisbiy yo'l — ops/qollanma dan
if (!existsSync(fayl)) { console.error('Smeta fayli topilmadi:', fayl); process.exit(2); }
if (process.argv.includes('--quruq')) { console.log('OK. Fayl:', fayl, '| obyekt:', cfg.import.obyektNomi, '| kompaniya:', cfg.import.kompaniya); process.exit(0); }
if (!sessiyaBor()) { console.error("Sessiya yo'q. Avval: node ops/qollanma/kirish.mjs"); process.exit(2); }

const dir = join(CHIQISH, 'smeta-import'); mkdirSync(dir, { recursive: true });
const tmp = join(PAPKA, '.tmp-video'); mkdirSync(tmp, { recursive: true });
const { chromium } = playwright();
const brauzer = await chromium.launch({ headless: true, slowMo: 350 });   // o'qiladigan sur'at
const ctx = await brauzer.newContext({ storageState: SESSIYA, viewport: cfg.viewport.desktop, deviceScaleFactor: cfg.deviceScaleFactor, locale: 'uz-UZ', recordVideo: { dir: tmp, size: { width: 1280, height: 720 } } });
await modulOynasiniOtkaz(ctx, cfg);
await ctx.addInitScript(() => {   // kursor va bosish halqasi (video uchun)
  addEventListener('DOMContentLoaded', () => {
    const d = document.createElement('div');
    d.style.cssText = 'position:fixed;z-index:2147483647;pointer-events:none;width:22px;height:22px;margin:-11px 0 0 -11px;border-radius:50%;background:rgba(255,60,60,.55);border:2px solid #fff;box-shadow:0 0 6px rgba(0,0,0,.4);transition:transform .12s;left:-50px;top:-50px';
    document.documentElement.appendChild(d);
    addEventListener('mousemove', (e) => { d.style.left = e.clientX + 'px'; d.style.top = e.clientY + 'px'; }, true);
    addEventListener('mousedown', () => { d.style.transform = 'scale(1.9)'; }, true);
    addEventListener('mouseup', () => { d.style.transform = 'scale(1)'; }, true);
  });
});
const page = await ctx.newPage();
let n = 0;
const kadr = async (nom, pauza = 1800) => {
  await yuklanishniKut(page, cfg); await maskala(page, cfg); await page.waitForTimeout(pauza);
  n++; const f = join(dir, `${String(10 + n).padStart(2, '0')}-import-${nom}.png`);
  await page.screenshot({ path: f }); console.log('  surat', f.replace(CHIQISH, 'qollanma'));
};
const bos = async (loc, tavsif, ixtiyoriy = true) => {
  try { await loc.first().click({ timeout: 6000 }); await yuklanishniKut(page, cfg); console.log('  bosildi:', tavsif); return true; }
  catch (e) { if (!ixtiyoriy) throw e; console.warn('  ! topilmadi:', tavsif); return false; }
};

let xato = null;
try {
  await page.goto(B + '/q/bosh', { waitUntil: 'domcontentloaded' });
  if (new URL(page.url()).pathname === '/') throw new Error('Sessiya tugagan. kirish.mjs ni qayta ishga tushiring.');
  await kompaniyagaOt(page, cfg, cfg.import.kompaniya);
  await page.goto(B + '/q/a/obyektlar', { waitUntil: 'domcontentloaded' }); await yuklanishniKut(page, cfg);
  await xavfsizlikTekshir(page, cfg, cfg.import.kompaniya);
  await kadr('obyektlar');
  await bos(page.getByText(cfg.import.obyektNomi, { exact: false }).filter({ visible: true }), `obyekt "${cfg.import.obyektNomi}"`);   // ro'yxatda loyiha yopiq bo'lishi mumkin: keyin select orqali tanlanadi
  await kadr('obyekt-ochildi');
  // import ekrani: "Smeta va fakt" sahifasida obyekt tanlab, "Smeta yuklash" yorlig'i
  const OBYEKT_ID = Number(cfg.import.obyektId || 580);   // aniq marshrut: /q/a/holat/:id (HolatNative)
  await page.goto(B + `/q/a/holat/${OBYEKT_ID}`, { waitUntil: 'domcontentloaded' }); await yuklanishniKut(page, cfg);
  // Kontent /q/a/* qobig'ida iframe ichida (/admin/holat/580) ochiladi.
  const fr = page.frameLocator(`iframe[src*="/admin/holat/${OBYEKT_ID}"]`);
  await fr.getByRole('heading', { name: cfg.import.obyektNomi }).first().waitFor({ state: 'visible', timeout: 30000 })
    .catch(() => { throw new Error(`Obyekt ${OBYEKT_ID} sahifasida "${cfg.import.obyektNomi}" ko'rinmadi: boshqa obyektga yuklamaslik uchun to'xtatildi`); });
  await xavfsizlikTekshir(page, cfg, cfg.import.kompaniya);
  // Ikkinchi marta yuklamaslik: obyektda smeta bor bo'lsa to'xtaymiz (yangi versiya bo'lib yoziladi).
  if (!(await fr.getByText('Smeta yuklanmagan').first().isVisible().catch(() => false)) && !process.argv.includes('--qayta')) throw new Error("Obyektda smeta allaqachon yuklangan: import takrorlanmaydi (--qayta bilan majburlash mumkin)");
  await kadr('obyekt-ochildi-holat');
  await bos(fr.getByRole('button', { name: 'Smeta yuklash' }).first().or(fr.getByText('Smeta yuklash', { exact: true })), 'Smeta yuklash yorlig\'i');
  await kadr('yuklash-ekrani');
  await fr.locator('input[type=file]').first().setInputFiles(fayl);   // haqiqiy import ekranidagi fayl maydoni
  console.log('  fayl yuklandi:', fayl);
  await kadr('fayl-tanlandi', 2500);
  // Import ustasi: har qadamda "oldinga" tugmasini bosamiz (daraxt/ko'rik, tasdiq). Tugmalar nomi UI dan.
  await fr.getByText('TEKSHIRUV NATIJASI', { exact: false }).first().waitFor({ timeout: 60000 });
  const korik = await fr.locator('body').innerText();
  const son = (kalit) => { const m = korik.match(new RegExp(kalit + '\\s*\\n\\s*([\\d\\s\\u00a0]+(?:,\\d+)?)', 'i')); return m ? parseInt(m[1].replace(/[\s ]/g, ''), 10) : null; };
  const ishlar = son('ISHLAR');
  console.log('  ko\'rik: bo\'limlar', son('BO.LIMLAR'), '| ishlar', ishlar, '| resurslar', son('RESURSLAR'), '| jami', (korik.match(/FAYLDAGI JAMI[^\n]*\n\s*([\d\s ,]+)/i) || [])[1]);
  await kadr('korik', 2500);
  if (!ishlar || ishlar <= 0) throw new Error("Ko'rikda ishlar soni 0 yoki o'qilmadi: import BEKOR qilindi (hech narsa saqlanmadi)");
  // Kutilgan ko'rik: scenariylar.json > import.kutilgan (sun'iy namuna bilan bir xil).
  const kut = cfg.import.kutilgan;
  if (kut) {
    const norm = korik.replace(/[\s ]+/g, ' ').replace(/ ,/g, ',');
    const bol = son('BO.LIMLAR'), res = son('RESURSLAR');
    console.log("  label:", /smeta jami emas/.test(norm) ? "'… smeta jami emas' bor" : (/Fayldagi jami/.test(norm) ? "'Fayldagi jami' bor" : 'topilmadi'));
    if (ishlar !== kut.ishlar || res !== kut.resurslar || !norm.includes(kut.togriXarajat) || !(bol > (kut.bolimMin ?? 1)))
      throw new Error(`Ko'rik kutilganga mos emas (bo'lim ${bol}, ish ${ishlar}, resurs ${res}, to'g'ri xarajat ${norm.includes(kut.togriXarajat) ? 'bor' : 'YO\'Q'}): import BEKOR qilindi (saqlanmadi)`);
  }
  await bos(fr.getByRole('button', { name: 'Smetani yuklash', exact: true }).last(), 'Smetani yuklash (saqlash)', false);   // YOZADI: faqat bir marta
  // Narxsiz qatorlar haqida tasdiq oynasi («Baribir davom etish») - shu importning bir qismi.
  const davom = fr.getByRole('button', { name: /Baribir davom etish/ });
  if (await davom.first().waitFor({ state: 'visible', timeout: 15000 }).then(() => true).catch(() => false)) { await kadr('tasdiq-oynasi', 1500); await bos(davom, 'Baribir davom etish', false); }
  // Import tugashini kutamiz: «Yuklanmoqda» tugmasi yo'qoladi va natija bosqichi chiqadi (eng ko'pi 6 daqiqa).
  const t0 = Date.now(); let oxirgi = '';
  while (Date.now() - t0 < 360000) {
    oxirgi = (await fr.locator('body').innerText().catch(() => '')).replace(/\s+/g, ' ');
    if (!/Yuklanmoqda/.test(oxirgi) && !/qurilmoqda/.test(oxirgi) && Date.now() - t0 > 8000) break;
    await page.waitForTimeout(4000);
  }
  console.log('  IMPORT tugadi, kutish', Math.round((Date.now() - t0) / 1000), 's');
  await page.waitForTimeout(3000);
  // qatorlar paydo bo'lishini kutamiz (import tugaguncha)
  console.log('  NATIJA matni:', (await fr.locator('body').innerText()).replace(/\s+/g, ' ').slice(0, 1500));
  await kadr('natija-jamlar', 3000);
  await bos(fr.getByText("Ish varag'i", { exact: false }), "Ish varag'i ko'rinishi");
  await kadr('natija-qatorlar', 3500);
  await page.mouse.wheel(0, 500); await page.waitForTimeout(1500);
  await kadr('natija-pastga', 2500);
} catch (e) { xato = e; console.error('XATO:', e.message.split('\n')[0]); }
const manba = await page.video().path();
await ctx.close(); await brauzer.close();

const ff = spawnSync('ffmpeg', ['-version']);
if (ff.error) console.warn('ffmpeg yo\'q: mp4 yaratilmadi; webm:', manba);
else {
  const chiqish = join(dir, 'import-butun.mp4');
  const pr = spawnSync('ffprobe', ['-v', 'error', '-show_entries', 'format=duration', '-of', 'default=nw=1:nk=1', manba]);
  const dur = parseFloat(String(pr.stdout || '')) || 0;
  const tezlik = dur > 58 ? (dur / 58).toFixed(3) : '1';   // 60 s dan uzun bo'lsa tezlashtiriladi (kesilmaydi)
  if (tezlik !== '1') console.log(`  video ${dur.toFixed(0)} s -> ${tezlik}x tezlashtiriladi`);
  for (const [crf, w] of [[28, '1280:-2'], [33, '1024:-2'], [37, '854:-2']]) {
    spawnSync('ffmpeg', ['-y', '-i', manba, '-t', '60', '-vf', `setpts=PTS/${tezlik},scale=${w}`, '-c:v', 'libx264', '-crf', String(crf), '-pix_fmt', 'yuv420p', '-movflags', '+faststart', '-an', chiqish]);
    if (existsSync(chiqish) && statSync(chiqish).size <= cfg.videoChegara.maksMB * 1024 * 1024) break;
  }
  console.log('video:', chiqish.replace(CHIQISH, 'qollanma'), existsSync(chiqish) ? (statSync(chiqish).size / 1048576).toFixed(1) + ' MB' : 'yo\'q');
}
try { rmSync(tmp, { recursive: true, force: true }); } catch { /* */ }
process.exit(xato ? 1 : 0);
