/**
 * HAR ROLNING ASOSIY SAHIFALARI haqiqiy shlyuz va SQL ustida: ochiladi, asosiy so'rovi rad etilmaydi, sahnadagi raqam ko'rinadi,
 * ruxsatsiz sahifa ma'lumot o'rniga rad ko'rsatadi, pul ko'rmaydigan rolda summa chiqmaydi.
 * Ma'lum nuqson: `nuqson` — hozir YIQILISHI kutiladi (test.fail); tuzatilgach sinov yiqiladi, shunda belgini olib tashlang.
 */
import { test, expect, kir, sog, pulsiz, matn, butun, bormi, RUXSAT_YOQ, type Sahna } from './yordam';
import { PUL, ROLLAR } from './royxat';

const almash = (y: string, S: Sahna) => y.replace('{o}', String(S.o)).replace('{aB}', String(S.aloqa.B)).replace('{aT}', String(S.aloqa.T));

for (const r of ROLLAR) {
  test.describe(`${r.komp}/${r.rol}`, () => {
    test('kirgach «Mening ishim» ochiladi', async ({ page, k }) => {
      await kir(k, r.komp, r.rol);
      await expect(page).toHaveURL(/\/q\/bosh/);
      await expect(matn(page, 'Mening ishim')).toBeVisible();
      await expect(matn(page, 'Tez amallar')).toBeVisible();
      for (const b of r.bosh) await expect.soft(page.locator('main').getByRole('link', { name: b, exact: true }).filter({ visible: true }).first(), `tez havola: ${b}`).toBeVisible();
      await sog(k); if (r.pulsiz) await pulsiz(page);
    });

    for (const s of r.sahifalar) {
      test(s.nom, async ({ page, k, S }) => {
        if (s.nuqson) { test.fail(true, s.nuqson); test.info().annotations.push({ type: 'nuqson', description: s.nuqson }); }
        const kut = s.nuqson ? { timeout: 8_000 } : undefined;
        await kir(k, r.komp, r.rol, almash(s.yol, S));
        await expect(page.getByTestId('nativ-nom')).toBeVisible();
        if (s.rad) {
          await expect(page.getByRole('alert').filter({ hasText: RUXSAT_YOQ })).toBeVisible();
          await k.tin(); const t = await butun(page);
          for (const p of ['Beton quyish', ...Object.values(PUL)]) expect.soft(t.includes(p), `rad ekranida ma‘lumot yo‘q: ${p}`).toBe(false);
          expect.soft(k.xato).toEqual([]); expect.soft(k.besh()).toEqual([]); return;
        }
        if (s.och) await page.locator('main summary').filter({ hasText: s.och }).first().click();
        for (const m of s.kor ?? []) await expect(matn(page, m), `ko‘rinadi: ${m}`).toBeVisible(kut);
        await sog(k, s.asosiy);
        if (s.radsiz) expect.soft(k.rad().map((j) => `${j.status} ${j.nom}`), 'rad etilgan so‘rov yo‘q').toEqual([]);
        if (s.yoq?.length || r.pulsiz) { const t = await butun(page); for (const y of s.yoq ?? []) expect.soft(bormi(t, y), `ko‘rinmasin: ${y}`).toBe(false); }
        if (r.pulsiz) await pulsiz(page);
      });
    }
  });
}
