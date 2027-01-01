import { test, expect, type Locator, type Page } from '@playwright/test';
import { mockBffOrnat, KOMPANIYA_ID, OBYEKT_ID } from '../pto/mock-bff';
import { ptoSozlama } from '../pto/handlers';

/**
 * Ekspertiza raundi boshidan oxirigacha, haqiqiy brauzerda, telefon va kompyuter o'lchamida: yaratish → topshirish → izohlarni qo'yish → javob va
 * tuzatilgan varaq → loyihachiga berish → qayta topshirish → izoh qaytishi → xulosa → tuzatish → chop shakli. Server taqlid, ma'lumot sintetik.
 */
type Izoh = { id: number; raund: number; raqam: string; bolim: string; matn: string; varaq: string | null; masul: null; holat: string; versiya: number; javob: string | null; javob_vaqti: string | null; qaytgan: number;
  eski_javoblar: unknown[]; revizya: unknown; murojaat: Record<string, unknown> | null };
type Tana = Record<string, unknown>;

/** Baza RPC larining qisqa taqlidi (t2_hujjat_ekspertiza_*): haqiqiy qoidalar supabase/tests/ekspertiza-raundi-pglite.mjs da sinaladi. */
function server() {
  let e: Tana | null = null; const izohlar: Izoh[] = []; const raundlar: Tana[] = []; let iid = 0;
  const joriy = () => raundlar.at(-1);
  const korinish = () => {
    if (!e) return null;
    const r = joriy(); const muddat = e.holat === 'tayyorlanmoqda' ? e.reja_sana : e.holat === 'topshirildi' ? r?.korish_muddat : e.holat === 'izoh' ? r?.javob_muddat : null;
    return { ...e, muddat: muddat ?? null, kechikkan: false, topshirildi: r?.topshirildi ?? null, izoh_soni: izohlar.length, ochiq_soni: izohlar.filter((x) => x.holat === 'ochiq').length, javob_soni: izohlar.filter((x) => x.holat === 'javob').length };
  };
  const oqi = (url: URL) => {
    switch (url.searchParams.get('bolim')) {
      case 'kiruvchi': return { ok: true, zanjirlar: [], xatlar: [], murojaatlar: [], sanoq: { zanjir: 0, xat: 0, murojaat: 0 } };
      case 'bildirishnomalar': return { ok: true, qatorlar: [], oqilmagan: 0 };
      case 'ekspertizalar': return { ok: true, qatorlar: e ? [korinish()] : [] };
      case 'ekspertiza': return { ok: true, ekspertiza: korinish(), ekspert_matni: null, raundlar: raundlar.map((r) => ({ ...r, izoh_soni: izohlar.filter((x) => x.raund === r.raund).length })), izohlar };
      default: return { ok: true, natija: [] };
    }
  };
  const yoz = (t: Tana) => {
    if (t.amal === 'ekspertiza_saqla') {
      if (!e) e = { id: 7, obyekt_id: t.obyekt_id, obyekt_nom: 'Sinov obyekti', obyekt_ozimniki: true, tashkilot_kompaniya_id: null, masul_nom: null, zanjir_id: null, versiya: 0, holat: 'tayyorlanmoqda', raund: 0, xulosa_raqam: null, xulosa_sana: null, xulosa_document_id: null };
      for (const k of ['nom', 'bosqich', 'tashkilot', 'ariza_raqam', 'reja_sana', 'masul_id', 'izoh']) e[k] = t[k] || null;
      e.versiya = Number(e.versiya) + 1;
      return { ok: true, id: 7, versiya: e.versiya };
    }
    if (!e) return { ok: false, code: 'TOPILMADI', error: 'Ekspertiza topilmadi' };
    if (t.amal === 'ekspertiza_amal') {
      if (t.versiya !== e.versiya) return { ok: false, code: 'ESKIRGAN', error: 'Ma’lumot yangilangan. Sahifani yangilang' };
      e.versiya = Number(e.versiya) + 1;
      if (t.harakat === 'topshirildi') { e.raund = Number(e.raund) + 1; e.holat = 'topshirildi'; raundlar.push({ raund: e.raund, topshirildi: t.sana, korish_muddat: t.muddat, izoh_sana: null, javob_muddat: null, natija: null }); }
      if (t.harakat === 'izoh_keldi') {
        for (const x of t.izohlar as Tana[]) izohlar.push({ id: ++iid, raund: Number(e.raund), raqam: String(x.raqam), bolim: String(x.bolim ?? ''), matn: String(x.matn), varaq: (x.varaq as string) || null, masul: null, holat: 'ochiq', versiya: 1, javob: null, javob_vaqti: null, qaytgan: 0, eski_javoblar: [], revizya: null, murojaat: null });
        for (const x of izohlar) if ((t.qaytgan_idlar as number[]).includes(x.id)) Object.assign(x, { holat: 'ochiq', qaytgan: x.qaytgan + 1, eski_javoblar: [...x.eski_javoblar, { javob: x.javob, vaqt: null }], javob: null, revizya: null, murojaat: null });
        e.holat = 'izoh'; Object.assign(joriy()!, { izoh_sana: t.sana, javob_muddat: t.muddat, natija: 'izoh' });
      }
      if (t.harakat === 'xulosa') { Object.assign(e, { holat: t.natija, xulosa_raqam: t.raqam, xulosa_sana: t.sana }); joriy()!.natija = t.natija; if (t.natija === 'ijobiy') for (const x of izohlar) if (x.holat === 'javob') x.holat = 'yopildi'; }
      return { ok: true, id: 7, holat: e.holat, raund: e.raund, versiya: e.versiya, qoshildi: 0, takror: 0, qaytgan: 0, reestr: t.reestrga ? 'yozildi' : null };
    }
    if (t.harakat === 'berish') { for (const x of izohlar) if ((t.izoh_idlar as number[]).includes(x.id)) x.murojaat = { id: 40, kompaniya_nom: 'Sinov loyihachi', holat: 'bajarildi', muddat: null, javob_matn: 'Yo‘lak eni 1,4 metrga kengaytirildi', kechikkan: false }; return { ok: true, murojaat_id: 40 }; }
    const x = izohlar.find((y) => y.id === t.izoh_id)!;
    if (t.harakat === 'javob') Object.assign(x, { javob: t.javob, holat: 'javob', varaq: t.varaq || null, revizya: t.revizya_id ? { id: t.revizya_id, varaq: 'КЖ-5', revizya: 1, holat: 'ruxsat' } : null });
    x.versiya++;
    return { ok: true, id: x.id, versiya: x.versiya };
  };
  return { oqi, yoz };
}

function sozlama() {
  const s = ptoSozlama(); const srv = server();
  const eskiTomon = s.yol!['/api/tomon'];
  s.yol = { ...s.yol,
    '/api/hujjat-aylanish': (tana, url) => (tana ? srv.yoz(tana) : srv.oqi(url)),
    '/api/tomon': (tana, url, h) => {
      const b = url.searchParams.get('bolim');
      if (b === 'aloqalar') return { ok: true, natija: [{ id: 21, holat: 'faol', turi: 'loyiha', qarshi_kompaniya_id: 9, qarshi_nom: 'Sinov loyihachi', qarshi_rol: 'loyihachi', men_rol: 'buyurtmachi' }] };
      if (b === 'obyektlar') return { ok: true, natija: [] };
      return eskiTomon(tana, url, h);
    },
    '/api/loyihachi': () => ({ ok: true, toplamlar: [{ id: 1, bosqich: 'PD', marka: 'КЖ', varaq: '5', obyekt_id: OBYEKT_ID, revizyalar: [{ id: 31, revizya: 0, holat: 'ruxsat' }, { id: 32, revizya: 1, holat: 'ruxsat' }] }] }),
  };
  s.jadvallar.t2_obyekt = [{ id: OBYEKT_ID, kompaniya_id: KOMPANIYA_ID, nom: 'Sinov obyekti', holat: 'faol' }];
  s.jadvallar.t2_azolik_royxat = [{ azolik_id: 1, kompaniya_id: KOMPANIYA_ID, rol: 'boss', holat: 'faol', foydalanuvchi_id: 1, login: 'e2e', email: null, ism: 'Sinov foydalanuvchi' }];
  return s;
}

const XAT = `Направляем замечания по результатам рассмотрения:
Раздел КЖ
1. Не указан расход арматуры на монолитный участок перекрытия на отметке +3.300, лист 5
толщина участка принята
200 мм
2. Указать класс бетона фундаментов
Раздел АР
1. Ширина эвакуационного пути на первом этаже менее нормативной`;

/** Hech bir element ekran enidan chiqib ketmasin: telefonda yon tomonga surish bo'lmasligi kerak. */
async function sigadi(page: Page, qayer: string) {
  const chiqqan = await page.evaluate(() => {
    const eni = document.documentElement.clientWidth; const bor: string[] = [];
    if (document.documentElement.scrollWidth > eni + 1) bor.push(`sahifa ${document.documentElement.scrollWidth} > ${eni}`);
    for (const el of document.querySelectorAll<HTMLElement>('[data-testid^="ekspertiza"], [data-testid^="ekspertiza"] *, [data-testid^="izoh-"] *')) {
      const r = el.getBoundingClientRect();
      if (!r.width || !r.height || el.closest('.nk-qobiq')) continue;
      if (r.right > eni + 1 || r.left < -1) bor.push(`${el.tagName} «${(el.textContent ?? '').slice(0, 30)}» ${Math.round(r.left)}..${Math.round(r.right)}`);
    }
    return bor.slice(0, 5);
  });
  expect(chiqqan, `${qayer}: ekrandan chiqib ketgan`).toEqual([]);
}

for (const [nom, en, boy, yol] of [['telefon', 390, 844, '/admin/hujjat-aylanish?tab=ekspertiza'], ['kompyuter', 1366, 768, '/admin/hujjat-aylanish?tab=ekspertiza'], ['oyna', 1366, 768, '/q/a/hujjat-aylanish?tab=ekspertiza']] as const) {
  test(`ekspertiza raundi boshidan oxirigacha: ${nom} ${en}x${boy}`, async ({ page }) => {
    test.setTimeout(60_000); page.setDefaultTimeout(8000);
    await page.setViewportSize({ width: en, height: boy });
    const xatolar: string[] = []; page.on('pageerror', (x) => xatolar.push(x.message));
    const h = await mockBffOrnat(page, sozlama());
    let n = 0; const surat = async (k: string) => { await sigadi(page, k); await page.screenshot({ path: `test-results/ekspertiza/${nom}-${String(++n).padStart(2, '0')}-${k}.jpg`, type: 'jpeg', quality: 45, fullPage: true }); };
    const tugma = (x: string, ichida: Page | Locator = page) => ichida.getByRole('button', { name: x, exact: true });
    const tasdiqla = () => page.getByRole('alertdialog').getByRole('button').last().click();

    await page.goto(yol);
    await page.getByRole('dialog').getByRole('button', { name: 'Keyinroq' }).click({ timeout: 4000 }).catch(() => undefined);
    await expect(page.getByText('Hozircha ekspertiza yo‘q.')).toBeVisible(); await surat('bosh');

    await tugma('Yangi ekspertiza').click();
    const f = page.getByTestId('ekspertiza-forma');
    await f.getByLabel(/^Obyekt/).selectOption({ label: 'Sinov obyekti' });
    await f.getByLabel('Nima topshiriladi').fill('1-navbat loyiha hujjati'); await f.getByLabel('Ekspertiza tashkiloti').fill('Sinov ekspertiza markazi');
    await f.getByLabel('Topshirish rejasi').fill('2026-12-30'); await surat('forma'); await tugma('Saqlash', f).click();

    const d = page.getByTestId('ekspertiza-tafsilot');
    await expect(d.getByText('Tayyorlanmoqda')).toBeVisible();
    await d.getByLabel('Topshirilgan sana').fill('2026-12-20'); await d.getByLabel('Ko‘rib chiqish muddati').fill('2027-01-10');
    await tugma('Topshirildi', d).click(); await expect(d.getByText('Ekspertizada', { exact: true })).toBeVisible(); await surat('topshirildi');

    await tugma('Izohlar keldi', d).click();
    const k = page.getByTestId('ekspertiza-izoh-kiritish');
    await k.getByLabel(/Izohlar matni/).fill(XAT); await tugma('Izohlarga ajratish', k).click();
    await expect(k.getByLabel('Izoh matni')).toHaveCount(3); await expect(k.getByLabel('Raqam')).toHaveCount(3);
    await expect(k.getByLabel('Izoh matni').first()).toHaveValue(/200 мм$/);
    await expect(k.getByText(/Izoh deb olinmagan satrlar: Направляем/)).toBeVisible();
    // Har izoh matni maydonida to'liq ko'rinsin: kesilib qolsa, odam xato ajralganini bilmaydi.
    expect(await k.getByLabel('Izoh matni').evaluateAll((x) => x.filter((y) => y.scrollHeight > y.clientHeight + 2).length)).toBe(0);
    await k.getByLabel('Javob berish muddati').fill('2027-01-05'); await k.getByLabel('Izoh matni').first().scrollIntoViewIfNeeded(); await surat('ajratildi');
    await tugma('3 ta izohni 1-raundga yozish', k).click();

    await expect(page.getByTestId('izoh-3')).toBeVisible(); await surat('izohlar');
    const i1 = page.getByTestId('izoh-1');
    await tugma('Javob yozish', i1).click(); await i1.getByLabel('Javob matni').fill('Расход арматуры добавлен в ведомость');
    await i1.getByLabel('Tuzatilgan varaq').selectOption({ label: 'КЖ-5 rev. 1' }); await surat('javob'); await tugma('Javobni saqlash', i1).click();
    await expect(i1.getByText('Javob yozildi')).toBeVisible(); await expect(i1.getByRole('link', { name: 'КЖ-5 rev. 1' })).toBeVisible();

    await page.getByTestId('izoh-3').getByRole('checkbox').check();
    const b = page.getByTestId('ekspertiza-berish'); await b.getByLabel(/kimga berish/).selectOption({ label: 'Sinov loyihachi' }); await surat('berish');
    await tugma('Yuborish', b).click(); await tasdiqla();
    const i3 = page.getByTestId('izoh-3'); await expect(i3.getByText('Yo‘lak eni 1,4 metrga kengaytirildi')).toBeVisible();
    await tugma('Javob yozish', i3).click(); await tugma('Ijrochi javobini ko‘chirish', i3).click(); await tugma('Javobni saqlash', i3).click(); await expect(i3.getByText('Javob yozildi')).toBeVisible();

    // Bitta izoh javobsiz: qayta topshirish so'raydi.
    await tugma('Qayta topshirildi', d).click(); await expect(page.getByText('1 ta izohga javob yozilmagan. Shunday topshirilsinmi?')).toBeVisible();
    await page.screenshot({ path: `test-results/ekspertiza/${nom}-${String(++n).padStart(2, '0')}-ogohlantirish.jpg`, type: 'jpeg', quality: 45 }); await page.keyboard.press('Escape');
    const i2 = page.getByTestId('izoh-2'); await tugma('Javob yozish', i2).click(); await i2.getByLabel('Javob matni').fill('Класс бетона B25 указан'); await tugma('Javobni saqlash', i2).click(); await expect(i2.getByText('Javob yozildi')).toBeVisible();
    await tugma('Qayta topshirildi', d).click(); await expect(d.getByText('raund 2', { exact: true })).toBeVisible();

    // Ekspertiza bitta javobni qabul qilmadi: eski izoh qaytadi, yangi matnsiz.
    await tugma('Izohlar keldi', d).click(); await k.getByText(/2 \(КЖ\)\. Указать класс/).click(); await surat('qaytdi'); await tugma('1 ta izohni 2-raundga yozish', k).click();
    await expect(i2.getByText('Javob yo‘q')).toBeVisible(); await expect(i2.getByText('1 marta qaytgan')).toBeVisible();
    await tugma('Javob yozish', i2).click(); await i2.getByLabel('Javob matni').fill('Класс бетона указан на всех листах'); await tugma('Javobni saqlash', i2).click(); await expect(i2.getByText('Javob yozildi')).toBeVisible();
    await tugma('Qayta topshirildi', d).click(); await expect(d.getByText('raund 3', { exact: true })).toBeVisible();

    await tugma('Xulosa keldi', d).click(); const x = page.getByTestId('ekspertiza-xulosa'); await x.getByLabel('Xulosa raqami').fill('EX-15'); await surat('xulosa'); await tugma('Xulosani yozish', x).click();
    await expect(d.getByText('Ijobiy xulosa', { exact: true }).first()).toBeVisible(); await expect(d.getByText('EX-15')).toBeVisible();
    await tugma('Tuzatish', d).click(); await page.getByTestId('ekspertiza-xulosa').getByLabel('Xulosa raqami').fill('EX-151'); await tugma('Xulosani yozish', page.getByTestId('ekspertiza-xulosa')).click(); await expect(d.getByText('EX-151')).toBeVisible();
    await d.getByText(/Raundlar tarixi/).click(); await surat('yakun');

    await tugma('Izohlarga javoblar', d).click(); const o = page.getByTestId('ekspertiza-javoblar');
    await expect(o.getByText('Класс бетона указан на всех листах')).toBeVisible(); await expect(o.getByText('КЖ-5, изм. 1')).toBeVisible();
    await page.screenshot({ path: `test-results/ekspertiza/${nom}-${String(++n).padStart(2, '0')}-chop.jpg`, type: 'jpeg', quality: 45 }); await page.keyboard.press('Escape'); await expect(o).toBeHidden();

    expect(xatolar).toEqual([]);
    const yozuv = h.log.filter((l) => l.method === 'POST' && l.yol.startsWith('/api/hujjat-aylanish')).map((l) => [l.tana?.amal, l.tana?.harakat].filter(Boolean).join(':'));
    expect(yozuv.filter((y) => y !== 'bildirishnoma_oqildi')).toHaveLength(13);
  });
}
