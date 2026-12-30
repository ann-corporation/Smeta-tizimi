/** ROL YO'LLARI boshidan oxirigacha brauzerda: prorab -> PTO (fakt), PTO -> buyurtmachi (F-2 qabuli), usta (bugungi ishlar). */
import type { Page } from '@playwright/test';
import { test, expect, kir, sog, matn, pulsiz, type Sahna } from './yordam';

/** Qatorning bazadagi fakti (shu rolning o'z o'qishi bilan). */
async function fakt(page: Page, S: Sahna, qator: number): Promise<number> {
  const r = await page.request.post('/api/sb', { data: { jadval: 't2_qator_holat', filtr: `obyekt_id=eq.${S.o}&qator_id=eq.${qator}`, kompaniya_id: S.K.id, limit: 1 } });
  const j = await r.json() as { qatorlar?: { fakt_hajm: number | null }[] }; expect(r.ok(), JSON.stringify(j).slice(0, 300)).toBe(true);
  return Number(j.qatorlar?.[0]?.fakt_hajm);
}
const son = (n: number) => String(n).replace('.', ',');

test('prorab fakt yozadi, PTO uni ko‘radi', async ({ page, k, S }) => {
  test.setTimeout(90_000);
  await kir(k, 'K', 'prorab', `/admin/fakt?obyekt=${S.o}`);
  const kiritma = page.getByLabel('Bugun bajarildi: Qolip', { exact: true });
  await expect(kiritma).toBeVisible();
  const oldin = await fakt(page, S, S.ishB.id); const yangi = oldin + 1; // qayta urinishda ham to'g'ri: 1 m2 qo'shiladi

  await test.step('1 m2 yoziladi va saqlanadi', async () => {
    await kiritma.fill('1');
    const panel = page.getByRole('region', { name: 'Saqlash paneli' });
    await panel.getByRole('combobox', { name: 'Fakt manbasi' }).selectOption('olchov'); // manbasiz fakt saqlanmaydi
    await kiritma.focus();
    const javob = page.waitForResponse((r) => r.url().endsWith('/api/sb-yoz') && (r.request().postData() ?? '').includes('fakt_yoz_v2'));
    await kiritma.press('Control+s');
    const r = await javob; expect(r.status(), await r.text()).toBe(200);
    await expect(panel.getByText(/Saqlandi \d{2}:\d{2}, qatorlar: 1\./)).toBeVisible();
    await expect.poll(() => fakt(page, S, S.ishB.id)).toBe(yangi);
  });
  await sog(k, 'fakt_yoz_v2');

  await test.step('PTO shu hajmni fakt jurnalida ko‘radi', async () => {
    await kir(k, 'K', 'pto', `/admin/fakt?obyekt=${S.o}`);
    const qator = page.getByRole('row').filter({ has: page.getByLabel('Bugun bajarildi: Qolip', { exact: true }) });
    await expect(qator).toBeVisible();
    await expect(qator.getByText(new RegExp(`^Fakt ${son(yangi)}$`))).toBeVisible();
    await expect(qator.getByText(/^F2 12$/)).toBeVisible();
    await sog(k);
  });
});

test('PTO F-2 ni buyurtmachiga yuboradi, buyurtmachi ochib qabul qiladi', async ({ page, k, S }) => {
  test.setTimeout(90_000);
  const taqdimlar = async () => ((await (await page.request.get(`/api/tomon?bolim=taqdimlar&kompaniya_id=${S.K.id}&yonalish=yuborilgan`)).json()) as { natija?: { aloqa_id: number; manba_id: number; holat: string }[] }).natija?.find((x) => x.aloqa_id === S.aloqa.B && x.manba_id === S.f2)?.holat;
  await kir(k, 'K', 'pto', `/admin/f2-tarix?obyekt=${S.o}`);
  await expect(matn(page, /№ F2-11/)).toBeVisible();

  if (!(await taqdimlar())) await test.step('PTO yuboradi', async () => { // qayta urinishda F-2 allaqachon yuborilgan bo'lishi mumkin
    await page.getByRole('button', { name: 'Zakazchikka yuborish' }).click();
    const oyna = page.getByRole('dialog', { name: 'Zakazchikka yuborish' });
    await oyna.getByLabel('Kimga').selectOption(String(S.aloqa.B));
    await oyna.getByRole('button', { name: 'Yuborish', exact: true }).click();
    await expect.poll(taqdimlar).toBe('yuborilgan');
    await sog(k, 'taqdim_yarat');
  });

  await kir(k, 'B', 'buyurtmachi', '/admin/taqdimlar');
  await page.locator('main').getByRole('button', { name: /№ F2-11/ }).click();
  await expect(page.getByRole('heading', { name: /№ F2-11/ })).toBeVisible();
  await expect(matn(page, 'Beton quyish')).toBeVisible();
  const varaq = page.locator('main'); await expect(varaq.getByRole('row', { name: /Qolip/ })).toContainText('12');
  await expect(matn(page, /Butunlik tekshiruvi: yuborilgan hujjat o‘zgarmagan/)).toBeVisible();
  const qabul = page.getByRole('button', { name: 'Qabul qilish', exact: true });
  const qabulQilingan = page.getByRole('heading', { name: /№ F2-11.*Qabul qilingan/ });
  await expect(qabul.or(qabulQilingan).first()).toBeVisible();
  if (await qabul.isVisible()) await test.step('buyurtmachi qabul qiladi', async () => { await qabul.click(); });
  await expect(qabulQilingan).toBeVisible();
  await expect(qabul).toHaveCount(0);
  await sog(k);

  await test.step('pudratchi qarorni ko‘radi', async () => {
    await kir(k, 'K', 'pto', `/admin/f2-tarix?obyekt=${S.o}`);
    await expect(page.locator('main').getByRole('link', { name: 'Qabul qilingan' }).filter({ visible: true }).first()).toBeVisible();
    expect(await taqdimlar()).toBe('qabul');
  });
});

test('buyurtmachi F-2 qatoridagi izohlarni o‘qiy oladi', async ({ page, k, S }) => {
  test.fail(true, 'R-EKRAN-1 shlyuz akt_id egasi (pudratchi) kompaniyasida a‘zolik so‘raydi: qator izohlari 403');
  await kir(k, 'B', 'buyurtmachi', '/admin/taqdimlar');
  const r = await page.request.get(`/api/tomon?bolim=izohlar&kompaniya_id=${S.B.id}&akt_id=${S.f2}&aloqa_id=${S.aloqa.B}`);
  expect(r.status(), await r.text()).toBe(200);
});

test('usta bugungi ishini ochadi: hajm bor, pul yo‘q', async ({ page, k }) => {
  await kir(k, 'K', 'usta', '/admin/bugun');
  await page.locator('main').getByRole('button', { name: 'Sinov obyekt' }).click();
  await expect(matn(page, 'Bugungi ishlar')).toBeVisible();
  const ish = page.locator('main').getByRole('button', { name: /Gisht terish/ });
  await expect(ish).toContainText(/Qoldi: ?8/);
  await sog(k); await pulsiz(page);
});

test('usta: qolgan hajm fakt bo‘yicha', async ({ page, k }) => {
  test.fail(true, 'R-EKRAN-7 usta ekrani qoldiqni smeta − F-2 deb oladi: Beton 10 − fakt 9 = 1 o‘rniga 4 ko‘rsatadi');
  await kir(k, 'K', 'usta', '/admin/bugun');
  await page.locator('main').getByRole('button', { name: 'Sinov obyekt' }).click();
  await expect(page.locator('main').getByRole('button', { name: /Beton quyish/ })).toContainText(/Qoldi: ?1(?![\d,])/, { timeout: 8_000 });
});
