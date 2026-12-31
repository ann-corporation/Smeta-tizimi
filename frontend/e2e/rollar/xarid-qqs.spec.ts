/** TO'G'RIDAN-TO'G'RI XARID ekranda: QQS tanlovi (noma'lum ham), sana, kechikish, qisman qabul, qaytarish, qarz. Ikki tomon summasi har qadamda solishtiriladi. Telefon va kompyuter. */
import type { Page } from '@playwright/test';
import { test, expect, kir, norm, type Kuzatuv, type Sahna, type Komp } from './yordam';

type S2 = Sahna & { Y: { id: number; nom: string }; aloqa: Sahna['aloqa'] & { Y: number } };
const xulosa: string[] = [];
const ayt = (s: string) => { xulosa.push(s); console.log('@@ ' + s); };
/** Pul matni: minglik ajratgich uzilmas bo'shliq bo'lishi mumkin. */
const P = (x: string) => new RegExp(x.replace(/ /g, '\\s*'));
const OLCHAM = [['kompyuter', { width: 1366, height: 900 }], ['telefon', { width: 390, height: 844 }]] as const;

/** Rol nomidan server amali (sahna tayyorlash uchun): sahifaning o'z cookie'si bilan. */
async function amal(page: Page, k: Kuzatuv, komp: Komp | 'Y', rol: string, b: Record<string, unknown>, S: S2) {
  await kir(k, komp as Komp, rol, '/robots.txt');
  const r = await page.request.post('/api/sb-yoz', { data: { kompaniya_id: komp === 'Y' ? S.Y.id : S.K.id, operation_id: crypto.randomUUID(), ...b } });
  const j = await r.json() as Record<string, unknown> & { id?: number }; if (!r.ok() || j.ok === false) throw new Error(`${rol} ${String(b.amal)}: ${r.status()} ${JSON.stringify(j).slice(0, 300)}`);
  return j;
}

for (const [olcham, viewport] of OLCHAM) test.describe(olcham, () => {
  test.use({ viewport, actionTimeout: 15_000, ...(olcham === 'telefon' ? { isMobile: true, hasTouch: true, deviceScaleFactor: 2 } : {}) });
  test('buyurtma -> qisman qabul -> qaytarish -> qarz; noma\'lum QQS', async ({ page, k, S: s0 }, info) => {
    test.setTimeout(900_000); const S = s0 as S2; let n = 0; const nom = 'Sement ' + olcham; const qum = 'Qum ' + olcham;
    const surat = async (x: string) => {
      await k.tin(6_000); await expect(page.locator('main').last()).not.toBeEmpty({ timeout: 12_000 }).catch(() => ayt('   SAHIFA BO‘SH QOLDI')); n++; const f = `${olcham}-${String(n).padStart(2, '0')}-${x}`;
      await page.screenshot({ path: `yurish/${f}.png` }).catch(() => undefined);
      const t = await page.evaluate(() => ({ en: document.documentElement.scrollWidth, oyna: window.innerWidth, chiq: [...document.querySelectorAll<HTMLElement>('[role=dialog] button, [role=dialog] input, [role=dialog] select, main button, main input, main select')].filter((e) => { const r = e.getBoundingClientRect(); if (!r.width || (r.right <= window.innerWidth + 1 && r.left >= -1)) return false; for (let p = e.parentElement; p; p = p.parentElement) if (/(auto|scroll)/.test(getComputedStyle(p).overflowX)) return false; return true; }).slice(0, 6).map((e) => (e.getAttribute('aria-label') ?? e.textContent ?? '').trim().slice(0, 40)) }));
      ayt(`[${f}] kenglik ${t.en}/${t.oyna}${t.en > t.oyna + 1 ? ' TOSHDI' : ''}${t.chiq.length ? ' CHIQIB KETGAN: ' + t.chiq.join(' | ') : ''}`);
      const oy = page.getByRole('dialog').last(); let m = norm(await (await oy.isVisible().catch(() => false) ? oy : page.locator('main').last()).innerText({ timeout: 3_000 }).catch(() => '')); if (!m) m = `[main bo‘sh; ${page.url()}] ` + norm(await page.locator('body').innerText().catch(() => ''));
      ayt(`   matn: ${m.length > 2600 ? m.slice(0, 200) + ' … ' + m.slice(-2300) : m}`);
      const yomon = [...k.xato, ...k.javob.filter((j) => j.status >= 400).map((j) => `${j.status} ${j.nom} -> ${j.tana.slice(0, 140)}`)]; if (yomon.length) ayt('   xato: ' + [...new Set(yomon)].join(' || ').slice(0, 900));
    };
    const qadam = async (x: string, f: () => Promise<void>) => { try { await f(); ayt(`OK ${olcham}: ${x}`); } catch (e) { ayt(`YIQILDI ${olcham}: ${x}: ${String((e as Error).message).split('\n').slice(0, 4).join(' ').slice(0, 500)}`); await surat('yiqildi'); expect.soft(null, x).not.toBeNull(); } };
    const zayavka = async (m: string, miqdor: number, birligi: string) => {
      const z = (await amal(page, k, 'K', 'prorab', { amal: 'zayavka_sorov_v1', obyekt_id: S.o, nomi: m, miqdor, birligi, kerak_sana: '2027-02-10' }, S)).id!;
      await amal(page, k, 'K', 'boss', { amal: 'zayavka_tasdiq_v1', zayavka_id: z, qaror: 'tasdiq' }, S); return z;
    };
    const zayavkaSahifa = (rol: string) => kir(k, 'K', rol, '/admin/logistika?b=zayavka');
    const buyurtmaQator = () => page.getByRole('region', { name: 'Berilgan buyurtmalar' }).getByRole('row').filter({ hasNotText: 'Keyingi qadam' });
    const buyurtma = async (m: string, narx: string, qqs: RegExp | null, muddat: string | null, jami: RegExp) => {
      await zayavkaSahifa('taminotchi'); const q = page.getByRole('row').filter({ hasText: m }).first(); await expect(q).toBeVisible({ timeout: 40_000 }); await surat('zayavkalar');
      let tugma = q.getByRole('button', { name: 'Buyurtma berish' });
      if (!(await tugma.isVisible())) { ayt(`   IZOH: tasdiqlangan so‘rovda ta'minotchiga «Buyurtma berish» yo‘q, rahbar «Ta’minotga» bosishi kerak`);
        await kir(k, 'K', 'boss', '/admin/logistika?b=zayavka'); await page.getByRole('row').filter({ hasText: m }).first().getByRole('button', { name: 'Ta’minotga' }).click(); await page.getByRole('button', { name: /^Ha/ }).click().catch(() => undefined); await k.tin(); await zayavkaSahifa('taminotchi'); tugma = page.getByRole('row').filter({ hasText: m }).first().getByRole('button', { name: 'Buyurtma berish' }); }
      await tugma.click(); const oy = page.getByRole('dialog', { name: 'Buyurtma berish' });
      await expect(oy.getByLabel('Yetkazuvchi').locator('option', { hasText: S.Y.nom })).toHaveCount(1); await oy.getByLabel('Yetkazuvchi').selectOption({ label: S.Y.nom });
      await oy.getByLabel(/^Narx/).fill(narx); if (qqs) { const sel = oy.getByLabel(/QQS stavkasi|^QQS/).first(); const v = await sel.locator('option').filter({ hasText: qqs }).first().getAttribute('value'); await sel.selectOption(v!); }
      if (muddat) await oy.getByLabel('Yetkazish sanasi').fill(muddat); else await oy.getByLabel('Yetkazish sanasi').fill('');
      await expect(oy.getByTestId('buyurtma-jami')).toHaveText(jami); await surat('buyurtma-forma');
      await oy.getByRole('button', { name: 'Buyurtma berish' }).click(); await expect(oy).toBeHidden(); await expect(buyurtmaQator().first()).toBeVisible(); await buyurtmaQator().first().scrollIntoViewIfNeeded(); await surat('xaridor-royxat');
      return Number((await buyurtmaQator().first().innerText()).match(/#(\d+)/)![1]);
    };
    const yetkaz = async (id: number) => { if (!id) throw new Error('buyurtma yo‘q');
      await kir(k, 'Y' as Komp, 'boss', '/admin/yetkazuvchi'); await page.getByRole('tab', { name: /^Buyurtma/ }).click(); const q = page.locator('li').filter({ has: page.getByText('#' + id, { exact: true }) });
      await expect(q).toBeVisible(); await surat('yetkazuvchi-buyurtma');
      for (const b of ['Qabul qilish', 'Bajarishni boshlash', 'Tayyor']) { await q.getByRole('button', { name: b, exact: true }).click(); await k.tin(); }
      const manzil = page.getByLabel('Qayerdan olib ketiladi (ombor, manzil)'); if (await manzil.isVisible().catch(() => false)) { await manzil.fill('Sinov zavodi, 1-darvoza'); await page.getByRole('button', { name: 'Saqlash va tayyor' }).click(); await k.tin(); }
      await surat('yetkazuvchi-tayyor'); await q.getByRole('button', { name: 'Topshirdim', exact: true }).click(); await k.tin(); await page.getByRole('tab', { name: /^Jo‘natdim/ }).click(); await expect(q).toBeVisible(); await surat('yetkazuvchi-topshirdi');
    };
    const qabul = async (id: number, m: string | null) => { if (!id) throw new Error('buyurtma yo‘q');
      await zayavkaSahifa('taminotchi'); const q = buyurtmaQator().filter({ hasText: '#' + id }).first(); await q.getByRole('button', { name: /Qabul qildim|qabul qiling/ }).click(); const oy = page.getByRole('dialog', { name: /Buyurtmani qabul qilish/ });
      if (m) { await oy.getByRole('button', { name: 'Qisman yoki muammo bor' }).click(); await oy.getByLabel(/^Kelgan miqdor/).fill(m); await surat('qabul-qisman'); await oy.getByRole('button', { name: 'Qabulni saqlash' }).click(); } else { await oy.getByRole('button', { name: 'Hammasi to‘liq keldi' }).click(); }
      await expect(oy).toBeHidden(); await surat('qabuldan-keyin'); if (m) await expect(page.getByRole('row').filter({ hasText: nom }).first()).toContainText('Qisman yetkazildi');
    };
    /** Yetkazib beruvchining «Qarz» bo'limi va hisobi. */
    const yetQarz = async (id: number, kut: RegExp) => { if (!id) throw new Error('buyurtma yo‘q');
      await kir(k, 'Y' as Komp, 'boss', '/admin/yetkazuvchi'); await page.getByRole('tab', { name: /^Qabul qilingan/ }).click(); const q = page.locator('li').filter({ has: page.getByText('#' + id, { exact: true }) });
      await q.getByRole('button', { name: 'To‘lov hisobi' }).click(); await k.tin(); await surat('yetkazuvchi-hisob'); await expect(page.getByTestId('hujjat-jami')).toHaveText(kut); await page.keyboard.press('Escape');
      await page.getByRole('tab', { name: /^Qarz/ }).click(); await k.tin(); await surat('yetkazuvchi-qarz'); await expect(page.locator('main').getByText(kut).filter({ visible: true }).first()).toBeVisible();
    };
    const xarQarz = async (kut: RegExp | null, yol: string, rol: string, x: string) => { await kir(k, 'K', rol, yol); await k.tin(); await surat(x); if (kut) await expect(page.locator('main').getByText(kut).filter({ visible: true }).first()).toBeVisible(); };

    /** Kam kelgan yoki rad etilgan qismi: tugma chiqadi, miqdor qolgani; berilgach tugma yo'qoladi. */
    const qoldiqBuyurtma = async (m: string, kut: string) => {
      await zayavkaSahifa('taminotchi'); const q = page.getByRole('row').filter({ hasText: m }).first(); await q.getByRole('button', { name: 'Buyurtma berish' }).click(); const oy = page.getByRole('dialog', { name: 'Buyurtma berish' });
      await expect(oy.getByLabel(/^Miqdor/)).toHaveValue(kut); await oy.getByLabel('Yetkazuvchi').selectOption({ label: S.Y.nom }); await surat('qoldiq-forma'); await oy.getByRole('button', { name: 'Buyurtma berish' }).click(); await expect(oy).toBeHidden(); await k.tin();
      await expect(q.getByRole('button', { name: 'Buyurtma berish' })).toHaveCount(0); await surat('qoldiq-berildi');
    };
    let a = 0, b = 0; const tel = olcham === 'telefon';
    await qadam('12 % va sana bilan buyurtma', async () => { await zayavka(nom, 10, 't'); a = await buyurtma(nom, '850000', /^12/, '2027-02-10', P('8 500 000[^]*1 020 000[^]*9 520 000')); });
    await qadam('yetkazib beruvchi yo‘li', async () => { await yetkaz(a); });
    await qadam('qisman qabul 8', async () => { await qabul(a, '8'); });
    await qadam('yetkazib beruvchi 7 616 000 ko‘radi', async () => { await yetQarz(a, P('7 616 000')); });
    await qadam('xaridor qarzi 7 616 000', async () => { await xarQarz(P(tel ? '12 856 000' : '7 616 000'), '/admin/qarzdorlik', 'bugalter', 'xaridor-qarzdorlik'); });
    await qadam('sifat 3 t ni rad etadi va qaytaradi', async () => {
      await kir(k, 'K', 'sifat', '/admin/nazorat'); const mn = page.getByTestId('material-nazorati'); await expect(mn).toBeVisible(); const ob = mn.getByLabel('Obyekt'); if (!(await ob.inputValue())) await ob.selectOption({ label: 'Sinov obyekt' });
      const q = page.getByTestId('kirish-qator').filter({ hasText: nom }).first(); await expect(q).toBeVisible(); await q.scrollIntoViewIfNeeded(); await surat('sifat-kirim'); await q.getByTestId('kirish-tekshir').click(); await q.getByTestId('natija-rad').click();
      await q.getByLabel(/^Sabab \/ izoh/).fill('Nam tortgan'); await q.getByLabel(/^Rad miqdori/).fill('3'); await q.getByLabel(/^Tekshirdi/).fill('Sinov Sifat'); await surat('sifat-rad'); await q.getByTestId('nazorat-saqla').click(); await k.tin();
      await q.getByRole('button', { name: /qaytar/i }).first().click(); const f = page.getByTestId('qaytarish-forma'); await f.getByLabel('Pulini qaytarsin').check(); await f.scrollIntoViewIfNeeded(); await surat('qaytarish-forma'); await f.getByRole('button', { name: 'Dalolatnoma tuzish' }).click(); await expect(f).toBeHidden(); await surat('qaytarildi');
      await page.getByRole('button', { name: 'Dalolatnomani ko‘rish' }).first().click(); await surat('dalolatnoma');
    });
    await qadam('qaytarishdan keyin ikki tomon 4 760 000', async () => { await yetQarz(a, P('4 760 000')); await xarQarz(P(tel ? '10 000 000' : '4 760 000'), '/admin/qarzdorlik', 'bugalter', 'xaridor-qarzdorlik-keyin'); });
    await qadam('QQS noma‘lum buyurtma', async () => { await zayavka(qum, 4, 'm3'); b = await buyurtma(qum, '120000', null, null, P('480 000[^]*QQS noma’lum')); await yetkaz(b); await qabul(b, null); await yetQarz(b, P('480 000')); });
    await qadam('QQSni belgilash: 0 %', async () => {
      await zayavkaSahifa('taminotchi'); await buyurtmaQator().filter({ hasText: '#' + b }).first().getByRole('button', { name: 'QQSni belgilash' }).click(); const oy = page.getByRole('dialog', { name: /QQSni belgilash/ }); await surat('qqs-belgilash');
      const sel = oy.locator('select').first(); const v = await sel.locator('option').filter({ hasText: /^0|QQSsiz/ }).first().getAttribute('value'); await sel.selectOption(v!); await oy.getByRole('button', { name: 'Saqlash' }).click(); await expect(oy).toBeHidden(); await surat('qqs-belgilandi'); await yetQarz(b, P('480 000'));
    });
    await qadam('qolgan 5 t ga qayta buyurtma', async () => { await qoldiqBuyurtma(nom, '5'); });
    await qadam('omborchi buyurtmani ko‘radi', async () => { await zayavkaSahifa('omborchi'); await surat('omborchi-buyurtmalar'); await kir(k, 'K', 'omborchi', '/admin/xarid'); await surat('omborchi-xarid'); });
    await qadam('kechikkan buyurtma ikki tomonda', async () => {
      const z = await zayavka('Kechikkan ' + olcham, 2, 't'); const j = await amal(page, k, 'K', 'taminotchi', { amal: 'buyurtma_yarat_v1', ijrochi_kompaniya_id: S.Y.id, obyekt_id: S.o, aloqa_id: S.aloqa.Y, tur: 'material', shart: { qqs_foiz: 12, oyna_gacha: '2026-12-20' }, qatorlar: [{ nom: 'Kechikkan ' + olcham, birlik: 't', miqdor: 2, narx: 1000, zayavka_id: z }] }, S);
      await zayavkaSahifa('taminotchi'); await buyurtmaQator().filter({ hasText: '#' + String(j.id) }).first().scrollIntoViewIfNeeded(); await surat('kechikkan-xaridor'); await kir(k, 'Y' as Komp, 'boss', '/admin/yetkazuvchi'); await page.getByRole('tab', { name: /^Buyurtma/ }).click(); await surat('kechikkan-yetkazuvchi');
      const q = page.locator('li').filter({ has: page.getByText('#' + String(j.id), { exact: true }) }); await q.getByRole('button', { name: 'Rad etish' }).click(); await k.tin(); await surat('rad-oyna');
      const o2 = page.getByRole('dialog').last(); if (await o2.isVisible().catch(() => false)) { const i = o2.locator('textarea, input').first(); if (await i.isVisible().catch(() => false)) await i.fill('Omborda yo‘q'); await o2.getByRole('button', { name: /Rad etish|Ha/ }).last().click(); await k.tin(); }
      await qoldiqBuyurtma('Kechikkan ' + olcham, '2');
    });
    await info.attach('xulosa', { body: xulosa.join('\n'), contentType: 'text/plain' });
  });
});
