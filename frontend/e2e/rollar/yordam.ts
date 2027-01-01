import { expect, test as asos, type Page, type Response } from '@playwright/test';
import { PUL } from './royxat';

export type Komp = 'K' | 'B' | 'T' | 'P';
export type Sahna = { o: number; sh: number; f2: number; ishA: { id: number }; ishB: { id: number }; aloqa: Record<'B' | 'T' | 'P' | 'L', number>; K: { id: number }; B: { id: number } };
type Javob = { status: number; nom: string; tana: string };

/** Sahifa yiqilgani yoki o'qilmagani: shu matnlarning birortasi ko'rinmasligi kerak. */
const YIQILDI = /Sahifani ko‘rsatib bo‘lmadi|Bu bo‘limni ko‘rsatib bo‘lmadi|Ilova yuklanmadi|Server bilan aloqa yo‘q|Ma’lumot yuklanmadi/;
/** Suhbat alohida Worker (SUHBAT binding): sinov serverida yo'q (503 SUHBAT_OCHIQ_EMAS), sayt bo'limni o'zi yashiradi. */
const SUHBAT = /\/api\/suhbat(-ws)?(\?|$)/;
export const RUXSAT_YOQ = /Ruxsat yo‘q/;

export const norm = (s: string | null | undefined) => (s ?? '').replace(/\s+/g, ' ').trim();

/** So'rov nomi: `POST /api/sb t2_daraxt`, `GET /api/tomon?bolim=obyektlar…`. */
function nomi(r: Response): string {
  const q = r.request(); const u = new URL(r.url()); let ich = '';
  try { const b = JSON.parse(q.postData() ?? 'null') as Record<string, unknown> | null; ich = String(b?.amal ?? b?.soro ?? b?.jadval ?? b?.rpc ?? ''); } catch { /* JSON emas */ }
  return `${q.method()} ${u.pathname}${u.search}${ich ? ' ' + ich : ''}`;
}

export class Kuzatuv {
  xato: string[] = []; javob: Javob[] = []; private kutmoqda = 0; private oxirgi = Date.now(); readonly page: Page;
  constructor(page: Page) {
    this.page = page;
    const api = (u: string) => new URL(u).pathname.startsWith('/api/') && !SUHBAT.test(u);
    page.on('pageerror', (e) => this.xato.push('pageerror: ' + (e.stack ?? e.message).slice(0, 600)));
    page.on('console', (m) => { if (m.type() === 'error' && /XatoChegarasi|ErrorBoundary|\[main\]/.test(m.text())) this.xato.push('konsol: ' + m.text().slice(0, 600)); });
    page.on('request', (r) => { if (api(r.url())) { this.kutmoqda++; this.oxirgi = Date.now(); } });
    const tugadi = (u: string) => { if (api(u)) { this.kutmoqda = Math.max(0, this.kutmoqda - 1); this.oxirgi = Date.now(); } };
    page.on('requestfailed', (r) => tugadi(r.url()));
    page.on('response', (r) => {
      if (!api(r.url())) return;
      const y: Javob = { status: r.status(), nom: nomi(r), tana: '' }; this.javob.push(y); tugadi(r.url());
      if (r.status() >= 400) void r.text().then((t) => { y.tana = t.slice(0, 220); }, () => undefined);
    });
  }
  /** Yangi sahifa oldidan: avvalgi sahifaning so'rovlari hisobga kirmasin. */
  tozala() { this.javob = []; }
  /** So'rovlar tinguncha (0.6 s jimlik), ko'pi bilan `ms`. Tinmasa ham davom etadi: asosiy shart — matn kutishda. */
  async tin(ms = 8_000) { const t = Date.now(); while (Date.now() - t < ms && (this.kutmoqda > 0 || Date.now() - this.oxirgi < 600)) await this.page.waitForTimeout(100); }
  besh = () => this.javob.filter((j) => j.status >= 500);
  rad = () => this.javob.filter((j) => j.status === 401 || j.status === 403);
  hisobot = () => ['sahifa: ' + this.page.url(), ...this.xato, ...[...new Set(this.javob.filter((j) => j.status >= 400).map((j) => `${j.status} ${j.nom} -> ${j.tana}`))]].join('\n  ');
}

export const test = asos.extend<{ k: Kuzatuv; S: Sahna }>({
  /** Har sinovda bitta sahifa kuzatuvda; yiqilsa — sahifa xatolari va rad etilgan so'rovlar hisobotda chiqadi. */
  k: async ({ page }, ber, info) => {
    /* Tashqi manzil (xarita plitkasi, shrift) ochilmaydi: sinov faqat o'z serveri bilan. */
    await page.route((u) => /^https?:$/.test(u.protocol) && u.hostname !== '127.0.0.1', (r) => r.abort());
    const k = new Kuzatuv(page);
    /* Birinchi kirish oynalari («Qaysi modullar kerak?», «Bu sahifa nima beradi») ishni to'sganda «Keyinroq» bosiladi. */
    const keyin = page.getByRole('dialog').getByRole('button', { name: 'Keyinroq', exact: true }).first();
    await page.addLocatorHandler(keyin, async () => { await keyin.click({ timeout: 3_000 }).catch(() => undefined); }, { noWaitAfter: true });
    await ber(k);
    if (info.status !== info.expectedStatus) { const m = k.hisobot() + '\n  matn: ' + norm(await page.locator('main').innerText({ timeout: 2_000 }).catch(() => '')).slice(0, 1_200) + '\n  oyna: ' + norm((await page.locator('[role="dialog"]').allInnerTexts().catch(() => [])).join(' | ')).slice(0, 1_200); console.log(`\n[${info.title}]\n  ${m}`); await info.attach('sahifa-xatolari', { body: m, contentType: 'text/plain' }); }
  },
  S: async ({ request }, ber) => { await ber(await (await request.get('/__sinov/sahna.json')).json() as Sahna); },
});
export { expect };

/** Rol nomidan kirib, sahifani ochadi (haqiqiy sess cookie; login sahifasi sinalmaydi). */
export async function kir(k: Kuzatuv, komp: Komp, rol: string, yol = '/admin') {
  k.tozala(); await k.page.goto(`/__sinov/kirish?komp=${komp}&rol=${rol}&yol=${encodeURIComponent(yol)}`);
}
/** Sahifa ichida ko'rinib turgan matn (birinchisi). */
export const matn = (page: Page, m: string | RegExp) => page.locator('main').getByText(m).filter({ visible: true }).first();
/** Sahifaning butun matni (yashirin qismi ham): pul ko'rinmasligi shu bo'yicha tekshiriladi. */
export const butun = async (page: Page) => norm(await page.locator('body').textContent());

export const bormi = (t: string, x: string | RegExp) => (typeof x === 'string' ? t.includes(x) : x.test(t));

/** Umumiy shart: sahifa yiqilmagan, server 5xx bermagan, asosiy so'rov o'tgan. */
export async function sog(k: Kuzatuv, asosiy?: string) {
  await k.tin();
  await expect.soft(k.page.locator('main').getByText(YIQILDI).filter({ visible: true }), 'yiqilgan yoki o‘qilmagan bo‘lim yo‘q').toHaveCount(0);
  expect.soft(k.xato, 'sahifada ushlanmagan xato yo‘q').toEqual([]);
  expect.soft(k.besh().map((j) => `${j.status} ${j.nom} ${j.tana}`), 'server xatosi (5xx) yo‘q').toEqual([]);
  if (asosiy) {
    const a = k.javob.filter((j) => j.nom.includes(asosiy));
    expect.soft(a.length, `asosiy so‘rov yuborildi: ${asosiy}`).toBeGreaterThan(0);
    expect.soft(a.filter((j) => j.status >= 400).map((j) => `${j.status} ${j.nom} ${j.tana}`), 'asosiy so‘rov rad etilmagan').toEqual([]);
  }
  for (const j of new Set(k.rad().map((x) => `${x.status} ${x.nom}`))) test.info().annotations.push({ type: 'yon rad', description: j }); // yiqitmaydi: hisobotda ko'rinadi
}
/** Pul ko'rmasligi kerak bo'lgan rol: sahnaning hech bir summasi sahifa matnida yo'q. */
export async function pulsiz(page: Page) { const t = await butun(page); for (const [n, p] of Object.entries(PUL)) expect.soft(t.includes(p), `pul ko‘rinmasin: ${n} ${p}`).toBe(false); }

/** Dala odami faqat biriktirilgan obyektni ko'radi (20270303200000): rahbar uni sahna obyektiga biriktiradi (haqiqiy amal bilan). Takror chaqirilsa ham zarari yo'q. */
export async function biriktir(k: Kuzatuv, S: Sahna, rol: string) {
  await kir(k, 'K', 'boss', '/admin'); const id = (S.K as { id: number; u?: Record<string, number> }).u?.[rol];
  const r = await k.page.request.post('/api/sb-yoz', { data: { amal: 'mindmap_masul', kompaniya_id: S.K.id, operation_id: crypto.randomUUID(), obyekt_id: S.o, foydalanuvchi_id: id, ruxsat: 'write' } });
  expect((await r.json() as { ok?: boolean }).ok, `${rol} obyektga biriktirildi`).toBe(true);
}

/* ───── Telefon yo'llari (maydon.spec.ts, geodezist.spec.ts) ───── */
export const TEL = { width: 390, height: 844 };
type Odamlar = Record<string, number>;
export const odamlar = (S: Sahna) => (S.K as unknown as { u: Odamlar }).u;
export const bugun = (kun = 0) => new Date(Date.now() + 5 * 3600e3 + kun * 864e5).toISOString().slice(0, 10);

let nn = 0;
export async function surat(page: Page, nom: string, butunSahifa = false) { nn += 1; const b = await page.screenshot({ fullPage: butunSahifa, path: test.info().outputPath(`${String(nn).padStart(2, '0')}-${nom}.png`) }); await test.info().attach(nom, { body: b, contentType: 'image/png' }); }
/** Telefon: sahifa yon tomonga surilmaydi, bosiladigan narsa ekrandan chiqib qolmaydi. */
export async function sigadi(page: Page) {
  const o = await page.evaluate(() => ({ s: document.documentElement.scrollWidth, w: document.documentElement.clientWidth,
    kesik: [...document.querySelectorAll<HTMLElement>('main :is(button, input, select), [role="dialog"] :is(button, input, select)')].filter((e) => { const r = e.getBoundingClientRect(); if (r.width === 0 || r.right <= innerWidth + 1) return false;
      for (let p = e.parentElement; p; p = p.parentElement) if (/auto|scroll/.test(getComputedStyle(p).overflowX) && p.scrollWidth > p.clientWidth + 1 && p.tagName !== 'BODY' && p.tagName !== 'HTML') return false; return true; }).map((e) => (e.getAttribute('aria-label') ?? e.textContent ?? '').trim().slice(0, 40)) }));
  expect.soft(o.s, 'sahifa ekrandan chiqmaydi').toBeLessThanOrEqual(o.w + 1); expect.soft(o.kesik, 'tugma va maydonlar ekranda').toEqual([]);
}
/** Rol nomidan o'qish/yozish (qadam natijasini server bilan solishtirish uchun). */
export async function yoz(k: Kuzatuv, S: Sahna, amal: string, b: Record<string, unknown>) {
  const r = await k.page.request.post('/api/sb-yoz', { data: { amal, kompaniya_id: S.K.id, operation_id: crypto.randomUUID(), ...b } }); const j = await r.json() as { ok?: boolean } & Record<string, unknown>;
  expect(j.ok, `${amal}: ${JSON.stringify(j).slice(0, 300)}`).toBe(true); return j;
}
export async function soro(k: Kuzatuv, S: Sahna, nom: string, b: Record<string, unknown>) {
  const j = await (await k.page.request.post('/api/sb', { data: { soro: nom, kompaniya_id: S.K.id, ...b } })).json() as { natija?: Record<string, unknown> }; return (j.natija ?? j) as Record<string, unknown>;
}

export async function soroJadval(k: Kuzatuv, S: Sahna, jadval: string, filtr: string, ustunlar: string) {
  return (await (await k.page.request.post('/api/sb', { data: { jadval, filtr, ustunlar, kompaniya_id: S.K.id } })).json() as { qatorlar: Record<string, unknown>[] }).qatorlar;
}
