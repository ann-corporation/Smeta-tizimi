import { test, expect } from '@playwright/test';
import { mockBffOrnat, KOMPANIYA_ID, OBYEKT_ID } from '../pto/mock-bff';
import { ptoSozlama } from '../pto/handlers';

/**
 * Raqamlar nazorati (e2e, soxta BFF): obyekt nazorati sahifasida tinch ro'yxat. Ma'lumot — SINTETIK.
 * Ekran suratlari D:\Dev\isbot-ekran\ ga (1280 va 390 px).
 */
const natija = {
  ok: true, obyekt_id: OBYEKT_ID, obyekt_nom: 'Sinov obyekti', hisoblandi: '2026-12-20T09:00:00Z',
  jami: { aktlar: 3, aktlar_mos: 1, aktlar_farq: 1, aktlar_solishtirib_bolmadi: 1, topilma_soni: 2, solishtirilmagan_soni: 1 },
  aktlar: [], obyekt: [],
  topilmalar: [
    { akt_id: 11, akt_raqam: 'A-1', oy: '2026-12-01', kod: 'resurs_norma', holat: 'farq', miqdor: 1500000, asos: null, sabab: 'resurs_norma_farq' },
    { akt_id: 12, akt_raqam: 'A-2', oy: '2026-11-01', kod: 'qogoz_jami', holat: 'farq', miqdor: -240.5, asos: null, sabab: 'qogoz_farq' },
    { akt_id: 13, akt_raqam: 'A-3', oy: '2026-10-01', kod: 'qogoz_jami', holat: 'solishtirib_bolmadi', miqdor: null, asos: null, sabab: 'qogoz_jami_yoq' },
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
    await expect(page.getByTestId('raqam-topilma')).toHaveCount(3);
    await expect(page.getByTestId('raqam-jami')).toHaveAttribute('data-yashil', '0');
    await expect(karta).toContainText('Solishtirib bo‘lmadi');
    await expect(karta.getByRole('link').first()).toHaveAttribute('href', `/admin/f2-tarix?obyekt=${OBYEKT_ID}&akt=11`);
    await karta.scrollIntoViewIfNeeded();
    await karta.screenshot({ path: `D:\\Dev\\isbot-ekran\\raqam-royxat-${o.nom}.png` });
    await page.screenshot({ path: `D:\\Dev\\isbot-ekran\\raqam-sahifa-${o.nom}.png` });
  });
}
