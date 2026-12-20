import { test, expect, type Page } from '@playwright/test';
import { mkdirSync } from 'node:fs';
import { mockBffOrnat } from '../pto/mock-bff';
import { ptoSozlama } from '../pto/handlers';
import { katalogniUlash } from './katalog-fixture';

/**
 * SMETA STUDIO: tezkor kiritish, nusxalash/qo'yish, nomli hajmlar (e2e, soxta BFF + kichik sintetik katalog).
 * Skrinshotlar: STUDIO_EKRAN=<papka> berilsa shu papkaga yoziladi (1280 qorong'i/yorug', 390).
 */
const EKRAN = process.env.STUDIO_EKRAN;
const rasm = async (page: Page, nom: string) => { if (EKRAN) { mkdirSync(EKRAN, { recursive: true }); await page.screenshot({ path: `${EKRAN}/${nom}.png`, fullPage: true }); } };

const tezkor = (page: Page) => page.getByLabel('Tezkor kiritish', { exact: true });
const qatorlar = (page: Page) => page.locator('input[data-work-quantity]');

async function ochish(page: Page, mavzu: 'firuza' | 'ganch' = 'firuza') {
  const sozlama = ptoSozlama();
  sozlama.yol = { ...sozlama.yol, '/api/agent-ish': () => ({ ok: true, katalog: [], agentlar: [], tanlovlar: [], model_erkin: true }) };
  const h = await mockBffOrnat(page, sozlama);
  await katalogniUlash(page);
  // Toza boshlash faqat bir marta (qayta yuklashda qoralama yo‘qolmasin); mavzu har safar.
  await page.addInitScript((m) => { try { if (!sessionStorage.getItem('e2e-init')) { localStorage.clear(); sessionStorage.setItem('e2e-init', '1'); } localStorage.setItem('fz-mavzu', m); } catch { /* */ } }, mavzu);
  await page.goto('/admin/smeta-studio');
  await page.getByRole('dialog').getByRole('button', { name: 'Keyinroq' }).click({ timeout: 3000 }).catch(() => undefined);
  await expect(tezkor(page)).toBeEnabled({ timeout: 20_000 });
  return h;
}

test.use({ viewport: { width: 1280, height: 800 }, permissions: ['clipboard-read', 'clipboard-write'] });

test('tezkor kiritish: shifr bilan, so‘z bilan, hajm va Enter qaytishi', async ({ page }) => {
  test.setTimeout(90_000);
  const xatolar: string[] = [];
  page.on('pageerror', (e) => xatolar.push(e.message));
  await ochish(page);

  await test.step('aniq shifr (lotin E = kirill Е) + Enter darrov qo‘shadi, kursor hajmda', async () => {
    await tezkor(page).fill('e8-1-1');
    await tezkor(page).press('Enter');
    await expect.poll(() => qatorlar(page).count()).toBe(1);
    await expect(qatorlar(page).first()).toBeFocused();
    await qatorlar(page).first().fill('2*3');
    await qatorlar(page).first().press('Enter');
    await expect(tezkor(page)).toBeFocused();
    await expect(qatorlar(page).first()).toHaveValue('6');
  });

  await test.step('so‘z bilan: takliflar, o‘q + Enter', async () => {
    await tezkor(page).fill('armirovan');
    // Lotincha yozilgan so‘z kirillcha nomni topadi (qidiruv kaliti).
    await expect.poll(() => page.getByRole('option').count()).toBeGreaterThan(0);
    await tezkor(page).press('ArrowDown');
    await tezkor(page).press('Enter');
    await expect.poll(() => qatorlar(page).count()).toBe(2);
    await expect(qatorlar(page).nth(1)).toBeFocused();
    await qatorlar(page).nth(1).fill('1,5+0,5');
    await qatorlar(page).nth(1).press('Enter');
    await expect(qatorlar(page).nth(1)).toHaveValue('2');
    await expect(tezkor(page)).toBeFocused();
  });

  await test.step('Alt+N istalgan joydan maydonga o‘tkazadi', async () => {
    await qatorlar(page).first().focus();
    await page.keyboard.press('Alt+n');
    await expect(tezkor(page)).toBeFocused();
  });
  await rasm(page, 'tezkor-1280');
  expect(xatolar).toEqual([]);
});

test('nusxalash / qo‘yish bitta bekor qilish bilan; Ctrl+C inputda buzilmaydi', async ({ page }) => {
  test.setTimeout(90_000);
  await ochish(page);
  await tezkor(page).fill('e8-1-1'); await tezkor(page).press('Enter');
  await expect.poll(() => qatorlar(page).count()).toBe(1);
  await qatorlar(page).first().fill('4'); await qatorlar(page).first().press('Enter');

  const belgi = page.getByRole('checkbox', { name: /Tanlash: /i }).first();
  await belgi.check();
  await belgi.focus();
  await page.keyboard.press('Control+c');
  await page.keyboard.press('Control+v');
  await expect.poll(() => qatorlar(page).count()).toBe(2);
  await expect(qatorlar(page).nth(1)).toHaveValue('4');
  await expect(page.getByRole('status').filter({ hasText: 'qo‘yildi' })).toBeVisible();
  // Bekor qilish: bitta qadam, qo'yilgan qator ketadi.
  await page.locator('body').click({ position: { x: 5, y: 5 } });
  await page.keyboard.press('Control+z');
  await expect.poll(() => qatorlar(page).count()).toBe(1);
  await rasm(page, 'nusxa-1280');
});

test('nomli hajmlar: formula, qayta hisoblash, aylanma xatosi, nomni o‘zgartirish', async ({ page }) => {
  test.setTimeout(90_000);
  await ochish(page);
  await tezkor(page).fill('e8-1-1'); await tezkor(page).press('Enter');
  await expect.poll(() => qatorlar(page).count()).toBe(1);
  await qatorlar(page).first().press('Enter');

  await tezkor(page).press('Escape'); // takliflar ro‘yxati panelni yopib turmasin
  await page.getByText('Nomli hajmlar').first().click();
  await page.getByRole('button', { name: 'Nom qo‘shish' }).click();
  await page.getByLabel('Nom', { exact: true }).last().fill('Ф1');
  await page.getByLabel('Formula', { exact: true }).last().fill('12*0,6');
  await page.getByLabel('Formula', { exact: true }).last().press('Enter');
  await expect(page.getByLabel('Natija').first()).toHaveText('= 7.2');

  const katak = qatorlar(page).first();
  await katak.fill('Ф1*2'); await katak.press('Enter');
  await expect(katak).toHaveValue('14.4');
  await katak.blur();
  await katak.focus();
  await expect(katak).toHaveValue('Ф1*2');
  await page.getByLabel('Formula', { exact: true }).first().fill('10');
  await page.getByLabel('Formula', { exact: true }).first().press('Enter');
  await expect(katak).toHaveValue('20');

  // Aylanma: aniq xabar, hujjat o'zgarmaydi.
  await page.getByRole('button', { name: 'Nom qo‘shish' }).click();
  await page.getByLabel('Nom', { exact: true }).last().fill('Ф2');
  await page.getByLabel('Formula', { exact: true }).last().fill('Ф1');
  await page.getByLabel('Formula', { exact: true }).last().press('Enter');
  await page.getByLabel('Formula', { exact: true }).first().fill('Ф2');
  await page.getByLabel('Formula', { exact: true }).first().press('Enter');
  await expect(page.getByRole('alert').filter({ hasText: 'aylanma' })).toBeVisible();
  await expect(katak).toHaveValue('20');

  // Nomni o'zgartirish: havolalar ham ko'chadi.
  await page.getByLabel('Formula', { exact: true }).first().fill('10');
  await page.getByLabel('Nom', { exact: true }).first().fill('Uzunlik');
  await page.getByLabel('Nom', { exact: true }).first().press('Tab');
  await katak.focus();
  await expect(katak).toHaveValue('Uzunlik*2');
  await rasm(page, 'hajmlar-1280');
});

for (const [nom, rang] of [['qorongi', 'dark'], ['yorug', 'light']] as const) {
  test(`ko‘rinish ${nom}: 1280 va 390`, async ({ page }) => {
    test.setTimeout(90_000);
    await ochish(page, rang === 'light' ? 'ganch' : 'firuza');
    await tezkor(page).fill('e8-1');
    await expect.poll(() => page.getByRole('option').count()).toBeGreaterThan(0);
    await rasm(page, `takliflar-${nom}-1280`);
    await tezkor(page).press('Escape');
    await tezkor(page).fill('e8-1-1'); await tezkor(page).press('Enter');
    await expect.poll(() => qatorlar(page).count()).toBe(1);
    await rasm(page, `qator-${nom}-1280`);
    await page.setViewportSize({ width: 390, height: 844 });
    await tezkor(page).fill('e8-1');
    await expect.poll(() => page.getByRole('option').count()).toBeGreaterThan(0);
    await rasm(page, `takliflar-${nom}-390`);
    await tezkor(page).press('Escape');
    await rasm(page, `qator-${nom}-390`);
  });
}
