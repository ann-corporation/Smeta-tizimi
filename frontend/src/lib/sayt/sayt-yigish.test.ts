import { describe, expect, it } from 'vitest';
import { execFileSync } from 'node:child_process';
import { existsSync, readFileSync, readdirSync } from 'node:fs';
import { resolve } from 'node:path';
import { REKVIZIT, demoHavola, rekvizitParse } from './rekvizit';
import { BONUS_TOKEN, HUJJAT_NARXLARI, TOKEN_SOM, sonFormat } from '../../components/public-entry/narxlar';

const oqi = (p: string) => readFileSync(resolve(__dirname, '../../../', p), 'utf8');
const json = <T,>(p: string) => JSON.parse(oqi(p)) as T;
const ochiqSahifalar = () => [
  ...readdirSync(resolve(__dirname, '../../../public')).filter((f) => f.endsWith('.html')).map((f) => `public/${f}`),
  ...readdirSync(resolve(__dirname, '../../../public/ru')).filter((f) => f.endsWith('.html')).map((f) => `public/ru/${f}`),
].filter((f) => !/google0c9|turnstile-ilova/.test(f));

describe('sayt-yigish: ochiq sahifalar manbadan yig\'iladi', () => {
  it('yaratilgan fayllar manbaga mos (node scripts/sayt-yigish.mjs)', () => {
    const script = resolve(__dirname, '../../../scripts/sayt-yigish.mjs');
    let chiqish = '';
    try { execFileSync(process.execPath, [script, '--check'], { encoding: 'utf8' }); }
    catch (e) { chiqish = String((e as { stderr?: string }).stderr ?? e); }
    expect(chiqish).toBe('');
  });
  it('og:image 1200x630 PNG mavjud va hamma ochiq sahifada ishlatiladi', () => {
    const png = readFileSync(resolve(__dirname, '../../../public/brand/qurai-og-1200x630.png'));
    expect(png.subarray(1, 4).toString()).toBe('PNG');
    expect([png.readUInt32BE(16), png.readUInt32BE(20)]).toEqual([1200, 630]);
    for (const f of [...ochiqSahifalar(), 'index.html']) {
      const h = oqi(f);
      expect(h, f).toContain('property="og:image" content="https://qurai.uz/brand/qurai-og-1200x630.png"');
      expect(h, f).toContain('content="summary_large_image"');
      expect((h.match(/property="og:image"/g) ?? []).length, f).toBe(1);
    }
  });
  it('har ochiq sahifa pastki qismida: aloqa, oferta, shartlar, maxfiylik, narx va «Demo so\'rash»', () => {
    for (const f of ochiqSahifalar()) {
      const h = oqi(f);
      const ru = /<html lang="ru"/.test(h); const p = ru ? '/ru' : '';
      for (const href of [`href="${p}/oferta"`, `href="${p}/shartlar"`, 'href="/maxfiylik"', `href="${p}/narx"`, 'data-demo', 'data-rek-havola="tel"', 'data-rek-havola="tg"', 'data-rek-havola="mail"', '/sayt.js'])
        expect(h, `${f}: ${href}`).toContain(href);
    }
  });
  it('/ru landing: hreflang uz/ru, canonical, 3 foyda, CTA, kimlar uchun', () => {
    const h = oqi('public/ru/index.html');
    expect(h).toContain('<link rel="canonical" href="https://qurai.uz/ru" />');
    expect(h).toContain('hreflang="uz" href="https://qurai.uz/"');
    expect(h).toContain('hreflang="ru" href="https://qurai.uz/ru"');
    expect(h).toContain('Импорт сметы — за минуты');
    expect(h).toContain('Введите объём — Ф-2 посчитается');
    expect(h).toContain('Всё — в одном чате');
    expect(h).toContain('Для кого');
    expect(h).toContain('href="/?til=ru#entry-account"');
  });
  it('uz landing (index.html): hreflang uz/ru/x-default', () => {
    const h = oqi('index.html');
    for (const x of ['hreflang="uz" href="https://qurai.uz/"', 'hreflang="ru" href="https://qurai.uz/ru"', 'hreflang="x-default" href="https://qurai.uz/"']) expect(h).toContain(x);
  });
  it('sitemap va _routes: narx, oferta, shartlar (uz+ru) va /ru', () => {
    const s = oqi('public/sitemap.xml'); const r = json<{ exclude: string[] }>('public/_routes.json');
    for (const u of ['/narx', '/oferta', '/shartlar', '/ru/narx', '/ru/oferta', '/ru/shartlar', '/ru'])
      expect(s, u).toMatch(new RegExp(`<loc>https://qurai\\.uz${u}</loc>[^]*?<lastmod>\\d{4}-\\d{2}-\\d{2}</lastmod>`));
    expect(r.exclude).toEqual(expect.arrayContaining(['/narx', '/oferta', '/shartlar', '/kompaniya-rekvizit.json', '/sayt.js', '/sayt.css']));
    expect(r.exclude.length).toBeLessThanOrEqual(100);
  });
});

describe('/narx: paketlar placeholder bo\'lganda raqamsiz; token jadvali kod konstantalaridan', () => {
  it.each([['public/narx.html', "bosh sahifadagi «Narxlar» bo'limida"], ['public/ru/narx.html', 'на главной, в разделе «Цены»']])('%s', (f, xabar) => {
    const h = oqi(f);
    expect(BONUS_TOKEN).toBe(1000);
    expect(h).toContain(xabar);
    expect(h).toContain('id="narx-paketlar"');
    expect(h).toMatch(/data-narx-jadval hidden/);                      // paket raqamlari faqat API tasdiqlasa ochiladi
    for (const hn of HUJJAT_NARXLARI) { expect(h).toContain(`≈ ${Math.ceil(hn.som / TOKEN_SOM)}`); expect(h).toContain(`${sonFormat(hn.som)} ${f.includes('/ru/') ? 'сум' : "so'm"}`); }   // bosh sahifadagi so'm narxi bilan bir xil
    expect(h).not.toMatch(/tez orada|скоро/);                            // narx bosh sahifada ochiq — ikki xil gap yo'q
    expect(h).toMatch(f.includes('/ru/') ? /подтвердите телефон/ : /telefoningizni tasdiqla/);   // bonus sharti ochiq
    expect(h).not.toMatch(/50[  ]?000|100[  ]?000|300[  ]?000/);   // paket so'mlari statik HTML da yo'q
  });
  it('sayt.js paketlarni FAQAT /api/narx-ochiq placeholder=false deganda ko\'rsatadi', () => {
    const js = oqi('public/sayt.js');
    expect(js).toContain("/api/narx-ochiq");
    expect(js).toContain('j.placeholder !== false');
  });
});

describe('oferta/shartlar va rekvizit konfigi', () => {
  it('config: YAGONA fayl, tasdiqlangan=false, egasi to\'ldiradigan maydonlar null', () => {
    const c = json<{ tasdiqlangan: boolean; kompaniya: Record<string, unknown>; bank: Record<string, unknown>; aloqa: Record<string, unknown> }>('public/kompaniya-rekvizit.json');
    expect(c.tasdiqlangan).toBe(false);
    expect(Object.keys(c.kompaniya)).toEqual(['nom', 'inn', 'manzil', 'direktor']);
    expect(Object.keys(c.bank)).toEqual(['nom', 'hisob_raqam', 'mfo']);
    expect(Object.values(c.kompaniya).every((v) => v === null)).toBe(true);
    expect(Object.keys(c.aloqa)).toEqual(['telefon', 'telegram', 'email']);
  });
  it.each(['public/oferta.html', 'public/shartlar.html', 'public/ru/oferta.html', 'public/ru/shartlar.html'])('%s: banner, rekvizit belgilari, asosiy shartlar', (f) => {
    const h = oqi(f); const ru = f.includes('/ru/');
    expect(h).toContain(ru ? 'Проект — на юридической проверке' : "Loyiha — yuridik ko'rib chiqishda");
    expect(h).toContain('data-yuridik-banner');
    for (const k of ['kompaniya.nom', 'kompaniya.inn', 'kompaniya.manzil', 'bank.nom', 'bank.hisob_raqam', 'aloqa.telefon']) expect(h).toContain(`data-rek="${k}"`);
    expect(h).toContain('class="rek-bosh"');
    expect(h).toMatch(ru ? /законодательство Республики Узбекистан/ : /O'zbekiston Respublikasi qonunchiligi/);
    expect(h).toMatch(ru ? /не возвращаются/ : /qaytarilmaydi/);
  });
  it('sayt.js: banner faqat tasdiqlangan=true bo\'lganda yashiriladi; demo — Telegram yoki mailto, shaxsiy ma\'lumot yuborilmaydi', () => {
    const js = oqi('public/sayt.js');
    expect(js).toContain("c.tasdiqlangan === true");
    expect(js).toContain('data-yuridik-banner');
    expect(js).not.toMatch(/method\s*:\s*['"]POST|FormData|XMLHttpRequest/i);
  });
  it('rekvizitParse/demoHavola; landing konfigi (REKVIZIT) shu JSON dan', () => {
    const c = json<unknown>('public/kompaniya-rekvizit.json');
    expect(rekvizitParse(c)).toEqual(REKVIZIT);
    expect(REKVIZIT.aloqa).toEqual({ telefon: '+998505012566', telegram: 'qurai_uz', email: 'support@qurai.uz' });
    expect(demoHavola(REKVIZIT, 'uz')).toMatch(/^https:\/\/t\.me\/qurai_uz\?text=/);
    expect(demoHavola({ ...REKVIZIT, demo: { ...REKVIZIT.demo, kanal: 'email' } }, 'ru')).toMatch(/^mailto:support@qurai\.uz\?subject=/);
    expect(demoHavola({ ...REKVIZIT, aloqa: { telefon: null, telegram: null, email: null } }, 'uz')).toBeNull();
    expect(rekvizitParse(null)).toBeNull();
    expect(rekvizitParse({ tasdiqlangan: 'ha' })?.tasdiqlangan).toBe(false);
  });
});

describe('/ilova: Windows versiyasi desktop-release.json dan', () => {
  it.each(['public/ilova.html', 'public/ru/ilova.html'])('%s', (f) => {
    const d = json<{ version: string; sha256: string; file: string }>('public/desktop-release.json');
    const h = oqi(f);
    expect(h).toContain(`href="/windows/${d.version}/${d.sha256}/${d.file}"`);
    expect(h).toContain("fetch('/desktop-release.json')");
    expect(h).not.toContain('0.2.6');
    for (const k of ['Android', 'Windows', 'iPhone']) expect(h).toContain(k);
  });
  it('og rasm skripti mavjud', () => { expect(existsSync(resolve(__dirname, '../../../scripts/og-rasm.mjs'))).toBe(true); });
});
