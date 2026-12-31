import { test, expect, type Page } from '@playwright/test';
import { mkdirSync } from 'node:fs';
import { mockBffOrnat } from '../pto/mock-bff';
import { ptoSozlama } from '../pto/handlers';
import { katalogniUlash } from './katalog-fixture';
import { royxatFayli, royxatKatalogi } from './royxat-fixture';

/**
 * ISHLAR RO'YXATI → SMETA, AI'siz: o'ylab topilgan Excel fayl → normalar → foydalanuvchi qarori → bitta bekor qilinadigan qo'shish.
 * Skrinshotlar: STUDIO_EKRAN=<papka> berilsa shu papkaga yoziladi.
 */
const EKRAN = process.env.STUDIO_EKRAN;
const rasm = async (page: Page, nom: string) => { if (EKRAN) { mkdirSync(EKRAN, { recursive: true }); await page.screenshot({ path: `${EKRAN}/royxat-${nom}.png` }); } };
const ishlar = (page: Page) => page.locator('input[data-work-quantity]');

async function ochish(page: Page) {
  const sozlama = ptoSozlama();
  sozlama.yol = { ...sozlama.yol, '/api/agent-ish': () => ({ ok: true, katalog: [], agentlar: [], tanlovlar: [], model_erkin: true }), '/api/smeta-ai': () => ({ ok: true }) };
  const h = await mockBffOrnat(page, sozlama);
  await katalogniUlash(page, royxatKatalogi());
  await page.addInitScript(() => { try { if (!sessionStorage.getItem('e2e-init')) { localStorage.clear(); sessionStorage.setItem('e2e-init', '1'); } localStorage.setItem('fz-mavzu', 'ganch'); } catch { /* */ } });
  await page.goto('/admin/smeta-studio');
  await page.getByRole('dialog').getByRole('button', { name: 'Keyinroq' }).click({ timeout: 3000 }).catch(() => undefined);
  await expect(page.getByLabel('Tezkor kiritish', { exact: true })).toBeEnabled({ timeout: 20_000 });
  return h;
}

test.use({ viewport: { width: 1280, height: 860 } });

test('Excel ro‘yxatidan smeta qoralamasigacha, pullik modelga murojaatsiz', async ({ page }) => {
  test.setTimeout(90_000);
  const xatolar: string[] = [];
  page.on('pageerror', (e) => xatolar.push(e.message));
  const h = await ochish(page);
  const oyna = page.getByRole('dialog', { name: 'Ishlar ro‘yxatini smetaga aylantirish' });
  const qator = (nom: string) => oyna.locator('.studio-royxat__qator').filter({ hasText: nom });

  await test.step('fayl tanlanadi, har satrga norma taklif qilinadi', async () => {
    await page.getByRole('button', { name: 'Ishlar ro‘yxatini yuklash' }).first().click();
    await expect(oyna).toBeVisible();
    await rasm(page, '1-ochilish');
    await oyna.getByLabel('Ishlar ro‘yxati fayli').setInputFiles(royxatFayli());
    await expect(oyna.locator('.studio-royxat__qator')).toHaveCount(8, { timeout: 20_000 });
    await expect(oyna.getByRole('button', { name: /^Tayyor 3$/ })).toBeVisible();
    await expect(oyna.getByRole('button', { name: /^Tasdiq kerak 5$/ })).toBeVisible();
    await rasm(page, '2-normalar');
    // Hajmlar bir marta, asl yozuvi yonida solishtiriladi: usiz hech narsa smetaga o‘tmaydi.
    await expect(oyna.getByRole('button', { name: 'Smetaga qo‘shish (0)' })).toBeDisabled();
    await expect(oyna.getByRole('region', { name: 'Birga hal qilinadigan savollar' })).toBeVisible();
    await oyna.getByRole('button', { name: /^Hamma hajm to‘g‘ri o‘qilgan/ }).click();
    await expect(oyna.getByRole('button', { name: 'Smetaga qo‘shish (3)' })).toBeEnabled();
  });

  await test.step('100 m2 dagi hajm va qalinlik qo‘shimchasi to‘g‘ri hisoblanadi', async () => {
    await expect(qator('Окраска стен').locator('.studio-royxat__natija')).toHaveText('= 640 м2');
    await expect(qator('Стяжка цементная').locator('.studio-royxat__qoshimcha')).toContainText('× 6');
    await qator('Стяжка цементная').scrollIntoViewIfNeeded();
    await rasm(page, '3-qalinlik');
  });

  await test.step('ball yuqori bo‘lsa ham boshqa ishning normasi o‘zi o‘tib ketmaydi', async () => {
    const v = qator('Установка вентиляторов осевых');
    await expect(v).toHaveAttribute('data-holat', 'TASDIQ');
    await expect(v).toContainText('Ro‘yxatda «осевой», normada «радиальный»');
    await v.scrollIntoViewIfNeeded();
    await rasm(page, '4-shubha');
    await v.getByRole('checkbox').uncheck();
  });

  await test.step('foydalanuvchi qaror qiladi: uchtasini tasdiqlaydi, birida boshqa qatorni tanlaydi', async () => {
    await qator('Стяжка цементная').getByRole('button', { name: /^Ha, to‘g‘ri/ }).click();
    await qator('Полга кафель').getByRole('button', { name: /^Ha, to‘g‘ri/ }).click();
    await qator('Devorlarni suvoq').getByRole('button', { name: /^Ha, to‘g‘ri/ }).click();
    const tuproq = qator('Разработка грунта').getByRole('combobox', { name: /^Normativ ish/ });
    await tuproq.selectOption({ index: await tuproq.locator('option').evaluateAll(l => l.findIndex(o => /ГРУНТОВ 1/.test(o.textContent ?? ''))) });
    await expect(oyna.getByRole('button', { name: /^Tayyor 7$/ })).toBeVisible();
    await rasm(page, '5-tayyor');
  });

  await test.step('bitta buyruq bilan smetaga tushadi va bitta bekor qilish hammasini qaytaradi', async () => {
    await oyna.getByRole('button', { name: 'Smetaga qo‘shish (7)' }).click();
    await expect(oyna.getByText(/^7 ta ish smetaga qo‘shildi/)).toBeVisible();
    await rasm(page, '6-qoshildi');
    await oyna.getByRole('button', { name: 'Yopish' }).click();
    await expect.poll(() => ishlar(page).count()).toBe(8); // 7 ish + styajkaning qalinlik qo'shimchasi
    await rasm(page, '7-smeta');
    await page.locator('body').click({ position: { x: 5, y: 5 } });
    await page.keyboard.press('Control+z');
    await expect.poll(() => ishlar(page).count()).toBe(0);
  });

  // /api/smeta-ai ning shu amallari faqat bazani o'qiydi yoki yozadi (functions/api/smeta-ai.ts); qolgan hammasi model chaqiradi deb hisoblanadi.
  const MODELSIZ = new Set(['tajriba_yoz', 'xotira', 'xotira_yoz']);
  const model = h.log.filter(x => x.method === 'POST' && /^\/api\/(?:smeta-ai|ai-|loyiha-ai|foto-ai|smeta-narx-agent|agent-ish)/.test(x.yol) && !(x.yol === '/api/smeta-ai' && MODELSIZ.has(String(x.tana?.amal))));
  expect(model).toEqual([]);
  expect(xatolar).toEqual([]);
});

test('telefonda (390 px) ro‘yxat oynasi yon tomonga chiqib ketmaydi', async ({ page }) => {
  test.setTimeout(90_000);
  await page.setViewportSize({ width: 390, height: 844 });
  await ochish(page);
  await page.getByRole('button', { name: 'Ishlar ro‘yxatini yuklash' }).first().click();
  const oyna = page.getByRole('dialog', { name: 'Ishlar ro‘yxatini smetaga aylantirish' });
  await oyna.getByLabel('Ishlar ro‘yxati fayli').setInputFiles(royxatFayli());
  await expect(oyna.locator('.studio-royxat__qator')).toHaveCount(8, { timeout: 20_000 });
  expect(await oyna.evaluate((d) => [d, ...d.querySelectorAll('.studio-royxat__qator, .studio-royxat__karta, .studio-royxat__qator select, .studio-royxat__qator input')].every((x) => { const r = x.getBoundingClientRect(); return r.width === 0 || (r.left >= -1 && r.right <= window.innerWidth + 1); }))).toBe(true);
  await rasm(page, '8-telefon');
});
