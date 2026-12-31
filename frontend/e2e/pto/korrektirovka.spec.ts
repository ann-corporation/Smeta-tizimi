import { test, expect, type Page } from '@playwright/test';
import { mockBffOrnat, OBYEKT_ID } from './mock-bff';
import { ptoSozlama } from './handlers';

/**
 * «Qurilgan, lekin smetada yo'q» ishdan qo'shimcha kelishuvgacha va F-2 ogohlantirishi (kompyuter va telefon o'lchamida).
 * Soxta server; hisob va qoidalar supabase/tests/korrektirovka-pglite.mjs da haqiqiy funksiyalar bilan tekshiriladi. Ma'lumot sintetik.
 */
type Satr = Record<string, unknown> & { id: number };
function sozlama() {
  const s = ptoSozlama();
  const k = { id: 1, raqam: 'K-1', sana: '2026-12-01', nom: 'Smetaga kirmagan ishlar', izoh: null, holat: 'qoralama', versiya: 1, kelishgan_kim: null as string | null, kelishuv_sana: null as string | null, kelishuv_hujjat_id: null, kelishuv_hujjat_nom: null, ds: null as unknown };
  let bor = false; let satrlar: Satr[] = [];
  const paket = { qqs_bilan: 1_120_000, qqs: 120_000, ustamali: 1_000_000, ustamasiz: 900_000, qqs_foiz: 12, ustamasiz_qism: 0, kesim: { chel: 0, mash: 0, mat: 900_000, ob: 0, subpudrat: 0, svod: 0, ustamasiz: 0, nomalum: 0 }, soat: { chel: 0, mash: 0, mashinist: 0 }, subpudratchilar: [], narxsiz_soni: 0, qator_soni: 1 };
  const DS = { id: 5, shartnoma_id: 3, tur: 'ds', raqam: '2', sana: '2026-06-15', jami_nds_bilan: 50_000_000, izoh: null, olindi: true, joriy: true, mos: true };
  const shartnoma = { shartnoma_id: 3, jami_nds_bilan: 50_000_000, boshqa_soni: 0, boshqa_nds_bilan: null, qismlar: [{ ...DS, id: 3, tur: 'shartnoma', raqam: 'SH-1', sana: '2026-01-10', izoh: 'Oldingi yil shartnomasi alohida', olindi: false, joriy: false }, DS] };
  const NOM = { tur: 'qoshimcha', qator_id: 901, kod: 'Е06-01', nom: 'Sinov: qo‘shimcha tirgak devori', birlik: 'm3', bolim: 'Sinov bo‘limi', smeta_hajm: null, yozilgan_hajm: 12, fakt_hajm: 12, f2_hajm: 0, paketda: 0, taklif_hajm: 12, asl_qator_id: null, asl_nom: null, asl_farq_hajm: null, sabab: null, hujjat_id: null, hujjat_nom: null, aosr_soni: 1 };
  const OSHGAN = { ...NOM, tur: 'oshgan', qator_id: 902, nom: 'Sinov: qazish ishlari', smeta_hajm: 100, yozilgan_hajm: 100, fakt_hajm: 140, taklif_hajm: 40, aosr_soni: 0 };
  s.soro.korrektirovka_nomzod_v1 = () => { const n = [NOM, OSHGAN].filter((x) => !satrlar.some((z) => z.qator_id === x.qator_id)); return { ok: true, soni: { qoshimcha: n.filter((x) => x.tur === 'qoshimcha').length, oshgan: n.filter((x) => x.tur === 'oshgan').length }, cheklandi: false, nomzodlar: n }; };
  s.soro.korrektirovka_ol_v1 = () => ({ ok: true, shartnoma, paketlar: bor ? [{ ...k, qator_soni: satrlar.length, qatorlar: satrlar,
    hisob: { qoshiladi: paket, ayriladi: null, jami: paket, narxsiz_soni: 0, smetasiz_soni: 0, toliq: true, qatorlar: Object.fromEntries(satrlar.map((x) => [x.id, { ustamasiz: 900_000 / satrlar.length, narxsiz: 0 }])) } }] : [] });
  // Smeta qatlami bu sinovda kerak emas: sahifa jamini daraxtdan ko'rsatadi.
  s.soro.smeta_ozgarish_qatlam_v1 = () => ({ ok: false, error: 'E2E_MOCK' });
  s.yoz.korrektirovka_yoz_v1 = (t) => {
    const m = t.malumot as Record<string, unknown>;
    if (t.korrektirovka_amal === 'yarat') bor = true;
    else {
      if (t.kutilgan_versiya !== k.versiya) return { ok: false, code: 'VERSIYA_ZIDDIYAT', error: 'eskirgan' };
      if (t.korrektirovka_amal === 'qator_qosh') satrlar = [...satrlar, ...(m.qatorlar as Record<string, unknown>[]).map((q, i) => ({ id: 11 + satrlar.length + i, tur: q.qator_id === 902 ? 'oshgan' : 'qoshimcha', asl_qator_id: null, asl_nom: null, asl_birlik: null, kod: 'Е06-01', birlik: 'm3', joy: null, asl_farq_hajm: null, sabab_tur: 'smetada_yoq', hujjat_nom: null, smeta_hajm: null, ...q }))];
      if (t.korrektirovka_amal === 'qator_tahrir') satrlar = satrlar.map((x) => (x.id === m.satr_id ? { ...x, ...m, id: x.id } : x));
      if (t.korrektirovka_amal === 'holat') Object.assign(k, { holat: m.holat, kelishgan_kim: m.kelishgan_kim ?? null, kelishuv_sana: m.kelishuv_sana ?? null });
      if (t.korrektirovka_amal === 'ds_bogla') k.ds = m.ds_id ? { id: 5, raqam: '2', sana: '2026-06-15', jami_nds_bilan: 50_000_000, holat: 'faol' } : null;
      k.versiya++;
    }
    return { ok: true, id: k.id, raqam: k.raqam, holat: k.holat, versiya: k.versiya };
  };
  s.jadvallar.t2_akt = [{ id: 30, akt_id: 30, obyekt_id: OBYEKT_ID, kompaniya_id: 7, tur: 'f2', raqam: '9', oy: '2026-12-01', holat: 'qoralama', lifecycle_status: 'draft', versiya: 1, qator_soni: 1, hujjat_jami: 1_000_000 }];
  s.soro.f2_ogoh_v1 = () => ({ ok: true, akt_id: 30, shu_f2_qqs_bilan: 3_000_000, tekshirilmadi: [], ogohlar: [
    { kod: 'SHARTNOMA_SUMMASI', kiritilgan_qqs_bilan: 50_000_000, f2_jami_qqs_bilan: 57_000_000, shu_f2_qqs_bilan: 3_000_000, farq_qqs_bilan: 7_000_000, obyekt_soni: 1, ...shartnoma },
    { kod: 'BOLIM_USTAMA', bolim_qator_id: 1, bolim: 'Sinov bezak ishlari', turi: 'svod', ustamasiz: 2_000_000, ustamali: 2_300_000, ustama: 300_000, manba: { fayl: 'sinov-svod.xlsx', varaq: 'свод', katak: 'O7' }, sabab: null },
    { kod: 'KELISHUVSIZ_ISH', soni: 1, yangi_soni: 1, oshgan_soni: 0, kutilmoqda_soni: 1, yangi_qqs_bilan: 1_120_000, qatorlar: [] }] });
  return s;
}
const yop = (page: Page) => page.getByRole('dialog').getByRole('button', { name: 'Keyinroq' }).click({ timeout: 2500 }).catch(() => undefined);
/** Hech narsa ekran enidan chiqib ketmaydi. */
const sigadi = (page: Page, id: string) => page.getByTestId(id).evaluate((el) => Math.round(el.getBoundingClientRect().right) <= innerWidth + 1 && document.documentElement.scrollWidth <= innerWidth + 1);

for (const [yol, en, boy] of [['/admin/holat', 1280, 800], ['/q/a/holat', 390, 844]] as const) {
  test(`korrektirovka: ro‘yxat → asos → kelishuv → bog‘lash (${en}px)`, async ({ page }, info) => {
    test.setTimeout(90_000);
    const xato: string[] = []; page.on('console', (m) => { if (m.type() === 'error') console.log('KONSOL', m.text().slice(0, 1500)); }); page.on('pageerror', (e) => xato.push(e.message));
    await page.setViewportSize({ width: en, height: boy });
    await mockBffOrnat(page, sozlama());
    await page.goto(`${yol}?obyekt=${OBYEKT_ID}&korrektirovka=1`); await yop(page);
    const quti = page.getByTestId('korrektirovka');
    await expect(quti.getByTestId('korr-nomzodlar')).toBeVisible();
    await quti.getByLabel('Sinov: qo‘shimcha tirgak devori').check();
    await page.screenshot({ path: info.outputPath(`korr-1-${en}.png`) });
    await quti.getByRole('button', { name: /Yangi korrektirovkaga qo‘shish/ }).click();
    const p = quti.getByTestId('korr-paket');
    await expect(p.getByRole('button', { name: 'Kelishuvga berish' })).toBeDisabled();
    await p.getByLabel('Asos', { exact: true }).fill('Texnik nazorat, 12-xat'); await p.getByLabel('Asos', { exact: true }).blur();
    await expect(p.getByRole('button', { name: 'Kelishuvga berish' })).toBeEnabled();
    expect(await sigadi(page, 'korr-paket')).toBe(true);
    await p.scrollIntoViewIfNeeded(); await page.screenshot({ path: info.outputPath(`korr-2-${en}.png`) });
    // Hujjat bepul ko'rinadi, yuklab olish yopiq.
    await p.getByRole('button', { name: 'Qo‘shimcha kelishuv matni' }).click();
    const oyna = page.getByTestId('hujjat-oyna');
    await expect(oyna.getByTestId('hujjat-varaq')).toHaveCount(2); await expect(oyna.getByText(/ВЕДОМОСТЬ ИЗМЕНЕНИЙ/).first()).toBeAttached(); await expect(oyna.getByTestId('hujjat-yuklab')).toBeDisabled();
    await page.screenshot({ path: info.outputPath(`korr-3-${en}.png`) });
    await oyna.getByRole('button', { name: 'Yopish' }).click();
    await p.getByRole('button', { name: 'Kelishuvga berish' }).click();
    await p.getByLabel('Buyurtmachidan kim kelishdi').fill('Sinov Vakili'); await p.getByRole('button', { name: 'Kelishildi deb belgilash' }).click();
    await expect(p.getByTestId('korr-yangi-jami')).toContainText('51 120 000');
    await page.screenshot({ path: info.outputPath(`korr-4-${en}.png`) });
    await p.getByLabel('Qo‘shimcha kelishuv', { exact: true }).selectOption('5'); await p.getByRole('button', { name: 'Bog‘lash' }).click();
    await expect(p.getByText('Bu ishlar kelishuv bilan qoplangan')).toBeVisible();
    expect(xato).toEqual([]);
  });
}

for (const [yol, en, boy] of [['/admin/f2-tarix', 1280, 800], ['/q/a/f2-tarix', 390, 844]] as const) {
  test(`F-2 tasdig‘idan oldin ogohlantirishlar ko‘rinadi (${en}px)`, async ({ page }, info) => {
    await page.setViewportSize({ width: en, height: boy });
    await mockBffOrnat(page, sozlama());
    await page.goto(`${yol}?obyekt=${OBYEKT_ID}&akt=30`); await yop(page);
    const o = page.getByTestId('f2-ogoh-SHARTNOMA_SUMMASI');
    await expect(o).toBeVisible(); await expect(o).toContainText('7 000 000'); await expect(o).toContainText('Oldingi yil shartnomasi alohida'); await expect(o).toContainText('kiritilmagan bo‘lishi mumkin');
    await expect(page.getByTestId('f2-ogoh-BOLIM_USTAMA')).toContainText('sinov-svod.xlsx, свод, O7');
    expect(await sigadi(page, 'f2-ogoh-SHARTNOMA_SUMMASI')).toBe(true);
    await o.scrollIntoViewIfNeeded(); await page.screenshot({ path: info.outputPath(`f2-${en}.png`) });
    await page.getByTestId('f2-ogoh-KELISHUVSIZ_ISH').getByRole('link').click();
    await expect(page.getByTestId('korr-nomzodlar')).toBeVisible();
  });
}
