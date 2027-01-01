import { test, expect, type Page } from '@playwright/test';
import ExcelJS from 'exceljs';
import { mockBffOrnat, toshkentOyi, KOMPANIYA_ID, OBYEKT_ID, SINOV_SOATI, type MockHolat } from './mock-bff';
import { ptoSozlama } from './handlers';
import { QATOR } from './fixtures';

/**
 * PTO ASOSIY YO'LI (e2e): smeta daraxti → fakt yozish → F-2 qoralama → tasdiq → nakopitelniy → Excel eksport.
 *
 * HAQIQIY server/baza/login YO'Q: barcha `/api/*` brauzer tarmoq qatlamida soxta BFF (`mock-bff.ts`) bilan javoblanadi,
 * sessiya ham shu yerda taqlid qilinadi. Ma'lumot — sintetik (haqiqiy kompaniya/shaxs/obyekt/narx yo'q).
 * Mock holatli: yozuvlar (fakt, qoralama, tasdiq) keyingi o'qishlarda ko'rinadi. Pul raqamlari — ilovaning o'z hisob yadrosi
 * (`lib/hisob-yadro`, sintetik koeffitsientlar bilan) chiqargani; mock ularni hisoblamaydi.
 */

/** Bo'shliqlarni (NBSP/ingichka bo'shliq ham) bitta oddiy bo'shliqqa keltiradi. */
const norm = (s: string | null | undefined) => (s ?? '').replace(/[\s  ]+/g, ' ').replace(/ ,/g, ',').trim();
/** «ustamali, QQS siz: 37 659 418,54» → 37659418.54 (matnning oxiridagi son). */
const son = (s: string) => { const m = norm(s).match(/(\d[\d ]*(?:,\d+)?)$/); return m ? Number(m[1].replace(/ /g, '').replace(',', '.')) : NaN; };

/** Sahifa qo'llanma oynasi («Bu sahifa nima beradi») — «Keyinroq»; yo'q bo'lsa jim o'tadi. */
async function qollanmaniYop(page: Page) {
  await page.getByRole('dialog').getByRole('button', { name: 'Keyinroq' }).click({ timeout: 4000 }).catch(() => undefined);
}

const sbYoz = (h: MockHolat, amal: string) => h.log.filter((l) => l.yol === '/api/sb-yoz' && l.tana?.amal === amal);

/** Yo'l uch vaqtda to'liq yuradi: oddiy kun, yilning oxirgi soati va yangi yilning birinchi soati (UTC da hali eski yil, oy Toshkent bo'yicha bo'lishi shart). */
const SOATLAR = [['oddiy kun', SINOV_SOATI], ['yil oxiri', '2026-12-31T23:30:00+05:00'], ['yangi yil', '2027-01-01T00:15:00+05:00']] as const;

for (const [nom, soat] of SOATLAR) test(`PTO asosiy yo‘li: smeta → fakt → F-2 qoralama → tasdiq → nakopitelniy → eksport (${nom})`, async ({ page }) => {
  test.setTimeout(120_000);
  const oy = toshkentOyi(soat);
  const h = await mockBffOrnat(page, { ...ptoSozlama(), soat });
  const sahifaXatolari: string[] = [];
  page.on('pageerror', (e) => sahifaXatolari.push(e.message));

  /* ── 1. Smeta daraxti ─────────────────────────────────────────────────────────── */
  await test.step('smeta daraxti ochiladi (bo‘lim, ish, narxsiz qator)', async () => {
    await page.goto(`/admin/fakt?obyekt=${OBYEKT_ID}`);
    await qollanmaniYop(page);
    await page.getByRole('button', { name: 'Daraxt', exact: true }).click();
    const bolim = page.getByText('Poydevor va devor ishlari').first();
    await expect(bolim).toBeVisible();
    await bolim.click(); // bo'lim ochiladi
    await expect(page.getByText('Beton poydevor quyish').first()).toBeVisible();
    await expect(page.getByText('Narxi aniqlanmagan ish').first()).toBeVisible();
    await page.getByRole('button', { name: 'Fakt jurnali', exact: true }).click();
  });

  /* ── 2. Fakt yozish ───────────────────────────────────────────────────────────── */
  await test.step('fakt yoziladi: 60 m3 beton (smeta 100 m3)', async () => {
    const kiritma = page.getByLabel('Bugun bajarildi: Beton poydevor quyish');
    await expect(kiritma).toBeVisible();
    await kiritma.fill('60');
    await kiritma.press('Control+s');
    await expect(page.getByTestId('oxirgi-saqlash')).toHaveText(/Saqlandi \d{2}:\d{2}, qatorlar: 1\./);
    const yoz = sbYoz(h, 'fakt_yoz_v2');
    expect(yoz).toHaveLength(1);
    expect(yoz[0].tana).toMatchObject({ obyekt_id: OBYEKT_ID, qatorlar: [{ qator_id: QATOR.beton, hajm: 60 }] });
    // Qator holati serverdan qayta o'qildi: bajarilish 60%.
    await expect(page.getByText('60%').first()).toBeVisible();
  });

  /* ── 3. F-2 qoralama ──────────────────────────────────────────────────────────── */
  await test.step('F-2 qoralama faktdan tuziladi (3 qator: ish + 2 resurs)', async () => {
    await page.getByRole('button', { name: 'Fakt bo‘yicha F2 qoralama →' }).click();
    await expect(page).toHaveURL(/\/q\/a\/f2-tayyorlash\?(.*&)?obyekt=1001/);
    await qollanmaniYop(page);
    await expect(page.getByTestId('oy-fakt-xabar')).toContainText('1 ta fakt yozuvi');
    // «Fakt bo‘yicha F2 qoralama» (?avto=1): hajmlar fakt jurnalidan o‘zi to‘ldiriladi — 60 m3 × smeta narxi (resurslar yig‘indisi).
    const jami = page.getByText('QORALAMA SUMMASI').locator('xpath=ancestor::*[contains(., "QQS siz")][1]');
    await expect(jami).toContainText('29 928 000,00'); // ustamasiz (to‘g‘ri xarajat)
    await expect(page.locator('input[data-ish-hajm]').first()).toHaveValue('60');

    await page.getByRole('button', { name: /F2 qoralama yaratish/ }).click();
    await expect.poll(() => sbYoz(h, 'akt_yarat_v2').length).toBe(1);

    const yarat = sbYoz(h, 'akt_yarat_v2')[0].tana as { obyekt_id: number; oy: string; qatorlar: Array<{ qator_id: number; certified_quantity: number; price_intentionally_absent?: boolean; certified_unit_price?: number }> };
    expect(yarat.obyekt_id).toBe(OBYEKT_ID);
    expect(yarat.oy).toBe(`${oy}-01`);
    expect(yarat.qatorlar.map((q) => [q.qator_id, q.certified_quantity])).toEqual([
      [QATOR.beton, 60], [QATOR.betonChel, 150], [QATOR.betonMat, 61.2],
    ]);
    // ISH (bl) o'zi narxsiz (resurslar narxlanadi); resurslar smeta narxida.
    expect(yarat.qatorlar[0].price_intentionally_absent).toBe(true);
    expect(yarat.qatorlar[1].certified_unit_price).toBe(20_000);
    expect(yarat.qatorlar[2].certified_unit_price).toBe(440_000);
    // Token (billing) sagasi: yechildi va yakunlandi — soxta balans.
    expect(sbYoz(h, 'token_sarfla_v1').length).toBeGreaterThanOrEqual(1);
    // Yakunlash akt_yarat javobidan KEYIN yuboriladi: kutib tekshiriladi (shart o'sha).
    await expect.poll(() => sbYoz(h, 'token_yakunla_v1').length).toBeGreaterThanOrEqual(1);
  });

  /* ── 4. Tasdiq ────────────────────────────────────────────────────────────────── */
  await test.step('qoralama F2 tarixida tasdiqlanadi (draft → submitted → checked → approved)', async () => {
    await page.getByRole('link', { name: /F2 tarixi va tasdiqlash/ }).first().click();
    await expect(page).toHaveURL(/\/q\/a\/f2-tarix\?(.*&)?obyekt=1001/);
    await qollanmaniYop(page);
    await expect(page.getByText('№ F-2/1').first()).toBeVisible();

    // Pul qoidasi: QQS bilan | ustamali (QQS siz) | ustamasiz — alohida, aralashtirilmagan; QQS bir marta (12%).
    const uchlik = page.getByTestId('qiymat-uchlik').first();
    const qqs = son(await uchlik.getByTestId('summa-qqs').innerText());
    const ustamali = son(await uchlik.getByTestId('summa-ustamali').innerText());
    const ustamasiz = son(await uchlik.getByTestId('summa-ustamasiz').innerText());
    expect(ustamasiz).toBe(29_928_000);
    expect(ustamali).toBeGreaterThan(ustamasiz);
    expect(qqs).toBeCloseTo(ustamali * 1.12, 1);
    await expect(uchlik.getByTestId('summa-ustamali')).toContainText('ustamali, QQS siz');
    await expect(uchlik.getByTestId('summa-ustamasiz')).toContainText('to‘g‘ri xarajat (ustamasiz)');

    await page.getByRole('button', { name: /^Yakunlash/ }).click();
    // Yakuniy tasdiq qaytarib bo'lmaydi — ilova oldin so'raydi.
    const tasdiqOyna = page.getByRole('alertdialog');
    await expect(tasdiqOyna).toContainText('F-2 № F-2/1 tasdiqlansinmi?');
    await tasdiqOyna.getByRole('button', { name: 'Tasdiqlash' }).click();
    await expect.poll(() => sbYoz(h, 'akt_lifecycle_transition_v1').length).toBe(3);
    expect(sbYoz(h, 'akt_lifecycle_transition_v1').map((l) => l.tana?.to_status)).toEqual(['submitted', 'checked', 'approved']);
    expect(sbYoz(h, 'akt_lifecycle_transition_v1').every((l) => l.tana?.kompaniya_id === KOMPANIYA_ID && l.tana?.akt_id === 6001)).toBe(true);
    await expect(page.getByText('1 tasi tasdiqlangan')).toBeVisible();
  });

  /* ── 5. Nakopitelniy ──────────────────────────────────────────────────────────── */
  await test.step('nakopitelniy: qatorning kumulyativ hajmi va summasi, pul qoidalari', async () => {
    await page.goto(`/admin/nakopitelniy?obyekt=${OBYEKT_ID}`);
    await qollanmaniYop(page);
    const qator = (kod: string) => page.locator('tr', { has: page.getByText(kod, { exact: true }) }).first();

    const beton = qator('E-101');
    await expect(beton).toBeVisible();
    const tx = norm(await beton.innerText());
    // smeta 100 m3 × 498 800 = 49 880 000 · F2 jami 60 m3 = 29 928 000 · qoldiq 40 m3.
    expect(tx).toContain('100,000');
    expect(tx).toContain('49 880 000,00');
    expect(tx).toContain('60,000');
    expect(tx).toContain('29 928 000,00');
    expect(tx).toContain('40,000');
    expect(tx).toContain('60%');
    // Resurs: beton B25 61,2 m3 × 440 000 = 26 928 000.
    expect(norm(await qator('M-201').innerText())).toContain('26 928 000,00');

    // NOMA'LUM: narxi yo'q ish/resurs — «—», hech qanday 0,00 / pul ko'rinishida qiymat yo'q.
    for (const kod of ['E-103', 'M-203']) {
      const t = norm(await qator(kod).innerText());
      expect(t, `${kod}: noma'lum qiymat «—» bo'lishi kerak`).toContain('—');
      expect(t, `${kod}: noma'lum qiymat 0,00 ko'rinmasin`).not.toMatch(/,\d{2}(?!\d)/);
    }

    // Jami kartochkalar: ustamali asosiy (qqs bilan), ustamasiz — alohida kichik, NDS alohida.
    const kartalar = page.getByTestId('qiymat-uchlik');
    const jamiF2 = kartalar.filter({ hasText: '42 178 548,76' }).first();
    await expect(jamiF2).toBeVisible();
    await expect(jamiF2.getByTestId('summa-ustamali')).toContainText('37 659 418,54');
    await expect(jamiF2.getByTestId('summa-ustamasiz')).toContainText('29 928 000,00');
    await expect(jamiF2.getByTestId('summa-qqs')).toContainText('42 178 548,76');
  });

  /* ── 6. Eksport ───────────────────────────────────────────────────────────────── */
  await test.step('Excel eksport: token yechiladi, fayl nomi va mazmuni', async () => {
    const n0 = h.log.length;
    const yuklash = page.waitForEvent('download', { timeout: 30_000 });
    await page.getByRole('button', { name: 'XLSX eksport' }).click();
    const fayl = await yuklash;
    expect(fayl.suggestedFilename()).toBe(`Sinov obyekti_НАКОПИТЕЛЬНАЯ_ВЕДОМОСТЬ_${oy}.xlsx`);

    // Eksportdan oldin token (billing) yechildi: hujjat turi va obyekt aniq.
    const sarf = h.log.slice(n0).filter((l) => l.tana?.amal === 'token_sarfla_v1');
    expect(sarf).toHaveLength(1);
    expect(sarf[0].tana).toMatchObject({ kompaniya_id: KOMPANIYA_ID, tur_amal: 'hujjat', meta: { hujjat: 'NAKOPITELNIY', obyekt: String(OBYEKT_ID) } });

    // Fayl haqiqiy xlsx va qator mazmunini o'z ichiga oladi; noma'lum narx 0 ga aylanmagan.
    const yol = await fayl.path();
    const wb = new ExcelJS.Workbook();
    await wb.xlsx.readFile(yol);
    const qatorlar: Array<Array<string | number | null>> = [];
    wb.eachSheet((ws) => ws.eachRow((r) => { qatorlar.push((r.values as Array<unknown>).map((v) => (v == null ? null : typeof v === 'object' ? JSON.stringify(v) : (v as string | number)))); }));
    const topish = (kod: string) => qatorlar.find((r) => r.some((c) => c === kod));
    const beton = topish('E-101');
    expect(beton, 'E-101 qatori eksportda').toBeTruthy();
    expect(beton!.some((c) => typeof c === 'number' && Math.abs(c - 60) < 1e-9)).toBe(true);
    const narxsiz = topish('E-103');
    expect(narxsiz, 'E-103 qatori eksportda').toBeTruthy();
    // Narxsiz qatorda pul qiymati yo'q (faqat hajm 10 dona); noma'lum summa nolga aylantirilmagan.
    expect(narxsiz!.filter((c) => typeof c === 'number' && c > 10), 'E-103: pul qiymati bo‘lmasligi kerak').toEqual([]);
  });

  /* ── Yakuniy tekshiruvlar ─────────────────────────────────────────────────────── */
  expect(sahifaXatolari, 'sahifada ushlanmagan xato yo‘q').toEqual([]);
  expect(h.mosKelmadi.map((l) => `${l.method} ${l.yol} ${JSON.stringify(l.tana)}`), 'taqlid qilinmagan so‘rov yo‘q').toEqual([]);
  // Hech qachon haqiqiy server/login: barcha so'rovlar bir origin (localhost preview) ichida.
  expect(h.log.every((l) => l.yol.startsWith('/api/'))).toBe(true);
});
