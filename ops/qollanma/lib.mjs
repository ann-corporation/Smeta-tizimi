// Umumiy yordamchilar: repo ildizi, Playwright (frontend/ dan), sozlama, xavfsizlik tekshiruvi, maskalash.
import { createRequire } from 'node:module';
import { readFileSync, existsSync } from 'node:fs';
import { dirname, join, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';

export const PAPKA = dirname(fileURLToPath(import.meta.url));
export const ILDIZ = resolve(PAPKA, '..', '..');
export const SESSIYA = join(PAPKA, '.sessiya.json');
export const CHIQISH = join(ILDIZ, 'frontend', 'public', 'qollanma');
export const sozlama = () => JSON.parse(readFileSync(join(PAPKA, 'scenariylar.json'), 'utf8'));
export const baza = (c) => (process.env.QURAI_URL || c.baza).replace(/\/+$/, '');

export function playwright() {
  const req = createRequire(join(ILDIZ, 'frontend', 'package.json'));
  try { return req('@playwright/test'); }
  catch { console.error("@playwright/test topilmadi. Avval: cd frontend && npm ci (so'ng: npx playwright install chromium)"); process.exit(2); }
}

export const sessiyaBor = () => existsSync(SESSIYA);

/** Ilovaning o'z holati: localStorage.t2_kompaniya_kontekst = {uid,id,global} (KompaniyaKontekst.tsx). */
export async function faolKompaniya(page) {
  return page.evaluate(() => {
    try { const p = JSON.parse(localStorage.getItem('t2_kompaniya_kontekst') || 'null'); return p ? { uid: p.uid ?? null, id: p.id ?? null, global: !!p.global } : null; }
    catch { return null; }
  });
}

/** Kompaniya nomi: /api/company?me=1 (ilovaning o'z manbasi). */
export async function kompaniyaNomi(page, id) {
  // Sahifa ichidagi fetch brauzerning ochiq oqimlari (SSE) tufayli ba'zan osilib qoladi: sessiya cookie si bilan
  // brauzerdan tashqari (APIRequestContext) so'raymiz - manba o'sha /api/company?me=1, tekshiruv xuddi shunday qat'iy.
  try {
    const u = new URL(page.url()).origin + '/api/company?me=1';
    for (let urinish = 0; urinish < 3; urinish++) {
      const r = await page.context().request.get(u, { timeout: 30000 }).catch(() => null);
      if (r?.ok()) {
        const j = await r.json();
        const k = [...(j.context_kompaniyalar || []), ...(j.azoliklar || [])].find((x) => Number(x.kompaniya_id ?? x.id) === Number(id));
        if (k?.nom) return k.nom;
      }
      await new Promise((ok) => setTimeout(ok, 1500));
    }
  } catch { /* quyidagi zaxira yo'l */ }
  return page.evaluate(async (hedef) => {
    for (let urinish = 0; urinish < 4; urinish++) {
      try {
        const r = await fetch('/api/company?me=1', { credentials: 'include', signal: AbortSignal.timeout(20000) });
        if (r.ok) {
          const j = await r.json();
          const k = [...(j.context_kompaniyalar || []), ...(j.azoliklar || [])].find((x) => Number(x.kompaniya_id ?? x.id) === Number(hedef));
          if (k?.nom) return k.nom;
        }
      } catch { /* qayta urinamiz */ }
      await new Promise((ok) => setTimeout(ok, 1500));
    }
    return null;
  }, Number(id));
}

/** Stsenariy kompaniya id si: `kompaniya` yoki `kompaniyaKalit` (yangiTomonKompaniyalar); null = o'tkazib yuborish. */
export const stsenariyKompaniya = (cfg, s) => (s.ochiq ? null : s.kompaniya ?? cfg.yangiTomonKompaniyalar?.[s.kompaniyaKalit] ?? undefined);

/** Faol kompaniya sozlamadagi ruxsat ro'yxatida bo'lmasa - xato (haqiqiy mijoz ma'lumotini suratga olmaslik). */
export async function xavfsizlikTekshir(page, cfg, kutilgan) {
  const f = await faolKompaniya(page);
  const ruxsat = cfg.ruxsatKompaniyalar.map(Number);
  if (!f || f.global || f.id == null) throw new Error("Faol kompaniya aniqlanmadi (global rejim yoki tanlov yo'q). To'xtatildi.");
  if (!ruxsat.includes(Number(f.id))) throw new Error(`XAVFSIZLIK: faol kompaniya id=${f.id} ruxsat ro'yxatida emas (${ruxsat.join(',')}). To'xtatildi.`);
  const nom = await kompaniyaNomi(page, f.id);
  const pref = cfg.nomPrefiks || 'SINOV — ';
  if (!nom || !nom.startsWith(pref)) throw new Error(`XAVFSIZLIK: faol kompaniya (id=${f.id}) nomi "${nom ?? "noma'lum"}" "${pref}" bilan boshlanmaydi. To'xtatildi.`);
  if (kutilgan != null && Number(f.id) !== Number(kutilgan)) throw new Error(`Kompaniya mos emas: kutilgan ${kutilgan}, faol ${f.id}.`);
  return f;
}

/** Ilovaning o'z tanlov holati orqali kompaniyaga o'tish (a'zolik /api/company?me=1 dan tekshiriladi). */
export async function kompaniyagaOt(page, cfg, id) {
  const ruxsat = cfg.ruxsatKompaniyalar.map(Number);
  if (!ruxsat.includes(Number(id))) throw new Error(`Kompaniya ${id} ruxsat ro'yxatida emas.`);
  const f = await faolKompaniya(page);
  if (f && !f.global && Number(f.id) === Number(id)) return xavfsizlikTekshir(page, cfg, id);
  // a'zolik ro'yxati: brauzerdan tashqari (sahifa ichidagi fetch ba'zan osilib qoladi), manba o'sha /api/company?me=1
  let j = null;
  for (let u = 0; u < 3 && !j; u++) {
    const r = await page.context().request.get(new URL(page.url()).origin + '/api/company?me=1', { timeout: 30000 }).catch(() => null);
    if (r?.ok()) j = await r.json().catch(() => null);
    else await new Promise((k) => setTimeout(k, 1500));
  }
  if (!j) throw new Error(`Kompaniya ${id} ga o'tib bo'lmadi: /api/company?me=1 javob bermadi`);
  const ok = await page.evaluate(async ([hedef, j]) => {
    const royxat = [...(j.context_kompaniyalar || []).map((k) => k.kompaniya_id), ...(j.azoliklar || []).map((a) => a.kompaniya_id)];
    if (!royxat.includes(hedef)) return { xato: "a'zo emas" };
    const eski = JSON.parse(localStorage.getItem('t2_kompaniya_kontekst') || 'null');
    const uid = eski?.uid ?? j.foydalanuvchi?.id;
    localStorage.setItem('t2_kompaniya_kontekst', JSON.stringify({ uid, id: hedef, global: false }));
    return { ok: true };
  }, [Number(id), j]);
  if (!ok.ok) throw new Error(`Kompaniya ${id} ga o'tib bo'lmadi: ${ok.xato}`);
  await page.reload({ waitUntil: 'domcontentloaded' });
  await page.waitForTimeout(1500);
  return xavfsizlikTekshir(page, cfg, id);
}

/** Birinchi kirish «Qaysi modullar kerak?» oynasini faqat shu skript brauzerida o'tkazib yuborish (= «Keyinroq»; serverda tanlov o'zgarmaydi). */
export async function modulOynasiniOtkaz(ctx, cfg) {
  await ctx.addInitScript((ids) => { try { for (const id of ids) localStorage.setItem(`fz-modullarim-korildi:${id}`, '1'); } catch { /* */ } }, cfg.ruxsatKompaniyalar.map(Number));
}

export async function yuklanishniKut(page, cfg) {
  try { await page.waitForLoadState('networkidle', { timeout: 8000 }); } catch { /* ba'zi sahifalar oqim ochiq ushlaydi */ }
  try { await page.waitForFunction(() => !/Yuklanmoqda|Загрузка/.test(document.body.innerText), null, { timeout: cfg.kutish.sahifaMs }); } catch { /* davom */ }
  await page.waitForTimeout(cfg.kutish.qoshimchaMs);
  // Kompaniyadagi birinchi kirish oynasi («Qaysi modullar kerak?»): tanlov qilmaymiz, «Keyinroq» (faqat shu brauzer localStorage).
  const keyin = page.getByRole('button', { name: /^Keyinroq/ }).first();
  if (await keyin.isVisible().catch(() => false)) { await keyin.click().catch(() => {}); await page.waitForTimeout(400); }
}

/** Telefon/email va sozlangan selektorlarni blur qiladi (suratga va videoga ta'sir qiladi). */
export async function maskala(page, cfg) {
  const { selektorlar, matnRegex, blurPx } = cfg.maska;
  const css = `${selektorlar.join(',')},.qollanma-maska{filter:blur(${blurPx}px)!important}`;
  await riozilikOynasi(page);
  // /q/a/* qobig'ida kontent iframe ichida: har bir freymga (asosiy sahifa ham) qo'llaymiz
  for (const fr of page.frames()) {
    await fr.addStyleTag({ content: css }).catch(() => {});
    await freymMaskala(fr, matnRegex);
  }
}

/** Egasining huquqiy roziligi oynasi: HECH QACHON bosilmaydi/aylanib o'tilmaydi - skript to'xtaydi. */
export async function riozilikOynasi(page) {
  for (const fr of page.frames()) {
    const bor = await fr.evaluate(() => /Davom etish uchun hujjatlarni qabul qiling/i.test(document.body?.innerText || '')).catch(() => false);
    if (bor) throw new Error("ROZILIK: Egasi rozilikni qabul qilishi kerak (huquqiy rozilik oynasi ochiq). Skript to'xtatildi.");
  }
}

async function freymMaskala(page, matnRegex) {
  await page.evaluate((res) => {
    const rx = res.map((r) => new RegExp(r));
    const yur = () => {
      if (!document.body) return;
      const w = document.createTreeWalker(document.body, NodeFilter.SHOW_TEXT);
      const t = []; while (w.nextNode()) t.push(w.currentNode);
      for (const n of t) {
        const p = n.parentElement;
        if (!p || p.closest('.qollanma-maska,script,style,textarea,input')) continue;
        if (rx.some((r) => r.test(n.nodeValue || ''))) p.classList.add('qollanma-maska');
      }
      for (const i of document.querySelectorAll('input,textarea')) {   // maydon qiymatlari (ism, username)
        if (rx.some((r) => r.test(i.value || ''))) i.classList.add('qollanma-maska');
      }
    };
    yur(); if (!window.__qMaska) window.__qMaska = setInterval(yur, 800);
  }, matnRegex).catch(() => {});
}

export async function qadamlar(page, cfg, royxat = []) {
  for (const q of royxat) {
    try {
      if (q.amal === 'kut') await page.waitForTimeout(q.ms ?? 1000);
      else if (q.amal === 'bos') {   // /q/a/* kontenti iframe ichida: avval iframe, keyin asosiy sahifa
        const ich = page.frameLocator('iframe').first();
        const nishon = q.matn ? ich.getByText(q.matn, { exact: false }).or(page.getByText(q.matn, { exact: false })) : ich.locator(q.selektor).or(page.locator(q.selektor));
        await nishon.first().click({ timeout: q.ixtiyoriy ? 4000 : 20000 });
      }
      else if (q.amal === 'bos-oxirgi') {   // iframe ichidagi matn bo'yicha OXIRGI mos element (daraxt qatori; yuqorida bo'lim kesimi ham shu matnga ega)
        const el = page.frameLocator('iframe').first().getByText(q.matn, { exact: false }).last();
        await el.waitFor({ timeout: 40000 });
        await el.scrollIntoViewIfNeeded({ timeout: 4000 }).catch(() => {});
        await el.click({ timeout: 8000 });
        await page.waitForTimeout(q.ms ?? 2000);
      }
      else if (q.amal === 'kor') {   // elementni ko'rinadigan joyga: block = start|center
        const el = page.frameLocator('iframe').first().getByText(q.matn, { exact: false }).last();
        if (q.blok === 'konteyner') {   // faqat eng yaqin aylanadigan konteynerni suramiz (sahifa joyida qoladi): element konteyner tepasiga
          const n = await page.frameLocator('iframe').first().getByText(q.matn, { exact: false }).evaluateAll((list) => {
            let k = 0;
            for (const e of list) {
              let p = e.parentElement;
              while (p && p !== document.body && p !== document.documentElement && !(p.scrollHeight > p.clientHeight + 20 && /auto|scroll/.test(getComputedStyle(p).overflowY))) p = p.parentElement;
              if (p && p !== document.body && p !== document.documentElement) { p.scrollTop += e.getBoundingClientRect().top - p.getBoundingClientRect().top - 44; k++; }
            }
            return k;
          });
          if (!n) throw new Error('kor: aylanadigan konteynerda «' + q.matn + '» topilmadi');
        } else if (q.blok === 'gildirak') {   // elementni ko'rinishga keltirib, sahifani biroz pastga aylantiramiz (element asboblar panelidan pastda qoladi)
          await el.scrollIntoViewIfNeeded({ timeout: 4000 });
          await page.mouse.move(700, 500); await page.mouse.wheel(0, q.piksel ?? 150);
        } else await el.evaluate((e, blok) => e.scrollIntoView({ block: blok }), q.blok ?? 'center', { timeout: 4000 });
        await page.waitForTimeout(q.ms ?? 1500);
      }
      else if (q.amal === 'yoz') await page.locator(q.selektor).first().fill(q.qiymat, { timeout: 4000 });
      else if (q.amal === 'aylantir') await page.mouse.wheel(0, q.piksel ?? 400);
      else if (q.amal === 'tanla') {
        if (/[?&]obyekt=\d+|\/holat\/\d+/.test(page.url())) continue;   // obyekt URL orqali aniq berilgan: boshqasiga almashtirmaymiz
        const s = page.locator(q.selektor).first();
        const v = await s.locator('option').evaluateAll((o) => o.map((x) => x.value).filter(Boolean));
        if (v.length) await s.selectOption(v[Math.min((q.indeks ?? 1) - 1, v.length - 1)], { timeout: 4000 });
      } else if (q.amal === 'birinchi-obyekt') await page.locator('main a, [role=listitem], [data-testid*="obyekt"]').first().click({ timeout: 4000 });
      else if (q.amal === 'fayl') {
        const yol = process.env[q.env];
        if (!yol) throw new Error(`${q.env} berilmagan`);
        await page.locator(q.selektor).first().setInputFiles(yol, { timeout: 4000 });
      }
      await yuklanishniKut(page, cfg);
    } catch (e) {
      if (!q.ixtiyoriy) throw e;
      console.warn(`   ! ixtiyoriy qadam bajarilmadi (${q.amal} ${q.matn || q.selektor || ''}): ${String(e.message).split('\n')[0]}`);
    }
  }
}
