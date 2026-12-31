/** VAQTINCHA: sayr — har rol, ikki o'lcham, hamma sahifa: matn, toshma va rad etilgan so'rovlar. */
import { mkdirSync } from 'node:fs';
import { test, kir, norm } from './yordam';
const YOL: [string, string, string[]][] = [
  ['m29', '/admin/m29?obyekt={o}', []], ['m29-komp', '/admin/m29?obyekt={o}', ['tab:Kompaniya bo‘yicha (oy)']],
  ['ombor', '/admin/logistika?obyekt={o}', ['matn:Sklad (qoldiq)']], ['asbob', '/admin/logistika?obyekt={o}', ['matn:Sklad (qoldiq)', 'tab:Asboblar']],
  ['aosr', '/admin/aosr?obyekt={o}', []], ['ijro', '/admin/maydon?tab=ijro&obyekt={o}', []], ['topshirish', '/admin/maydon?tab=topshirish&obyekt={o}', []],
  ['reja', '/admin/maydon?tab=reja&obyekt={o}', []], ['bugun', '/admin/maydon?tab=bugun&obyekt={o}', []],
];
const T = 'test-results/sayr'; mkdirSync(T, { recursive: true });
for (const [en, w, h] of [['kom', 1366, 900], ['tel', 390, 844]] as const) for (const rol of ['pto', 'omborchi', 'prorab']) for (const [nom, yol, qadam] of YOL)
  test(`sayr ${en} ${rol} ${nom}`, async ({ page, k, S }) => {
    await page.setViewportSize({ width: w, height: h });
    await kir(k, 'K', rol, yol.replace('{o}', String(S.o))); await page.waitForFunction(() => (document.querySelector('main')?.innerText ?? '').length > 260, null, { timeout: 25_000 }).catch(() => undefined); await k.tin(15_000);
    for (const q of qadam) { await (q.startsWith('tab:') ? page.getByRole('tab', { name: q.slice(4) }) : page.locator('main').getByText(q.slice(5), { exact: true })).first().click({ timeout: 5_000 }).catch((e: Error) => console.log('QADAM YIQILDI ' + e.message.slice(0, 200))); await k.tin(10_000); }
    const tosh = await page.evaluate(() => {
      const out: string[] = []; const W = document.documentElement.clientWidth;
      if (document.documentElement.scrollWidth > W + 1) out.push('SAHIFA ' + document.documentElement.scrollWidth + '>' + W);
      for (const e of document.querySelectorAll<HTMLElement>('main *')) {
        const r = e.getBoundingClientRect(); if (!r.width || !r.height || r.right <= W + 2) continue;
        let p = e.parentElement, ichki = false; while (p) { const s = getComputedStyle(p); if (/auto|scroll|hidden|clip/.test(s.overflowX) && p !== document.body && p.tagName !== 'MAIN') { ichki = true; break; } p = p.parentElement; }
        if (!ichki) out.push(e.tagName + '.' + String(e.className).slice(0, 60) + ' ' + Math.round(r.right) + ' «' + (e.textContent ?? '').slice(0, 40) + '»');
      }
      const kichik = [...document.querySelectorAll<HTMLElement>('main button, main a.fz-btn, main select, main input')].filter((e) => { const r = e.getBoundingClientRect(); return r.height > 0 && r.height < 32 && !/checkbox|radio/.test((e as HTMLInputElement).type ?? ''); }).map((e) => (e.getAttribute('aria-label') || e.textContent || e.tagName).trim().slice(0, 30) + ':' + Math.round(e.getBoundingClientRect().height));
      return { out: out.slice(0, 8), kichik: kichik.slice(0, 14) };
    });
    await page.screenshot({ path: `${T}/${en}-${rol}-${nom}.png`, fullPage: true }).catch(() => undefined);
    const matn = norm(await page.locator('main').innerText().catch(() => 'MAIN YOQ'));
    console.log(`\n### ${en} ${rol} ${nom}\nTOSHMA ${JSON.stringify(tosh.out)}\n${en === 'tel' ? 'KICHIK ' + JSON.stringify(tosh.kichik) + '\n' : ''}${k.hisobot()}\n${en === 'kom' ? 'MATN ' + matn.slice(0, 5000) : 'MATN ' + matn.slice(0, 300)}`);
  });
