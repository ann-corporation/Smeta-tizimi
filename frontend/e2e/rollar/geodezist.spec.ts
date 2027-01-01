/**
 * GEODEZIST YO'LI telefonda (390 px), boshidan oxirigacha, haqiqiy brauzer + shlyuz + SQL, uydirma ma'lumot:
 *   syomka (setka) -> hajm -> smeta ishiga bog'lash va prorabga taklif -> prorab tasdig'i -> faktda -> geodezist natijani ko'radi ->
 *   keyingi syomka -> prorab sabab bilan rad etadi -> geodezist sababni o'qib qayta yuboradi -> cho'kish kuzatuvi (bittasi internetsiz).
 * Smeta ishi «1000 m3» birlikda: kichik hajm (37,5 m³ = 0,0375) ekranlarda yaxlitlanib boshqa songa aylanmasligi ham shu yerda tekshiriladi.
 */
import type { Page } from '@playwright/test';
import { test, expect, biriktir, bugun, kir, norm, pulsiz, sigadi, sog, soro, soroJadval, surat, TEL, yoz, type Kuzatuv, type Sahna } from './yordam';

const ISH = 'Kotlovan qazish';
const maydon = (x: ReturnType<Page['getByTestId']>, nom: string) => x.getByLabel(nom, { exact: true });
const fakt = async (k: Kuzatuv, S: Sahna) => ((await soro(k, S, 'aosr_ijro_geodezist_hajm_v1', { obyekt_id: S.o })).ishlar as { nom: string; fakt_hajm: number }[]).find((x) => x.nom === ISH)?.fakt_hajm;
async function hajmOch(page: Page, k: Kuzatuv) {
  await kir(k, 'K', 'geodezist', '/admin/bugun'); await expect(page.getByTestId('geodezist-uyi')).toBeVisible(); await expect(page.getByRole('heading', { name: 'Sinov obyekt' })).toBeVisible();
  await page.getByRole('button', { name: 'Syomkadan hajm' }).click(); await expect(page.getByTestId('hajm-bolimi')).toBeVisible();
}
async function asbobYoz(f: ReturnType<Page['getByTestId']>) {
  await maydon(f, 'Nomi (taxeometr, nivelir)').fill('Leica TS16'); await maydon(f, 'Zavod raqami').fill('123'); await maydon(f, 'Qiyoslangan sana').fill(bugun(-100)); await maydon(f, 'Amal qilish muddati').fill(bugun(200));
}
/** Hisobni «Kotlovan qazish» ga taklif qiladi (karta ochiq). */
async function taklif(page: Page, joy: string, nom: string) {
  const karta = page.getByTestId('hajm-karta').filter({ hasText: joy }).first(); await karta.getByRole('button', { name: 'Smeta ishiga bog‘lash' }).click();
  const b = karta.getByTestId('ishga-boglash'); await b.getByRole('button', { name: new RegExp(ISH) }).click(); await expect(b.getByTestId('solishtirish')).toBeVisible(); await surat(page, nom, true); await sigadi(page);
  await b.getByRole('button', { name: 'Prorabga fakt deb taklif qilish' }).click(); return karta;
}
async function prorabTaklifi(page: Page, k: Kuzatuv, S: Sahna) {
  await kir(k, 'K', 'prorab', `/admin/maydon?tab=bugun&obyekt=${S.o}`);
  const q = page.getByTestId('usta-tasdiq-kutilmoqda').getByRole('listitem').filter({ hasText: ISH }); await expect(q).toBeVisible(); return q;
}

test.describe('geodezist yo‘li telefonda', () => {
  test.describe.configure({ mode: 'serial', retries: 0 });
  test.use({ viewport: TEL, hasTouch: true, isMobile: true });

  test('tayyorlov: rahbar biriktiradi, PTO yer ishini qo‘shadi', async ({ k, S }) => {
    await biriktir(k, S, 'prorab'); await biriktir(k, S, 'geodezist');
    await kir(k, 'K', 'pto', '/admin'); const b = (S as unknown as { bolim: number }).bolim;
    await expect(async () => { // bo'limga parallel sinov ham ish qo'shadi: versiya o'zgarsa qayta o'qiladi
      const v = await soroJadval(k, S, 't2_qator', `id=eq.${b}`, 'id,versiya');
      await yoz(k, S, 'ish_abc_saqla_v1', { obyekt_id: S.o, command: 'additional', ota_qator_id: b, kutilgan_versiya: v[0]?.versiya, sabab: 'sinov', ish: { nom: ISH, birlik: '1000 m3', hajm: 1, kod: 'S-KOTLOVAN' }, resurslar: [{ nom: 'Ishchi', birlik: 'soat', norma: 2, kat: 'ЧЕЛ', narx: 10000 }] });
    }).toPass({ timeout: 20_000 });
  });

  test('1. geodezist syomkani yozadi, hajm shu zahoti chiqadi', async ({ page, k }) => {
    await kir(k, 'K', 'geodezist', '/admin/bugun'); await expect(page.getByTestId('geodezist-uyi')).toBeVisible(); await k.tin(); await surat(page, 'geodezist-uy', true); await sigadi(page); await pulsiz(page);
    await page.getByRole('button', { name: 'Syomkadan hajm' }).click(); await expect(page.getByTestId('hajm-bolimi')).toBeVisible(); await surat(page, 'hajm-usullar', true); await sigadi(page);
    await page.getByRole('button', { name: /Kvadratlar/ }).click(); const f = page.getByTestId('hajm-forma');
    await f.getByRole('button', { name: 'Ustun −1' }).click(); await f.getByRole('button', { name: 'Qator −1' }).click();
    await maydon(f, 'Joyi').fill('Kotlovan, 1-qism'); await maydon(f, 'Qadam X, m').fill('10'); await maydon(f, 'Qadam Y, m').fill('10');
    for (const [t, h2] of [['1-1', '99,6'], ['1-2', '99,7'], ['2-1', '99,6']]) { await maydon(f, `${t} H1`).fill('100'); await maydon(f, `${t} H2`).fill(h2); }
    await maydon(f, '2-2 H1').fill('100'); const n = f.getByTestId('hajm-korinish'); await expect(n).toContainText('Otmetka yozilmagan'); await surat(page, 'setka-chala', true); // yozilmagani 0 emas
    await maydon(f, '2-2 H2').fill('99,6'); await expect(n).toContainText('37,5 m³');
    await expect(page.getByTestId('hajm-saqla')).toBeDisabled(); await maydon(f, 'Syomka sanasi').fill(bugun(-2));
    await asbobYoz(f);
    await expect(page.getByTestId('hajm-saqla')).toBeEnabled(); await surat(page, 'setka-toliq', true); await sigadi(page);
    await page.getByTestId('hajm-saqla').click(); await expect(page.getByTestId('hajm-karta').filter({ hasText: 'Kotlovan, 1-qism' })).toContainText('37,5 m³'); await surat(page, 'hajm-karta', true); await sigadi(page); await sog(k, 'aosr_ijro_hajm_yoz_v1');
  });

  test('2. geodezist hajmni smeta ishiga bog‘lab prorabga yuboradi', async ({ page, k, S }) => {
    await hajmOch(page, k); const f0 = await fakt(k, S); const karta = await taklif(page, 'Kotlovan, 1-qism', 'ishga-boglash');
    await expect(karta.getByTestId('hajm-bog')).toContainText('Prorab tasdig‘ini kutmoqda'); await expect(karta.getByTestId('hajm-bog')).toContainText('0,0375 × 1000 m3'); await surat(page, 'taklif-ketdi', true); await sigadi(page);
    expect(await fakt(k, S), 'taklif faktni o‘zgartirmaydi').toBe(f0); await pulsiz(page); await sog(k, 'aosr_ijro_hajm_holat_v1');
  });

  test('3. prorab ko‘radi va tasdiqlaydi, hajm faktga o‘tadi', async ({ page, k, S }) => {
    const q = await prorabTaklifi(page, k, S); await expect(q).toContainText('0,0375 × 1000 m³ = 37,5 m³'); await expect(q).toContainText('Kotlovan, 1-qism'); await expect(q).toContainText('Sinov K geodezist');
    await q.scrollIntoViewIfNeeded(); await surat(page, 'prorab-taklif'); await sigadi(page);
    await q.getByRole('button', { name: 'Tasdiqlash', exact: true }).click(); await expect(q).toHaveCount(0); await sog(k, 'usta_fakt_qaror_v1');
    await hajmOch(page, k); expect(await fakt(k, S)).toBeCloseTo(0.0375, 6); await expect(page.getByTestId('hajm-bog')).toContainText('Faktga yozildi'); await surat(page, 'geodezist-faktda', true); await sigadi(page); await sog(k);
  });

  test('4. keyingi syomka: prorab rad etadi, geodezist sababni ko‘rib qayta yuboradi', async ({ page, k, S }) => {
    await hajmOch(page, k); await page.getByTestId('hajm-karta').filter({ hasText: 'Kotlovan, 1-qism' }).getByRole('button', { name: 'Keyingi syomka' }).click();
    const f = page.getByTestId('hajm-forma'); await expect(maydon(f, '1-1 H1')).toHaveValue('99,6'); await expect(maydon(f, '1-1 H2')).toHaveValue(''); await maydon(f, 'Joyi').fill('Kotlovan, 2-syomka');
    for (const t of ['1-1', '1-2', '2-1', '2-2']) await maydon(f, `${t} H2`).fill('99'); await expect(f.getByTestId('hajm-korinish')).toContainText('62,5 m³'); await surat(page, 'keyingi-syomka', true); await sigadi(page);
    await page.getByTestId('hajm-saqla').click(); const karta = await taklif(page, 'Kotlovan, 2-syomka', 'keyingi-boglash'); await expect(karta.getByTestId('hajm-bog')).toContainText('0,0625'); await sog(k);

    const q = await prorabTaklifi(page, k, S); await q.getByRole('button', { name: 'Rad etish' }).click(); const oyna = page.getByRole('alertdialog'); await oyna.getByTestId('matn-sorov').fill('Shimoliy burchak hali qazilmagan'); await surat(page, 'prorab-rad');
    await oyna.getByRole('button', { name: 'Rad etish' }).click(); await expect(q).toHaveCount(0); await sog(k, 'usta_fakt_qaror_v1');

    await hajmOch(page, k); const k2 = page.getByTestId('hajm-karta').filter({ hasText: 'Kotlovan, 2-syomka' }); await expect(k2).toContainText('Prorab rad etdi'); await expect(k2).toContainText('Shimoliy burchak hali qazilmagan'); await surat(page, 'rad-sababi', true); await sigadi(page);
    await taklif(page, 'Kotlovan, 2-syomka', 'qayta-taklif'); await expect(k2).toContainText('Prorab tasdig‘ini kutmoqda');
    const q2 = await prorabTaklifi(page, k, S); await q2.getByRole('button', { name: 'Tasdiqlash', exact: true }).click(); await expect(q2).toHaveCount(0);
    await kir(k, 'K', 'geodezist', '/admin/bugun'); expect(await fakt(k, S), 'ikki syomka jami 100 m³').toBeCloseTo(0.1, 6); await sog(k);
  });

  test('5. rasmiy vedomost telefonda ochiladi', async ({ page, k }) => {
    await hajmOch(page, k); const karta = page.getByTestId('hajm-karta').filter({ hasText: 'Kotlovan, 1-qism' }); await karta.getByRole('button', { name: 'Rasmiy ko‘rinish' }).click();
    await expect(karta.getByText(/ВЕДОМОСТЬ ПОДСЧЁТА/).first()).toBeVisible(); await surat(page, 'vedomost', true); await sigadi(page); await sog(k);
  });

  test('6. cho‘kish kuzatuvi: marka, birinchi o‘lchov, ikkinchisi internetsiz', async ({ page, k }) => {
    await kir(k, 'K', 'geodezist', '/admin/bugun'); await page.getByRole('button', { name: 'Cho‘kish kuzatuvi' }).click(); const b = page.getByTestId('chokish-bolimi'); await expect(b).toBeVisible();
    await b.getByRole('button', { name: 'Marka qo‘shish' }).click(); const mf = page.getByTestId('marka-forma'); await maydon(mf, 'Marka nomlari (vergul bilan)').fill('M1, M2'); await maydon(mf, 'Loyihadagi chegara, mm').fill('10'); await maydon(mf, 'Qaysi varaqdan').fill('KJ-3');
    await surat(page, 'marka-forma', true); await sigadi(page); await mf.getByRole('button', { name: 'Saqlash' }).click(); await expect(page.getByTestId('marka')).toHaveCount(2);
    const olchov = async (sana: string, m1: string, m2: string, yangiTelefon = false) => { // asbob faqat birinchi marta yoziladi
      await b.getByRole('button', { name: 'Yangi o‘lchov' }).click(); const f = page.getByTestId('sikl-forma'); await maydon(f, 'Sana').fill(sana); await maydon(f, 'Qaysi reperdan').fill('Rp-1');
      await maydon(f, 'M1 otmetkasi, m').fill(m1); if (m2) await maydon(f, 'M2 otmetkasi, m').fill(m2); if (yangiTelefon) await asbobYoz(f); await expect(page.getByTestId('sikl-saqla')).toBeEnabled(); return f;
    };
    await olchov(bugun(-1), '100', '100', true); await surat(page, 'sikl-1', true); await sigadi(page); await page.getByTestId('sikl-saqla').click(); await expect(page.getByTestId('sikl')).toHaveCount(1);
    const f2 = await olchov(bugun(), '99,988', ''); await expect(f2).toContainText('chegaradan oshdi'); await page.context().setOffline(true); await page.getByTestId('sikl-saqla').click();
    await expect(page.getByTestId('geodezist-navbat')).toBeVisible(); await surat(page, 'internetsiz', true); await sigadi(page);
    await page.context().setOffline(false); await expect(page.getByTestId('geodezist-navbat')).toHaveCount(0); await expect(page.getByTestId('sikl')).toHaveCount(2); await expect(page.getByTestId('chokish-oshgan')).toContainText('M1');
    await expect(page.getByTestId('marka').filter({ hasText: 'M2' })).toContainText('Ikkinchi o‘lchov kerak'); await surat(page, 'chokish-oshgan', true); await sigadi(page); await pulsiz(page);
    await b.getByRole('button', { name: 'Rasmiy ko‘rinish' }).click(); await surat(page, 'chokish-vedomost', true); await sigadi(page);
    expect(norm(await b.innerText())).not.toMatch(/NaN|undefined|null/);
  });

  test('7. laborant shu bo‘limni faqat o‘qiydi', async ({ page, k, S }) => {
    await biriktir(k, S, 'laborant'); await kir(k, 'K', 'laborant', `/admin/maydon?tab=geodezist&obyekt=${S.o}`);
    const o = page.getByRole('region', { name: 'O‘lchov va hisob' }); await o.getByRole('button', { name: 'Syomkadan hajm' }).click(); await expect(page.getByTestId('hajm-karta').first()).toBeVisible();
    await expect(o.getByRole('button', { name: /Kvadratlar|bog‘lash|Keyingi syomka|Bekor qilish/ })).toHaveCount(0); await surat(page, 'laborant-oqiydi', true);
  });
});
