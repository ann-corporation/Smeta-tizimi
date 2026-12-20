import { test, expect } from '@playwright/test';
import { mockBffOrnat, KOMPANIYA_ID, OBYEKT_ID } from '../pto/mock-bff';
import { ptoSozlama } from '../pto/handlers';

/**
 * Raqamlar nazorati (e2e, soxta BFF): obyekt nazorati sahifasida tinch ro'yxat. Ma'lumot — SINTETIK.
 * Ekran suratlari D:\Dev\isbot-ekran\ ga (1280 va 390 px).
 */
const natija = {
  ok: true, obyekt_id: OBYEKT_ID, obyekt_nom: 'Sinov obyekti', hisoblandi: '2026-12-20T09:00:00Z',
  // 5 akt: 11 va 12 xato (11 da 4 topilma: guruhda eng ogiri ko'rinadi), 13 solishtirib bo'lmadi, 14 faqat eslatma (tizimli koeffitsient), 15 mos; 99 — bekor akt (sanoqqa kirmaydi, alohida)
  jami: { aktlar: 5, aktlar_mos: 1, aktlar_farq: 2, aktlar_eslatma: 1, aktlar_solishtirib_bolmadi: 1, topilma_soni: 4, eslatma_soni: 2, solishtirilmagan_soni: 1, malumot_soni: 1, bekor_reestrda_soni: 1,
    normasiz_resurs_soni: 0, qamrov: { jami: 1000, tekshirildi: 780, normasiz: 200, normasiz_qoshimcha: 200, istisno: 0, ish_yoq: 20, foiz: 78 } },
  aktlar: [
    { akt_id: 77, raqam: 'A-7', oy: '2026-12-01', akt_holat: 'tasdiqlangan', holat: 'farq', mos: 0, farq: 1, solishtirib_bolmadi: 0, xavf: 12.5, qollanmaydi: [],
      tekshiruvlar: [{ kod: 'qogoz_jami', holat: 'farq', miqdor: 12.5, asos: null, sabab: 'qogoz_farq' }] },
  ],
  obyekt: [],
  topilmalar: [
    { akt_id: 11, akt_raqam: 'A-1', oy: '2026-12-01', kod: 'resurs_norma', holat: 'farq', miqdor: 1500000, asos: null, sabab: 'resurs_norma_farq' },
    { akt_id: 11, akt_raqam: 'A-1', oy: '2026-12-01', kod: 'qogoz_jami', holat: 'farq', miqdor: 240.5, asos: null, sabab: 'qogoz_farq' },
    { akt_id: 11, akt_raqam: 'A-1', oy: '2026-12-01', kod: 'narxsiz_qator', holat: 'eslatma', miqdor: null, asos: null, sabab: 'jami_toliq_emas' },
    { akt_id: 11, akt_raqam: 'A-1', oy: '2026-12-01', kod: 'resurs_norma', holat: 'malumot', miqdor: null, asos: null, sabab: 'resurs_koeffitsient', tafsilot: { malumot: { koeffitsientlar: [0.6] } } },
    { akt_id: 12, akt_raqam: 'A-2', oy: '2026-11-01', kod: 'reestr_jami', holat: 'farq', miqdor: -240.5, asos: null, sabab: 'reestr_farq' },
    { akt_id: 99, akt_raqam: 'A-9', oy: '2026-08-01', kod: 'bekor_reestrda', holat: 'farq', miqdor: 90000, asos: 90000, sabab: 'bekor_akt_reestrda_faol' },
    { akt_id: 14, akt_raqam: 'A-4', oy: '2026-09-01', kod: 'resurs_norma', holat: 'eslatma', miqdor: 80000, asos: null, sabab: 'resurs_tizimli', tafsilot: { farq_soni: 0, tizimli: { soni: 2, nisbatlar: [0.6], taxminiy_kop: 80000, taxminiy_kam: null } } },
    { akt_id: 13, akt_raqam: 'A-3', oy: '2026-10-01', kod: 'qogoz_jami', holat: 'solishtirib_bolmadi', miqdor: null, asos: null, sabab: 'qogoz_jami_yoq' },
  ],
};
const HISOB = {
  ok: true, akt_id: 77, jami: {}, qogoz: { ustamasiz: 1500000, ustamali: 1650000, qqs_bilan: 1848000 },
  qadamlar: [
    { qadam: 1, nom: 'Akt qatorlari', formula: 'Σ qator hajmi × narx', qatorlar: 12, narxsiz_qatorlar: 0, yigindi: 1500000 },
    { qadam: 2, nom: 'Kategoriyalar', formula: 'kategoriya bo‘yicha yig‘indi', kategoriyalar: [{ kod: 'МАТ', nom: 'Materiallar', summa: 900000 }, { kod: 'ЧЕЛ', nom: 'Ishchi kuchi', summa: 600000 }] },
    { qadam: 3, nom: 'Ustama', formula: 'ketma-ket bosqichlar', bosqichlar: [{ kod: 'risk', nom: 'Xavf', formula: 'ИТОГО-3 × 1% ÷ 100 = 1500000 × 1 ÷ 100', natija: 15000, foiz: 1 }] },
    { qadam: 4, nom: 'Qo‘shish', formula: 'ИТОГО-4 + ustamasiz qismlar', kaskad_itogo4: 1650000, ustamasiz_qismlar: 0, qo_lda_yigindi: 1650000, paket_ustamali: 1650000, mos: true },
    { qadam: 5, nom: 'QQS', formula: 'ustamali × 12%', ustamali: 1650000, qqs: 198000, qqs_bilan: 1848000 },
  ],
};

const OLCHAMLAR = [{ nom: '1280', w: 1280, h: 900 }, { nom: '390', w: 390, h: 844 }];

for (const o of OLCHAMLAR) {
  test(`raqamlar nazorati ro'yxati ${o.nom}px`, async ({ page }) => {
    await page.setViewportSize({ width: o.w, height: o.h });
    const s = ptoSozlama();
    s.jadvallar.t2_loyiha_royxat = [{ id: 1, kompaniya_id: KOMPANIYA_ID, nom: 'Sinov loyiha', obyekt_soni: 1, qatnashchilar: [], obyektlar: [{ obyekt_id: OBYEKT_ID, nom: 'Sinov obyekti' }] }];
    s.yol = {
      ...(s.yol ?? {}),
      '/api/hujjat-nazorat': (_t, url) => (url.searchParams.get('amal') === 'raqam-nazorat'
        ? { ok: true, kompaniya_id: KOMPANIYA_ID, tayyor_soni: 1, hisoblanmoqda_soni: 0, yangi_hisoblandi: 1, topilmalar: [], obyektlar: [{ obyekt_id: OBYEKT_ID, obyekt_nom: 'Sinov obyekti', holat: 'tayyor', jami: natija.jami, natija }] }
        : url.searchParams.get('amal') === 'pto-nazorat'
          ? { ok: true, obyekt_id: OBYEKT_ID, obyekt_nom: 'Sinov obyekti', limit: 50, jami: 0, generated_at: '2026-12-20T09:00:00Z', bolimlar: Object.fromEntries(['f2_reestr_farq', 'f2_fakt_ortiqcha', 'reestr_yetim', 'narxsiz', 'dublikat_gumon'].map((k) => [k, { soni: 0, kesilgan: false, royxat: [] }])) }
          : { ok: true }),
    };
    await mockBffOrnat(page, s);
    await page.goto(`/admin/hujjat-nazorat?obyekt=${OBYEKT_ID}`);
    await page.getByRole('dialog').getByRole('button', { name: 'Keyinroq' }).click({ timeout: 3000 }).catch(() => undefined);
    const karta = page.getByTestId('raqam-nazorat');
    await expect(karta).toBeVisible();
    // akt bo'yicha guruh: 5 akt = 5 ko'rinadigan qator; 11-aktning qolgan 3 topilmasi tugma ortida (yashirilmagan: soni tugmada)
    await expect(page.getByTestId('raqam-akt-guruh')).toHaveCount(5);
    await expect(page.getByTestId('raqam-topilma')).toHaveCount(5);
    await expect(page.getByTestId('raqam-jami')).toContainText('5 ta akt tekshirildi: 1 mos, 2 xato, 1 eslatma, 1 solishtirib bo‘lmadi');
    await expect(page.getByTestId('raqam-jami')).toContainText('ro‘yxatda 4 ta xato');
    await expect(page.getByTestId('raqam-jami')).toContainText('2 ta eslatma');
    await expect(page.getByTestId('raqam-jami')).toContainText('1 ta bekor akt reestrda hali faol');
    await expect(page.getByTestId('raqam-qamrov')).toContainText('pulning 78% i tekshirildi');
    const tugma = page.getByTestId('raqam-guruh-tugma');
    await expect(tugma).toHaveCount(1);
    await expect(tugma).toContainText('Yana 3 ta: 1 xato, 1 eslatma, 1 ma’lumot');
    await karta.scrollIntoViewIfNeeded();
    await karta.screenshot({ path: `D:\\Dev\\isbot-ekran\\raqam-royxat-${o.nom}.png` });
    await tugma.click();
    await expect(page.getByTestId('raqam-topilma')).toHaveCount(8);
    // tugma va farq belgisi har kartada bir joyda: pastki qator, tugma o'ngda
    const pastlar = page.getByTestId('raqam-topilma-past');
    await expect(pastlar).toHaveCount(8);
    const quti = await pastlar.evaluateAll((els) => els.map((e) => { const a = e.querySelector('a')!.getBoundingClientRect(); const p = e.getBoundingClientRect(); return { ong: Math.round(p.right - a.right), pastda: a.top >= p.top }; }));
    for (const b of quti) expect(b.ong).toBeLessThanOrEqual(1);
    await expect(karta).toContainText('Tizimda');
    await expect(page.getByTestId('raqam-jami')).toHaveAttribute('data-yashil', '0');
    await expect(karta).toContainText('Solishtirib bo‘lmadi');
    await expect(karta.getByRole('link').first()).toHaveAttribute('href', `/admin/f2-tarix?obyekt=${OBYEKT_ID}&akt=11`);
    await karta.scrollIntoViewIfNeeded();
    await karta.screenshot({ path: `D:\\Dev\\isbot-ekran\\raqam-royxat-ochiq-${o.nom}.png` });
    await page.screenshot({ path: `D:\\Dev\\isbot-ekran\\raqam-sahifa-${o.nom}.png` });
  });
}

for (const o of OLCHAMLAR) {
  test(`hisob yo'li paneli ${o.nom}px`, async ({ page }) => {
    await page.setViewportSize({ width: o.w, height: o.h });
    const s = ptoSozlama();
    s.jadvallar.t2_loyiha_royxat = [{ id: 1, kompaniya_id: KOMPANIYA_ID, nom: 'Sinov loyiha', obyekt_soni: 1, qatnashchilar: [], obyektlar: [{ obyekt_id: OBYEKT_ID, nom: 'Sinov obyekti' }] }];
    s.jadvallar.t2_akt = [{ id: 77, tur: 'f2', obyekt_id: OBYEKT_ID, kompaniya_id: KOMPANIYA_ID, obyekt: 'Sinov obyekti', raqam: 'A-7', oy: '2026-12-01', holat: 'tasdiqlangan', lifecycle_status: 'approved', fayl_id: null, izoh: null, yaratildi: '2026-12-03T09:00:00Z', hujjat_jami: 1500000, yozilgan_jami: 1500000, qator_soni: 12, narxsiz_qator: 0, manba_qator: null, manfiy_qator: 0, farq: 0, reestr_holat: 'mos', versiya: 1, manba: null }];
    s.jadvallar.t2_f2_tafsilot = [{
      akt_id: 77, obyekt_id: OBYEKT_ID, kompaniya_id: KOMPANIYA_ID, tur: 'f2', oy: '2026-12-01', akt_holat: 'tasdiqlangan', raqam: 'A-7', akt_kim: null, akt_sana: '2026-12-03',
      akt_qator_id: 7000, qator_id: 1, kod: 'W-1', nom: 'Sinov ishi', birlik: 'm3', kat: null, qator_tur: 'bl', hajm: 10, narx: 150000, summa: 1500000, izoh: null,
      certified_quantity: 10, certified_unit_price: 150000, certified_amount: 1500000,
    }];
    s.yol = {
      ...(s.yol ?? {}),
      '/api/hujjat-nazorat': (_t, url) => {
        const amal = url.searchParams.get('amal');
        if (amal === 'raqam-hisob') return HISOB;
        if (amal === 'raqam-nazorat') return { ok: true, kompaniya_id: KOMPANIYA_ID, tayyor_soni: 1, hisoblanmoqda_soni: 0, yangi_hisoblandi: 0, topilmalar: [], obyektlar: [{ obyekt_id: OBYEKT_ID, obyekt_nom: 'Sinov obyekti', holat: 'tayyor', jami: natija.jami, natija }] };
        return { ok: true };
      },
    };
    await mockBffOrnat(page, s);
    await page.goto(`/admin/f2-tarix?obyekt=${OBYEKT_ID}&akt=77`);
    await page.getByRole('dialog').getByRole('button', { name: 'Keyinroq' }).click({ timeout: 3000 }).catch(() => undefined);
    const qator = page.getByTestId('raqam-akt-qator');
    await expect(qator).toBeVisible({ timeout: 15000 });
    await qator.getByRole('button').click();
    await expect(page.getByTestId('raqam-hisob')).toBeVisible();
    await expect(page.getByTestId('raqam-qadam-3')).toContainText('ИТОГО-3');
    await page.getByTestId('raqam-hisob').scrollIntoViewIfNeeded();
    await page.screenshot({ path: `D:\\Dev\\isbot-ekran\\raqam-hisob-${o.nom}.png` });
  });
}