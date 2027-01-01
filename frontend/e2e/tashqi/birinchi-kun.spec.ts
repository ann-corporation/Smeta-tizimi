/**
 * TASHQI TOMONNING BIRINCHI KUNI, 390 px: buyurtmachi, texnadzor, davlat nazorati, bank va investor Bosh sahifada o'z ishini ko'radi.
 * 2027-01-01 yurishida topilganlar shu yerda qo'riqlanadi: bankda «Buyurtmachi kabineti», ro'yxat ostida sababsiz «Hech narsa topilmadi»,
 * maydon sahifasida ruxsat xatolari, xom sana, ulashilgan obyekt bor joyda «obyekt yo'q».
 */
import type { Page } from '@playwright/test';
import { expect, test, kir, norm, type Kuzatuv } from '../rollar/yordam';

type Rol = [nom: string, komp: 'B' | 'T' | 'K', rol: string];
const RAHBARLAR: [...Rol, ikkiIsh: string[], siz: string][] = [
  ['buyurtmachi rahbari', 'B', 'boss', ['Aktlar', 'To‘lovlar'], 'Buyurtmachi'],
  ['texnadzor rahbari', 'T', 'boss', ['Tekshiruvlar', 'Predpisaniyalar'], 'Texnik nazorat'],
  ['davlat nazorati', 'B', 'inspeksiya', ['Tekshiruvlar', 'Predpisaniyalar'], 'Inspeksiya'],
  ['bank', 'B', 'bank', ['Sizga ochilgan obyektlar', 'Savol va murojaatlar'], 'Bank'],
  ['investor', 'B', 'investor', ['Sizga ochilgan obyektlar', 'Savol va murojaatlar'], 'Investor'],
];

async function bosh(page: Page, k: Kuzatuv, komp: 'B' | 'T' | 'K', rol: string) {
  await kir(k, komp, rol); await expect(page).toHaveURL(/\/q\/bosh/, { timeout: 30_000 });
  await expect(page.getByTestId('bosh-kutilmoqda')).toBeVisible(); await k.tin();
}
/** Ekrandan chiqqan joy yo'q, sahifa yiqilmagan, server 5xx bermagan. */
async function toza(page: Page, k: Kuzatuv) {
  await k.tin(); const o = await page.evaluate(() => [document.documentElement.scrollWidth, document.documentElement.clientWidth]);
  expect.soft(o[0], 'sahifa ekrandan chiqmaydi').toBeLessThanOrEqual(o[1] + 1); expect(k.xato).toEqual([]); expect(k.besh()).toEqual([]);
}

for (const [nom, komp, rol, ikkiIsh, siz] of RAHBARLAR) test(`${nom}: Bosh'da o'z ishi birinchi`, async ({ page, k }) => {
  await bosh(page, k, komp, rol);
  const obyekt = page.getByTestId('ulashilgan-royxat').first(); await expect(obyekt).toContainText('Sinov obyekt'); await expect(obyekt).toContainText(`Siz: ${siz}`);
  await expect(page.getByTestId('bosh-rol-ishi')).toHaveText(ikkiIsh.join('')); // «Rahbar paneli» va «Moliya» emas: o'z obyekti yo'q
  const t = norm(await page.locator('main').innerText()); expect(t).not.toContain('Hech narsa topilmadi'); if (rol === 'bank' || rol === 'investor') expect(t).not.toContain('Buyurtmachi kabineti');
  await toza(page, k);
  await page.getByTestId('bosh-rol-ishi').getByRole('link').first().or(page.getByTestId('bosh-rol-ishi').getByRole('button').first()).first().click();
  await expect(page).toHaveURL(/\/q\/a\//); await toza(page, k); expect(k.rad()).toEqual([]);
});

test('bank: kabinet o‘z nomi bilan, summalar faqat ochilganlari', async ({ page, k }) => {
  await kir(k, 'B', 'bank', '/q/a/zakazchik');
  await expect(page.getByRole('button', { name: 'Orqaga' }).locator('..')).toContainText('Sizga ochilgan obyektlar');
  const m = page.locator('main'); await expect(m).toContainText('Bank va investor ko‘rinishi'); await expect(m).toContainText('Rahbar ochmagan'); await toza(page, k); expect(k.rad()).toEqual([]);
});

test('bank obyektni bossa: sahifa yiqilmaydi, faqat ko‘riladigan karta, qaror tugmalari yo‘q', async ({ page, k }) => {
  await kir(k, 'B', 'bank', '/q/bosh?o=2'); const o = page.getByTestId('tomon-korinishi'); await expect(o.getByTestId('moliyachi-obyekt-2')).toContainText('Sinov obyekt');
  await expect(page.getByTestId('tomon-amallar')).toHaveCount(0); await toza(page, k); expect(k.rad()).toEqual([]);
});

test('nazoratchi eski «Brigada hisoboti» havolasini ochsa: «0 ta ishchi» emas, obyekt sahifasiga yo‘l', async ({ page, k }) => {
  await kir(k, 'T', 'boss', '/q/a/maydon?tab=brigada'); await expect(page.getByTestId('maydon-ulashilgan')).toBeVisible(); await expect(page.getByTestId('maydon-tab-brigada')).toHaveCount(0); await toza(page, k);
});

for (const [nom, komp, rol] of [['texnadzor rahbari', 'T', 'boss'], ['davlat nazorati', 'B', 'inspeksiya']] as Rol[]) test(`${nom}: Qurilish maydonida ruxsat xatosi yo'q, nima qilishi aytiladi`, async ({ page, k }) => {
  await kir(k, komp, rol, '/q/a/maydon'); const u = page.getByTestId('maydon-ulashilgan'); await expect(u).toBeVisible(); await toza(page, k); expect(k.rad()).toEqual([]);
  await expect(page.locator('main')).not.toContainText('ruxsatingiz yo‘q');
  await u.getByRole('link', { name: 'Yangi tekshiruv' }).click(); await expect(page.locator('main')).toContainText('Qayerda va nima'); await expect(page.locator('main')).toContainText('Sinov obyekt');
});

test('davlat nazorati AOSR sahifasida qaror so‘ralmaydi', async ({ page, k }) => {
  await kir(k, 'B', 'inspeksiya', '/q/a/aosr'); await expect(page.getByTestId('aosr-ulashilgan')).toContainText('qabul qilmaydi yoki rad etmaydi'); await toza(page, k);
});

test('buyurtmachi: Kutilmoqda sanasi o‘qiladi, topshiriq «Yuklash» deb atalmaydi', async ({ page, k }) => {
  await kir(k, 'B', 'boss', '/q/bosh?k=1'); const karta = page.getByTestId('kutilmoqda-karta').filter({ hasText: 'Beton markasini tasdiqlash' });
  await expect(karta).toContainText('Topshiriq'); await expect(karta).toContainText(/Muddat: \d\d\.\d\d\.20\d\d/); await toza(page, k);
});

test('Tarmoq: ulashilgan obyekt bor, «obyekt yo‘q» yozilmaydi', async ({ page, k }) => {
  await kir(k, 'B', 'boss', '/q/tarmoq'); const s = page.getByTestId('tarmoq-obyektlar'); await expect(s).toContainText('Sinov obyekt'); await expect(s).not.toContainText('Siz bog‘langan obyekt yo‘q'); await toza(page, k);
});

test('pudratchining o‘z inspektoriga Buyurtmachi kabineti taklif qilinmaydi', async ({ page, k }) => {
  await bosh(page, k, 'K', 'inspektor'); await expect(page.locator('main')).not.toContainText('Buyurtmachi kabineti'); await toza(page, k);
});
