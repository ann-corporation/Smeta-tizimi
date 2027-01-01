/** VAQTINCHA: har tomonning havolalarini telefonda yurib, ko'ringanini jurnalga yozadi (qo'lda o'qish uchun). */
import type { Page } from '@playwright/test';
import { test, kir, norm, type Kuzatuv } from '../rollar/yordam';

const TAB = ['brigada', 'texnika', 'kirish', 'ijro', 'topshirish', 'jurnal', 'geodezist', 'eslatma', 'hafta'].map((x) => '/q/a/maydon?tab=' + x);
const KIM: [string, 'B' | 'T' | 'K', string, string[]][] = [['texnadzor-rahbar', 'T', 'boss', ['/q/bosh?o=2', '/q/a/zakazchik/obyekt/2/2', '/q/a/dashboard', '/q/a/foto?obyekt=2', ...TAB]], ['buyurtmachi-rahbar', 'B', 'boss', ['/q/bosh?o=2', '/q/a/zakazchik/obyekt/1/2', '/q/a/dashboard', '/q/a/taqdimlar?id=1', '/q/a/aloqalar', '/q/a/murojaatlar?tur=planyorka']],
  ['bank', 'B', 'bank', ['/q/bosh?o=2', '/q/a/dashboard', '/q/a/zakazchik']], ['yangi-bank', 'B', 'yangi_bank', ['/q/a/kontragentlar?tab=aloqa']]];

async function holat(page: Page) {
  return page.evaluate(() => {
    const kor = (e: Element) => { const r = e.getBoundingClientRect(); const s = getComputedStyle(e); return r.width > 0 && r.height > 0 && s.visibility !== 'hidden'; };
    const nom = (e: Element) => (e.getAttribute('aria-label') || (e as HTMLElement).innerText || '').replace(/\s+/g, ' ').trim().slice(0, 50);
    const tug = [...document.querySelectorAll('button, a[href], input, select, textarea, summary')].filter(kor);
    return { url: location.pathname + location.search, sw: document.documentElement.scrollWidth, cw: document.documentElement.clientWidth, h: document.documentElement.scrollHeight,
      matn: (document.querySelector('main') as HTMLElement | null)?.innerText ?? document.body.innerText,
      havola: [...document.querySelectorAll('a[href]')].filter(kor).map((a) => [a.getAttribute('href') ?? '', nom(a)]),
      tugma: tug.filter((e) => e.tagName !== 'A').map(nom).filter(Boolean),
      kesik: tug.filter((e) => { const r = e.getBoundingClientRect(); if (r.right <= innerWidth + 1) return false; for (let p = e.parentElement; p; p = p.parentElement) if (/auto|scroll/.test(getComputedStyle(p).overflowX) && p.scrollWidth > p.clientWidth + 1 && p !== document.body && p !== document.documentElement) return false; return true; }).map(nom),
      kichik: [...new Set(tug.filter((e) => { const r = e.getBoundingClientRect(); return r.height < 32 && !e.closest('p, li, td'); }).map((e) => nom(e) + ' ' + Math.round(e.getBoundingClientRect().height)))].slice(0, 12) };
  });
}
async function yoz(page: Page, k: Kuzatuv, kim: string, n: number, surat: boolean) {
  // Ilova qobig'i chiqib, matn 1,2 soniya o'zgarmaguncha kutamiz (bo'sh yuklanish ekrani emas).
  await page.getByRole('button', { name: 'Profil' }).first().waitFor({ timeout: 30_000 }).catch(() => console.log('@@QOBIQ_YOQ', kim, n, page.url()));
  let oldin = ''; for (let i = 0; i < 14; i++) { await page.waitForTimeout(600); await k.tin(); const m = await page.evaluate(() => document.body.innerText); if (m === oldin && !/Yuklanmoqda/.test(m)) break; oldin = m; }
  const h = await holat(page);
  const rad = [...new Set(k.javob.filter((j) => j.status >= 400).map((j) => `${j.status} ${j.nom} ${j.tana.slice(0, 120)}`))];
  console.log(`@@SAHIFA ${kim} ${n} ${JSON.stringify({ ...h, matn: norm(h.matn).slice(0, 2600), havola: undefined, rad, xato: k.xato })}`);
  k.xato.length = 0;
  if (surat) { const b = (await page.screenshot({ type: 'jpeg', quality: 30, scale: 'css' })).toString('base64'); for (let i = 0; i < b.length; i += 8000) console.log(`@@SURAT ${kim} ${n} ${i / 8000} ${b.slice(i, i + 8000)}`); }
  return h;
}

for (const [kim, komp, rol, yollar] of KIM) test(kim, async ({ page, k }) => {
  test.setTimeout(600_000); await kir(k, komp, rol, '/admin'); let n = 0; await yoz(page, k, kim, n++, true);
  for (const y of yollar) { k.tozala(); await page.goto(y); await yoz(page, k, kim, n++, true); }
});
