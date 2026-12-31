/**
 * QURILISH QAMROVI — asosiy yo'l boshidan oxirigacha, haqiqiy brauzer + shlyuz + SQL, uydirma obyekt:
 *   ombor -> obyekt -> M-29 spisaniyasi (norma, haqiqiy, farq, sabab) -> Excel; asbob berildi -> qaytdi; akt hajmi faktdan kam -> ijro reestri.
 * Omborchi va prorab qadamlari telefon o'lchamida (390 px), PTO kompyuterda. Har qadam keyingi rolning ekranida ko'rinishi bilan tekshiriladi.
 * Bitta baza: qadamlar ketma-ket (serial). Sahna: 1-oy F-2 6 m3 beton => norma 6,12; omborga 10,2 kelgan, obyektga 6 berilgan.
 */
import { statSync } from 'node:fs';
import type { Page } from '@playwright/test';
import { test, expect, kir, sog, matn, pulsiz } from './yordam';

const TEL = { width: 390, height: 844 };
const KOM = { width: 1366, height: 1000 };
const DAVR = '2026-11';

/** Telefon ekrani yon tomonga surilmaydi. */
async function sigadi(page: Page) {
  /* Yonga suriladigan jadvalda kiritish maydoni ko'rinmay qolmasin. */
  const kesik = await page.evaluate(() => [...document.querySelectorAll<HTMLElement>('main table :is(input, select, button), [role="dialog"] table :is(input, select, button)')].filter((e) => { const r = e.getBoundingClientRect(); return r.width > 0 && r.right > document.documentElement.clientWidth + 1; }).length);
  expect.soft(kesik, 'jadvaldagi maydonlar ekranda').toBe(0);
  const o = await page.evaluate(() => ({ s: document.documentElement.scrollWidth, w: document.documentElement.clientWidth }));
  expect.soft(o.s, 'sahifa ekrandan chiqmaydi').toBeLessThanOrEqual(o.w + 1);
}
/** M-29 ning o'z oy tanlovi (yuqori paneldagi umumiy oy emas). */
const oy = (page: Page) => page.locator('main').getByRole('combobox', { name: 'Oy', exact: true }).selectOption(DAVR);
/** OmborTanlov: tugma ochiladi, ro'yxatdan tanlanadi. */
async function tanla(page: Page, nom: string, variant: RegExp | string) {
  await page.getByRole('combobox', { name: nom, exact: true }).last().click();
  await page.getByRole('dialog', { name: nom, exact: true }).getByRole('option', { name: variant }).click();
}

/** Fayl berilgandan keyin: sahnada fayl ombori (R2) yo'q, shuning uchun FAQAT nusxani omborga qo'yish shu sabab bilan yiqilishi mumkin. Boshqa har qanday 5xx — xato. */
async function ombordanBoshqa5xxYoq(k: { tin(): Promise<void>; besh(): Array<{ status: number; nom: string; tana: string }> }) {
  await k.tin();
  expect(k.besh().filter((j) => !(j.nom.includes('/api/hujjat-yukla') && /R2_CANONICAL/.test(j.tana))).map((j) => `${j.status} ${j.nom} ${j.tana}`)).toEqual([]);
}

test.describe('M-29', () => {
  test.describe.configure({ mode: 'serial', retries: 0 }); // har qadam oldingisining natijasidan boshlanadi
  test('bugalter obyektga moddiy javobgar shaxsni tayinlaydi, omborchi qabul qiladi va materialni beradi', async ({ page, k, S }) => {
    test.setTimeout(120_000);
    await page.setViewportSize(KOM);
    await kir(k, 'K', 'bugalter', `/admin/m29?obyekt=${S.o}`);
    const jav = page.getByTestId('obyekt-material');
    await jav.getByRole('button', { name: 'Tayinlash' }).first().click();
    await jav.getByLabel('Xodim').selectOption({ label: 'Sinov K omborchi' });
    await jav.getByRole('button', { name: 'Tayinlash' }).last().click();
    await expect(jav.getByText(/obyektni qabul qilishi kutilmoqda/)).toBeVisible();
    await sog(k);

    await page.setViewportSize(TEL);
    await kir(k, 'K', 'omborchi', `/admin/m29?obyekt=${S.o}`);
    await page.getByRole('button', { name: 'Qabul qildim' }).click();
    await expect(matn(page, /Moddiy javobgar shaxs: Sinov K omborchi/)).toBeVisible();
    await sigadi(page); await pulsiz(page);

    await kir(k, 'K', 'omborchi', '/admin/logistika');
    await page.getByRole('button', { name: /BERDIM/ }).click();
    const oyna = page.getByRole('dialog').filter({ hasText: 'Markaziy ombor: Sinov ombor' });
    await tanla(page, 'Obyekt', 'Sinov obyekt');
    await oyna.getByRole('option', { name: /Beton M300/ }).click();
    await oyna.getByLabel(/^Miqdor/).fill('4,2');
    await oyna.getByLabel('Sana').fill('2026-11-25');
    await sigadi(page);
    await oyna.getByRole('button', { name: 'Berdim → obyekt' }).click();
    await expect(oyna).toBeHidden();
    await sog(k, 'sklad_berdim_v1');
    /* Shu kirimni obyektda sanab tasdiqlaydi. */
    await kir(k, 'K', 'omborchi', `/admin/m29?obyekt=${S.o}`);
    for (;;) {
      const t = page.getByTestId('obyekt-material').getByRole('button', { name: 'Tasdiqlash' }); await k.tin();
      if (!(await t.count())) break;
      await t.first().click(); await k.tin();
    }
    await expect(matn(page, /obyektga kelgan: 10,2/)).toBeVisible();
    await sigadi(page);
  });

  test('prorab spisaniya tuzadi, PTO normadan oshganiga sabab yozadi, omborchi imzolaydi', async ({ page, k, S }) => {
    test.setTimeout(120_000);
    await page.setViewportSize(TEL);
    await kir(k, 'K', 'prorab', `/admin/m29?obyekt=${S.o}`);
    await oy(page);
    await page.getByRole('button', { name: 'Spisaniya tuzish' }).click();
    const qator = page.getByRole('row').filter({ hasText: 'Beton M300' }).filter({ has: page.getByLabel('Chiqim miqdori') });
    await expect(qator.getByLabel('Chiqim miqdori')).toHaveValue('6.12');
    await qator.getByLabel('Chiqim miqdori').fill('6.5');
    for (const boshqa of await page.getByRole('row').filter({ has: page.getByLabel('Chiqim miqdori') }).filter({ hasNotText: 'Beton M300' }).all()) await boshqa.getByLabel('Chiqim miqdori').fill('0');
    await sigadi(page);
    await page.getByRole('button', { name: /Tasdiqqa yuborish/ }).click();
    await expect(matn(page, /PTO normani tekshirishi kutilmoqda/)).toBeVisible();
    await sog(k);

    await page.setViewportSize(KOM);
    await kir(k, 'K', 'pto', `/admin/m29?obyekt=${S.o}`);
    await oy(page);
    const karta = page.getByTestId('obyekt-material');
    await expect(karta.getByText(/Beton M300: 6,5 m3 · norma 6,12/)).toBeVisible();
    await expect(karta.getByRole('button', { name: 'Tasdiqlash' })).toBeDisabled(); // sababsiz o'tmaydi
    await karta.getByLabel('Sabab', { exact: true }).fill('Qolip oqizdi, 0,38 m3 to‘kildi');
    await karta.getByRole('button', { name: 'Tasdiqlash' }).click();
    await expect(karta.getByText(/imzosi kutilmoqda/)).toBeVisible();
    await sog(k);

    await page.setViewportSize(TEL);
    await kir(k, 'K', 'omborchi', `/admin/m29?obyekt=${S.o}`);
    await oy(page);
    await expect(matn(page, /Beton M300: 6,5 m3/)).toBeVisible();
    await sigadi(page);
    await page.getByRole('button', { name: 'Imzolayman' }).click();
    await expect(matn(page, /Bugalter qabul qilishi kutilmoqda/)).toBeVisible();
    await expect(matn(page, /sarflangan: 6,5/)).toBeVisible();
    await sog(k);
  });

  test('PTO M-29 da farqni va sababini ko‘radi, bosma shaklini ochadi', async ({ page, k, S }) => {
    test.setTimeout(90_000);
    await page.setViewportSize(KOM);
    await kir(k, 'K', 'pto', `/admin/m29?obyekt=${S.o}`);
    await oy(page);
    const qator = page.getByRole('row').filter({ hasText: 'Beton M300' }).filter({ hasText: 'ortiqcha' }).first();
    await expect(qator).toContainText('6,5'); await expect(qator).toContainText(/0,38\s*ortiqcha/);
    await expect(qator).toContainText('Qolip oqizdi');
    /* Shu oy M-29 bilan yozib bo‘lingan beton «yetmaydi» ro‘yxatida turmaydi. */
    await expect(page.getByTestId('kam-signal')).toContainText('Armatura'); await expect(page.getByTestId('kam-signal')).not.toContainText('Beton M300');
    await page.getByRole('button', { name: 'Ko‘rish', exact: true }).first().click();
    await expect(page.getByRole('dialog').getByText('Beton M300').first()).toBeVisible();
    await page.keyboard.press('Escape');
    /* Sahnada token yo'q: Excel tushmaydi va sababi aytiladi (ko'rish esa bepul ochildi). */
    const excel = page.getByRole('button', { name: /Excel М-29/ });
    await excel.click();
    await expect(page.getByText(/Token yetmaydi/).first()).toBeVisible();
    await sog(k);
    /* Faqat token hisobi o'rniga soxta javob: fayl brauzerda yasaladi va haqiqatan tushadi. Diskka nusxa bu yerda sinalmaydi (sahnada fayl ombori yo'q). */
    await page.route('**/api/sb-yoz', (r) => (/"token_(sarfla|yakunla)_v1"/.test(r.request().postData() ?? '') ? r.fulfill({ json: { ok: true, sarflandi: 0, bepul_takror: true } }) : r.fallback()));
    const tushdi = page.waitForEvent('download', { timeout: 30_000 });
    await excel.click();
    const fayl = await tushdi; const yol = await fayl.path();
    expect(fayl.suggestedFilename()).toMatch(/\.xlsx$/); expect(statSync(yol).size).toBeGreaterThan(5000);
    await ombordanBoshqa5xxYoq(k);
  });
});

test.describe('Asbob', () => {
  test('omborchi asbob kiritadi, beradi va shikastlangan holda qaytarib oladi; prorab ko‘radi', async ({ page, k, S }) => {
    test.setTimeout(120_000);
    const nom = 'Perforator SINOV';
    const r = await (await kir(k, 'K', 'pto', '/admin'), page.request.post('/api/sb-yoz', { data: { amal: 'kadr_mustaqil_yarat', kompaniya_id: S.K.id, ism_sharif: 'Sinov Usta Betonchi', lavozim: 'Betonchi' } }));
    expect((await r.json() as { ok?: boolean }).ok, 'xodim qo‘shildi').toBe(true);

    await page.setViewportSize(TEL);
    await kir(k, 'K', 'omborchi', '/admin/logistika');
    await page.getByRole('tab', { name: /Asbob/ }).click();
    const bolim = page.getByRole('region', { name: 'Asboblar' });
    await bolim.getByRole('button', { name: 'Yangi asbob' }).click();
    let oyna = page.getByRole('dialog');
    await oyna.getByLabel('Asbob nomi').fill(nom); await oyna.getByLabel('Inventar raqami', { exact: true }).fill('INV-7');
    await sigadi(page); await oyna.getByRole('button', { name: 'Saqlash' }).click();
    await expect(oyna).toBeHidden();

    await bolim.getByRole('button', { name: 'Asbob berish' }).click();
    oyna = page.getByRole('dialog', { name: 'Asbob berish' });
    await oyna.getByRole('checkbox', { name: new RegExp(nom) }).check();
    await tanla(page, 'Kimga', /Sinov Usta Betonchi/);
    await tanla(page, 'Obyekt', 'Sinov obyekt');

    await oyna.getByRole('button', { name: 'Berish', exact: true }).click();
    await expect(bolim.getByText(/Yozildi: akt №/)).toBeVisible();
    await expect(bolim.getByText(new RegExp(nom)).first()).toBeVisible();
    await sigadi(page);

    await kir(k, 'K', 'prorab', '/admin/logistika');
    await page.locator('main').getByText('Sklad (qoldiq)', { exact: true }).click();
    await page.getByRole('tab', { name: /Asbob/ }).click();
    await expect(page.getByRole('region', { name: 'Asboblar' }).getByText(new RegExp(nom)).first()).toBeVisible();
    await sigadi(page); await sog(k);

    await kir(k, 'K', 'omborchi', '/admin/logistika');
    await page.getByRole('tab', { name: /Asbob/ }).click();
    await page.getByRole('button', { name: 'Qaytarishni qabul qilish' }).click();
    oyna = page.getByRole('dialog');
    await oyna.getByLabel(/holati$/).selectOption('shikastlangan');
    await expect(oyna.getByRole('button', { name: 'Qabul qilish' })).toBeDisabled(); // sababsiz shikast yozilmaydi
    await oyna.getByLabel(/nima bo‘ldi$/).fill('Patroni singan');

    await oyna.getByRole('button', { name: 'Qabul qilish' }).click();
    await expect(matn(page, 'Hozir hech kimda asbob yo‘q.')).toBeVisible();
    await page.getByRole('tab', { name: 'Ro‘yxat' }).click();
    await expect(matn(page, /shikastlangan/)).toBeVisible();
    await page.getByRole('button', { name: 'Aktni ko‘rish' }).click();
    await expect(page.getByRole('dialog').getByText(/Perforator/).first()).toBeVisible();
    await sog(k); await pulsiz(page);
  });
});

test.describe('Akt va ijro reestri', () => {
  test.describe.configure({ retries: 0 }); // qayta urinishda birinchi akt allaqachon bor
  test('PTO 8 m3 ga akt yozadi (fakt 9): reestrda 1 m3 aktsiz qoladi, PTO qoralamasi qolganini yopadi va to‘plamni bepul yuklaydi', async ({ page, k, S }) => {
    test.setTimeout(120_000);
    await page.setViewportSize(KOM);
    await kir(k, 'K', 'pto', `/admin/aosr?obyekt=${S.o}`);
    const ishlar = page.getByRole('region', { name: 'Bajarilgan ishlar' });
    await ishlar.locator('label').filter({ hasText: 'Beton quyish' }).getByRole('checkbox').check();
    await ishlar.getByRole('button', { name: /Belgilanganlardan akt/ }).click();
    const forma = page.locator('#aosr-akt-forma'); await k.tin();
    const tavsif = forma.locator('textarea').first();
    const asl = await tavsif.inputValue(); expect(asl, 'matnda fakt hajmi bor').toMatch(/9/);
    await tavsif.fill(asl.replace(/9(?=\s*(m3|м3))/, '8'));
    await forma.getByRole('button', { name: /Saqlash/ }).first().click();
    const baribir = page.getByRole('button', { name: 'Baribir saqlash' });
    await expect(baribir.or(page.getByTestId('aosr-saqlandi')).first()).toBeVisible();
    if (await baribir.isVisible()) await baribir.click();
    await expect(page.getByTestId('aosr-saqlandi')).toBeVisible();
    await sog(k);

    await page.setViewportSize(TEL);
    await kir(k, 'K', 'prorab', `/admin/maydon?tab=topshirish&obyekt=${S.o}`);
    await expect(matn(page, /Fakt o‘sgan: 1 m3 ga akt yo‘q \(akt 8, fakt 9\)/)).toBeVisible();
    await sigadi(page);
    await expect(page.getByTestId('qoralama-pto').first()).toBeVisible(); await expect(page.getByTestId('qolgan-hajm-akt')).toHaveCount(0);
    await sog(k); await pulsiz(page);

    await page.setViewportSize(KOM);
    await kir(k, 'K', 'pto', `/admin/maydon?tab=topshirish&obyekt=${S.o}`);
    await page.getByTestId('qolgan-hajm-akt').first().click();
    await expect(matn(page, /Qolgan hajmga qoralama bor: №/)).toBeVisible(); await expect(page.getByTestId('qolgan-hajm-akt')).toHaveCount(0);

    await sog(k);
    /* Reestr va to'plam bepul (egasi 2026-12-31): fayl tushadi, token so'rovi umuman ketmaydi. QR nusxasi sinalmaydi (sahnada fayl ombori yo'q). */
    await page.getByTestId('toplam-tugma').click();
    for (const [nom, tur] of [['Reestr (Excel)', /\.xlsx$/], ['Reestr (PDF)', /\.pdf$/], ['To‘plam (ZIP)', /\.zip$/]] as const) {
      const tushdi = page.waitForEvent('download', { timeout: 30_000 });
      await page.getByRole('button', { name: nom, exact: true }).click();
      const fayl = await tushdi; expect(fayl.suggestedFilename()).toMatch(tur); expect(statSync(await fayl.path()).size).toBeGreaterThan(2000);
    }
    expect(k.javob.filter((j) => /token_sarfla/.test(j.nom)).map((j) => j.nom)).toEqual([]);
    await ombordanBoshqa5xxYoq(k);

    /* Hamma bo'limni o'qiy olmaydigan rol to'plamni yig'a olmaydi. */
    await kir(k, 'K', 'omborchi', `/admin/maydon?tab=topshirish&obyekt=${S.o}`);
    await expect(page.getByTestId('toplam-tugma')).toBeDisabled();
    await expect(page.getByRole('button', { name: 'To‘plam (ZIP)' })).toHaveCount(0);
  });
});
