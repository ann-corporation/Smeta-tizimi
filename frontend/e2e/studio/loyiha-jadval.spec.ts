import { test, expect } from '@playwright/test';
import { mkdirSync } from 'node:fs';
import { mockBffOrnat } from '../pto/mock-bff';
import { ptoSozlama } from '../pto/handlers';
import { katalogniUlash } from './katalog-fixture';
import { pardozDxf, pardozPdf } from './loyiha-fixture';
import { royxatKatalogi } from './royxat-fixture';

/** LOYIHA JADVALI → ISHLAR: chiziqli pardoz vedomosti haqiqiy brauzerda (pdf.js bilan) va DXF dan o'qiladi, noaniq maydon so'raladi. */
const EKRAN = process.env.STUDIO_EKRAN;
test.use({ viewport: { width: 1280, height: 860 } });

for (const fayl of [pardozPdf(), pardozDxf()]) test(`${fayl.name.split('.').at(-1)!.toUpperCase()} pardoz vedomosti ishlarga aylanadi`, async ({ page }) => {
  test.setTimeout(90_000);
  const sozlama = ptoSozlama();
  sozlama.yol = { ...sozlama.yol, '/api/agent-ish': () => ({ ok: true, katalog: [], agentlar: [], tanlovlar: [], model_erkin: true }), '/api/smeta-ai': () => ({ ok: true }) };
  await mockBffOrnat(page, sozlama);
  await katalogniUlash(page, royxatKatalogi());
  await page.addInitScript(() => { try { localStorage.setItem('fz-mavzu', 'ganch'); } catch { /* */ } });
  await page.goto('/admin/smeta-studio');
  await page.getByRole('dialog').getByRole('button', { name: 'Keyinroq' }).click({ timeout: 3000 }).catch(() => undefined);
  await expect(page.getByLabel('Tezkor kiritish', { exact: true })).toBeEnabled({ timeout: 20_000 });
  await page.getByRole('button', { name: 'Ishlar ro‘yxatini yuklash' }).first().click();
  const oyna = page.getByRole('dialog', { name: 'Ishlar ro‘yxatini smetaga aylantirish' }), qator = (nom: string | RegExp) => oyna.locator('.studio-royxat__qator').filter({ hasText: nom });
  await oyna.getByLabel('Ishlar ro‘yxati fayli').setInputFiles(fayl);
  await expect(oyna.locator('.studio-royxat__qator')).toHaveCount(3, { timeout: 30_000 });
  // Ikki xonaning bir xil pardozi qo'shiladi, rangi alohida ish bo'lmaydi.
  await expect(qator('Штукатурка улучшенная').locator('.studio-royxat__natija')).toHaveText('= 65,2 м2');
  await expect(qator('цвет белый').locator('.studio-royxat__natija')).toHaveText('= 120,5 м2');
  // Bir katakdagi ikki maydon tanlanmaydi.
  await expect(oyna.getByText(/qaysi biri shu ishga tegishli/).first()).toBeVisible();
  if (EKRAN) { mkdirSync(EKRAN, { recursive: true }); await page.screenshot({ path: `${EKRAN}/loyiha-${fayl.name.split('.').at(-1)}.png` }); }
});
