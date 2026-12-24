import { test, expect, type Page } from '@playwright/test';
import { mockBffOrnat, KOMPANIYA_ID, OBYEKT_ID, type Qator } from './mock-bff';
import { ptoSozlama } from './handlers';
import { daraxt, holat } from './fixtures';

/**
 * Fakt sahifasi joylashuvi (#1270 regressiyasi): katta obyektda, «Tasdiqlash kutilmoqda» va manba kartasi turganda ham
 * jadval birinchi ekranda ko'rinishi, ekranning kamida 45% ini olishi va oxirgi qatorgacha aylanishi shart.
 * jsdom o'lcham hisoblamaydi, shuning uchun haqiqiy brauzerda o'lchanadi. Ma'lumot sintetik.
 */
function katta() {
  const s = ptoSozlama();
  const d: Qator[] = []; const h: Qator[] = []; let id = 1000; let tartib = 0;
  const qosh = (x: Partial<Qator>) => {
    const q = { ...daraxt[0], kat: null, birlik: null, hajm: null, narx: null, summa: null, ...x, id: ++id, tartib: ++tartib } as Qator;
    d.push(q);
    h.push({ ...holat[0], id, qator_id: id, tur: q.tur, kod: q.kod, nom: q.nom, birlik: q.birlik, kat: q.kat, smeta_hajm: q.hajm, smeta_summa: q.summa, smeta_narx: q.narx, qoldiq_hajm: q.hajm, qoldiq_summa: q.summa } as Qator);
    return id;
  };
  for (let r = 1; r <= 6; r++) {
    const rz = qosh({ ota_id: null, daraja: 0, tur: 'rz', kod: `RZ-${r}`, nom: `Sinov bo'limi ${r}`, summa: 5_000_000 });
    for (let i = 1; i <= 5; i++) {
      const bl = qosh({ ota_id: rz, daraja: 1, tur: 'bl', kod: `E-${r}0${i}`, nom: `Sinov ishi ${r}.${i}`, birlik: 'm3', hajm: 100, narx: 10_000, summa: 1_000_000 });
      for (let k = 1; k <= 3; k++) qosh({ ota_id: bl, daraja: 2, tur: 'mat', kat: 'МАТ', kod: `M-${r}${i}${k}`, nom: `Sinov materiali ${r}.${i}.${k}`, birlik: 'm3', hajm: 10, narx: 3000, summa: 30_000, norma: 0.1 });
    }
  }
  s.jadvallar.t2_daraxt = d; s.jadvallar.t2_qator_holat = h;
  s.jadvallar.t2_usta_fakt_qoralama = [1, 2, 3, 4, 5].map((n) => ({ id: n, obyekt_id: OBYEKT_ID, kompaniya_id: KOMPANIYA_ID, qator_id: 1003, hajm: n, sana: '2026-12-24', yozgan_actor_id: 1, holat: 'qoralama', created_at: '2026-12-24T08:00:00Z', izoh: null, foto_hujjat_id: null }));
  s.yol = { ...s.yol, '/api/fakt-manba': (_tana, url) => url.searchParams.get('bolim') === 'ulush'
    ? { ok: true, jami: 40, olchov: 10, kelishilgan: 5, jurnal: 0, import: 0, nomalum: 25, olchanmagan: 30, olchanmagan_foiz: 75, tasdiqsiz: 3 }
    : { ok: true, qatorlar: [] } };
  return s;
}

/** Jadvalning ekranda ko'rinayotgan balandligi, ekranga nisbatan. */
const ulush = (page: Page) => page.getByTestId('fakt-jadval').evaluate((el) => {
  const r = el.getBoundingClientRect();
  return Math.max(0, Math.min(r.bottom, innerHeight) - Math.max(r.top, 0)) / innerHeight;
});

for (const [yol, en, boy] of [['/admin/fakt', 1280, 750], ['/q/a/fakt', 1280, 750], ['/q/a/fakt', 1568, 650]] as const) {
  test(`fakt jadvali ko‘rinadi va aylanadi: ${yol} ${en}x${boy}`, async ({ page }) => {
    await page.setViewportSize({ width: en, height: boy });
    await mockBffOrnat(page, katta());
    await page.goto(`${yol}?obyekt=${OBYEKT_ID}`);
    await page.getByRole('dialog').getByRole('button', { name: 'Keyinroq' }).click({ timeout: 4000 }).catch(() => undefined);
    await expect(page.getByTestId('fakt-manba-panel')).toBeVisible();
    await expect(page.getByTestId('usta-tasdiq-kutilmoqda')).toBeVisible();
    // Hech narsa bosmasdan: birinchi ish qatori ekranda.
    await expect(page.getByText('Sinov ishi 1.1', { exact: true })).toBeInViewport();
    expect(await ulush(page)).toBeGreaterThan(boy >= 750 ? 0.45 : 0.4);
    // G'ildirak bilan jadval ustida: bo'limning oxirgi qatorigacha yetib boriladi.
    const oxirgi = page.getByText('Sinov materiali 1.5.3', { exact: true });
    await expect(async () => {
      const r = (await page.getByTestId('fakt-jadval').boundingBox())!;
      await page.mouse.move(r.x + 200, Math.max(5, Math.min(boy - 90, r.y + r.height / 2)));
      await page.mouse.wheel(0, 500);
      await expect(oxirgi).toBeInViewport({ timeout: 300 });
    }).toPass({ timeout: 15_000 });
  });
}

test('paket sekin yoki 502: jim kulrang quti emas — soniya, sabab, «Qayta urinish» va o‘zi qayta urinish', async ({ page }) => {
  test.setTimeout(75_000);
  await page.setViewportSize({ width: 1280, height: 750 });
  await mockBffOrnat(page, katta());
  let yiqil = true;
  // Paket ham, zaxira (sahifalab) o'qish ham avval yiqiladi: 16 soniya (paket manzildan OLDINDAN so‘raladi, sahifa uni keyinroq kutadi) kutib 502.
  await page.route((u) => u.pathname === '/api/obyekt-paket' || u.pathname === '/api/sb', async (r) => {
    const daraxtSorovi = r.request().url().includes('obyekt-paket') || /"jadval":"t2_(daraxt|qator_holat)"/.test(r.request().postData() ?? '');
    if (!daraxtSorovi || !yiqil) return r.fallback();
    if (r.request().url().includes('obyekt-paket')) await new Promise((f) => setTimeout(f, 16000));
    await r.fulfill({ status: 502, contentType: 'application/json', body: JSON.stringify({ ok: false, error: 'Server band (sinov 502).' }) });
  });
  await page.goto(`/q/a/fakt?obyekt=${OBYEKT_ID}`);
  await page.getByRole('dialog').getByRole('button', { name: 'Keyinroq' }).click({ timeout: 2000 }).catch(() => undefined);
  const holati = page.getByTestId('yuklanish-holati');
  await expect(holati).toContainText('Yuklanmoqda…');
  await expect(page.getByRole('group', { name: 'Fakt ko‘rinishi' })).toHaveCount(0);
  await expect(page.getByTestId('fakt-manba-panel')).toHaveCount(0);
  await expect(holati).toContainText('Odatdagidan uzoq', { timeout: 14_000 });
  await expect(page.getByText('Smeta qatorlari yuklanmadi.')).toBeVisible({ timeout: 15_000 });
  await expect(page.getByRole('button', { name: 'Qayta urinish' })).toBeVisible();
  yiqil = false; // tugma bosilmaydi: o'zi qayta urinadi
  await expect(page.getByText('Sinov ishi 1.1', { exact: true })).toBeInViewport({ timeout: 15_000 });
});