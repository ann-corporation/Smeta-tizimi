/**
 * MAYDON YO'LI telefonda (390 px), boshidan oxirigacha, haqiqiy brauzer + shlyuz + SQL, uydirma ma'lumot:
 *   prorab odam biriktiradi -> brigada tuzadi va naryad beradi -> brigadir davomat yozadi va «Bajardim» deydi -> prorab ulushni saqlaydi ->
 *   usta va brigadir imzolaydi -> prorab qabul qiladi -> ishchi o'z ulushini ko'radi.
 * Qadamlar ketma-ket (serial): har biri oldingisining natijasidan boshlanadi. Har qadamda ekran surati qoladi (test-results).
 */
import type { Page } from '@playwright/test';
import { test, expect, biriktir, kir, sog, matn, type Kuzatuv, type Sahna } from './yordam';

const TEL = { width: 390, height: 844 };
type Odamlar = Record<string, number>;
const odamlar = (S: Sahna) => (S.K as unknown as { u: Odamlar }).u;
const bugun = () => new Date(Date.now() + 5 * 3600e3).toISOString().slice(0, 10);

let nn = 0;
async function surat(page: Page, nom: string) { nn += 1; const b = await page.screenshot({ path: test.info().outputPath(`${String(nn).padStart(2, '0')}-${nom}.png`) }); await test.info().attach(nom, { body: b, contentType: 'image/png' }); }
/** Telefon: sahifa yon tomonga surilmaydi, bosiladigan narsa ekrandan chiqib qolmaydi. */
async function sigadi(page: Page) {
  const o = await page.evaluate(() => ({ s: document.documentElement.scrollWidth, w: document.documentElement.clientWidth,
    kesik: [...document.querySelectorAll<HTMLElement>('main :is(button, input, select), [role="dialog"] :is(button, input, select)')].filter((e) => { const r = e.getBoundingClientRect(); if (r.width === 0 || r.right <= innerWidth + 1) return false;
      for (let p = e.parentElement; p; p = p.parentElement) if (/auto|scroll/.test(getComputedStyle(p).overflowX) && p.scrollWidth > p.clientWidth + 1 && p.tagName !== 'BODY' && p.tagName !== 'HTML') return false; return true; }).map((e) => (e.getAttribute('aria-label') ?? e.textContent ?? '').trim().slice(0, 40)) }));
  expect.soft(o.s, 'sahifa ekrandan chiqmaydi').toBeLessThanOrEqual(o.w + 1); expect.soft(o.kesik, 'tugma va maydonlar ekranda').toEqual([]);
}
/** Rol nomidan o'qish/yozish (qadam natijasini server bilan solishtirish uchun). */
async function yoz(k: Kuzatuv, S: Sahna, amal: string, b: Record<string, unknown>) {
  const r = await k.page.request.post('/api/sb-yoz', { data: { amal, kompaniya_id: S.K.id, operation_id: crypto.randomUUID(), ...b } }); const j = await r.json() as { ok?: boolean } & Record<string, unknown>;
  expect(j.ok, `${amal}: ${JSON.stringify(j).slice(0, 300)}`).toBe(true); return j;
}
async function soro(k: Kuzatuv, S: Sahna, nom: string, b: Record<string, unknown>) {
  const j = await (await k.page.request.post('/api/sb', { data: { soro: nom, kompaniya_id: S.K.id, ...b } })).json() as { natija?: Record<string, unknown> }; return (j.natija ?? j) as Record<string, unknown>;
}

async function soroJadval(k: Kuzatuv, S: Sahna, jadval: string, filtr: string, ustunlar: string) {
  return (await (await k.page.request.post('/api/sb', { data: { jadval, filtr, ustunlar, kompaniya_id: S.K.id } })).json() as { qatorlar: Record<string, unknown>[] }).qatorlar;
}

test.describe('maydon yo‘li telefonda', () => {
  test.describe.configure({ mode: 'serial', retries: 0 });
  test.use({ viewport: TEL, hasTouch: true, isMobile: true });

  test('tayyorlov: kadrlar odamlarni ro‘yxatga oladi, rahbar prorabni biriktiradi', async ({ k, S }) => {
    await biriktir(k, S, 'prorab');
    await kir(k, 'K', 'kadr', '/admin');
    for (const [ism, rol] of [['Brigadir Ali', 'brigadir'], ['Usta Vali', 'usta'], ['Ishchi Gani', 'ishchi']])
      await yoz(k, S, 'hr_xodim_saqla_v1', { profil: { ism, lavozim: rol, foydalanuvchi_id: odamlar(S)[rol], rol, grafik: 6, baza_turi: 'donabay', baza_summa: 0, qabul_sana: '2026-01-01' }, obyektlar: [{ obyekt_id: S.o, ulush_foiz: 100 }] });
  });

  test('tayyorlov: PTO mehnati bor ish qo‘shadi', async ({ k, S }) => {
    // Sahnadagi mehnatli yagona ish (Beton quyish) oldingi sinovlarda tugatiladi; brigadaga taklif qilinadigan ish kerak.
    await kir(k, 'K', 'pto', '/admin'); const b = (S as unknown as { bolim: number }).bolim;
    const v = await soroJadval(k, S, 't2_qator', `id=eq.${b}`, 'id,versiya');
    await yoz(k, S, 'ish_abc_saqla_v1', { obyekt_id: S.o, command: 'additional', ota_qator_id: b, kutilgan_versiya: v[0]?.versiya, sabab: 'sinov', ish: { nom: 'Suvoq', birlik: 'm2', hajm: 10, kod: 'S-SUVOQ' }, resurslar: [{ nom: 'Ishchi', birlik: 'soat', norma: 2, kat: 'ЧЕЛ', narx: 10000 }] });
  });

  test('1. prorab o‘z obyektiga odam biriktiradi', async ({ page, k, S }) => {
    await kir(k, 'K', 'prorab', `/q/bosh?o=${S.o}`);
    await page.getByTestId('obyekt-odam-tugma').click();
    const oyna = page.getByTestId('obyekt-odam-oyna'); await expect(oyna).toBeVisible();
    for (const rol of ['usta', 'brigadir', 'ishchi']) {
      const nom = `Sinov K ${rol}`; const bor = page.getByTestId('odam-biriktirilgan').getByText(nom, { exact: true });
      const nomzod = page.getByTestId('odam-nomzodlar').getByRole('button').filter({ hasText: nom }); await expect(bor.or(nomzod)).toBeVisible(); // usta oldingi sinovda biriktirilgan bo'lishi mumkin
      if (await nomzod.isVisible()) await nomzod.click();
      await expect(bor).toBeVisible();
    }
    await surat(page, 'prorab-odam-biriktirdi'); await sigadi(page); await sog(k);
  });

  test('2. prorab brigada tuzadi va naryad beradi', async ({ page, k, S }) => {
    test.setTimeout(90_000);
    await kir(k, 'K', 'prorab', '/admin/hr?tab=brigada');
    const s = page.getByTestId('hr-brigada'); await expect(s).toBeVisible();
    await s.getByLabel('Yangi brigada nomi').fill('Beton'); await s.getByLabel('Brigadir', { exact: true }).selectOption({ label: 'Brigadir Ali' });
    await s.getByRole('button', { name: 'Brigada yaratish' }).click();
    await expect(s.getByText(/Tarkib · Beton/)).toBeVisible();
    for (const ism of ['Brigadir Ali', 'Usta Vali', 'Ishchi Gani']) { await s.getByLabel('A’zo qo‘shish').selectOption({ label: ism }); await expect(s.getByRole('button', { name: `${ism}ni brigadadan chiqarish` })).toBeVisible(); }
    await surat(page, 'prorab-brigada'); await sigadi(page);

    const y = page.getByTestId('hr-yangi-naryad'); await y.getByLabel('Obyekt').selectOption({ label: 'Sinov obyekt' });
    await y.getByRole('button', { name: 'Taklif qilish' }).click();
    await y.getByRole('checkbox').first().check(); await surat(page, 'prorab-naryad-taklif'); await sigadi(page);
    await y.getByRole('button', { name: /Naryad berish/ }).click();
    await expect(s.getByText(/N-\d{4}-\d+/).first()).toBeVisible();
    await surat(page, 'prorab-naryad-berildi'); await sigadi(page); await sog(k, 'naryad_yoz_v1');
  });

  test('3. brigadir davomat yozadi va ishni «Bajardim» deydi', async ({ page, k }) => {
    await kir(k, 'K', 'brigadir', '/admin/bugun');
    await page.getByRole('button', { name: 'Sinov obyekt' }).click();
    await page.getByRole('button', { name: 'Davomat' }).click();
    for (const ism of ['Brigadir Ali', 'Usta Vali', 'Ishchi Gani']) await expect(matn(page, ism)).toBeVisible();
    await surat(page, 'brigadir-davomat');
    await page.getByRole('button', { name: /Qolgan 3 kishi keldi/ }).click();
    await expect(page.getByTestId('tabel-sanoq')).toContainText('Keldi: 3'); await expect(page.getByTestId('usta-navbat')).toHaveCount(0);
    await surat(page, 'brigadir-davomat-yozildi'); await sigadi(page); await sog(k, 'hr_tabel_saqla_v1');
    await page.getByTestId('usta-bugun').getByRole('button', { name: 'Orqaga' }).click();
    const nar = page.getByTestId('usta-naryadlar'); await expect(nar).toBeVisible(); await surat(page, 'brigadir-naryad');
    await nar.getByRole('button', { name: /Bajardim/ }).first().click(); await surat(page, 'brigadir-bajardim-oyna'); await sigadi(page);
    await page.getByRole('button', { name: /Prorabga yuborish|Hammasi tugadi|Yuborish/ }).last().click();
    await expect(page.getByTestId('usta-naryad-holat').first()).toContainText('prorab qabulini kutmoqda'); await sog(k, 'naryad_usta_bajarildi_v1');
  });

  test('4. prorab ulushni taqsimlaydi va saqlaydi', async ({ page, k }) => {
    await kir(k, 'K', 'prorab', '/admin/hr?tab=brigada');
    await page.getByRole('button', { name: 'Taqsimlash' }).first().click();
    await expect(page.getByTestId('taqsim-azo')).toHaveCount(3);
    await page.getByRole('button', { name: /^Teng/ }).first().click(); await surat(page, 'prorab-taqsim'); await sigadi(page);
    await page.getByRole('button', { name: 'Taqsimotni saqlash' }).click();
    await expect(matn(page, /Bo‘lingan/)).toBeVisible(); await sog(k, 'maydon_naryad_taqsim_v1');
  });

  test('5. imzosiz qabul yopiq; usta va brigadir imzolaydi', async ({ page, k, S }) => {
    await kir(k, 'K', 'prorab', '/admin/hr?tab=brigada'); await page.getByRole('link', { name: 'Qabul va hisoblash' }).first().click();
    const h = page.getByTestId('naryad-imzo-holati'); await expect(h).toContainText('Usta: imzo kutilmoqda'); await expect(h).toContainText(/Brigadir Sinov K brigadir: imzo kutilmoqda/);
    await expect(page.getByRole('button', { name: 'Qabul qilish (prorab)' })).toBeDisabled(); await h.scrollIntoViewIfNeeded(); await surat(page, 'prorab-imzo-kutadi'); await sigadi(page);
    for (const rol of ['usta', 'brigadir']) {
      await kir(k, 'K', rol, '/admin/bugun'); await page.getByRole('button', { name: 'Sinov obyekt' }).click();
      const im = page.getByTestId('usta-imzo'); await expect(im).toBeVisible(); await surat(page, `${rol}-imzo`); await sigadi(page);
      await im.getByRole('button', { name: 'Imzolayman' }).click(); await expect(im).toHaveCount(0); await sog(k, 'maydon_naryad_imzo_v1');
    }
    await kir(k, 'K', 'prorab', `/admin/maydon?tab=brigada&obyekt=${S.o}`);
    const q = page.getByTestId('imzo-qator').first(); await expect(q).toContainText('✓ Master'); await expect(q).toContainText('✓ Brigadir');
    await q.scrollIntoViewIfNeeded(); await surat(page, 'prorab-imzolar'); await sigadi(page); await sog(k);
  });

  test('6. prorab naryadni qabul qiladi', async ({ page, k }) => {
    await kir(k, 'K', 'prorab', '/admin/hr?tab=brigada');
    await page.getByRole('link', { name: 'Qabul va hisoblash' }).first().click();
    const tugma = page.getByRole('button', { name: 'Qabul qilish (prorab)' }); await tugma.scrollIntoViewIfNeeded(); await surat(page, 'prorab-qabul'); await sigadi(page);
    await tugma.click(); await expect(tugma).toHaveCount(0); await surat(page, 'prorab-qabul-qilindi'); await sog(k, 'naryad_yoz_v1');
  });

  test('7. ishchi o‘z ulushini ko‘radi, birovnikini emas', async ({ page, k, S }) => {
    for (const rol of ['ishchi', 'usta', 'brigadir']) {
      await kir(k, 'K', rol, '/admin/hr?tab=men');
      const m = await soro(k, S, 'hr_men_v1', { oy: bugun().slice(0, 7) }); const ulush = Number(m.naryad_ulush); expect(ulush, `${rol} ulushi`).toBeGreaterThan(0);
      const butunSom = Math.trunc(ulush).toLocaleString('ru-RU').replace(/\s/g, ' ');
      await expect(page.getByTestId('hr-men')).toBeVisible(); await expect.poll(async () => (await page.getByTestId('hr-men').innerText()).replace(/\s+/g, ' ')).toContain(butunSom);
      const t = (await page.getByTestId('hr-men').innerText()).replace(/\s+/g, ' '); expect.soft(/Donabay \(naryad\) 0(?![\d,])/.test(t), 'kartada 0 turmaydi').toBe(false);
      await surat(page, `${rol}-oyligi`); await sigadi(page); await sog(k, 'hr_men_v1');
    }
  });
});
