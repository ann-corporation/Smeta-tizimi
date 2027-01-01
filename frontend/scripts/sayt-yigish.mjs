#!/usr/bin/env node
/**
 * Ochiq statik sahifalarni yig'adi (reklama uchun tayyorlash). Ishga tushirish (frontend/ ichida):
 *   node scripts/sayt-yigish.mjs           -> fayllarni yozadi
 *   node scripts/sayt-yigish.mjs --check   -> fayllar manbadan eskirgan bo'lsa 1 bilan chiqadi (CI: src/lib/sayt/sayt-yigish.test.ts)
 *
 * Nima yasaydi:
 *   public/{narx,oferta,shartlar}.html va public/ru/{narx,oferta,shartlar,index}.html
 *     - narx: token narxlari jadvali `src/components/public-entry/narxlar.ts` (yagona manba) dan; paketlar /api/narx-ochiq dan (sayt.js)
 *     - oferta/shartlar: matn `sayt-matn/*.html` (yuridik LOYIHA), rekvizitlar `public/kompaniya-rekvizit.json` dan (sayt.js)
 *     - ru/index: rus landing; matn `src/components/public-entry/sotuv-copy.ts` dan (React landing bilan bir xil)
 *   Mavjud ochiq sahifalarga (public/*.html, public/ru/*.html): og:image (1200x630), sayt.css, pastki qism (aloqa, hujjatlar, Demo), sayt.js.
 *   public/sitemap.xml ga yetishmayotgan yozuvlarni qo'shadi.
 * Qo'lda tahrirlamang: matn — sayt-matn/ va sotuv-copy.ts da; rekvizit — public/kompaniya-rekvizit.json da.
 */
import { readFileSync, writeFileSync, readdirSync, existsSync, mkdirSync } from 'node:fs';
import { dirname, join, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import { BEPUL, BONUS_TOKEN, HUJJAT_NARXLARI, TOKEN_SOM, sonFormat } from '../src/components/public-entry/narxlar.ts';
import { sotuvCopy } from '../src/components/public-entry/sotuv-copy.ts';

const ILDIZ = resolve(dirname(fileURLToPath(import.meta.url)), '..');
const PUB = join(ILDIZ, 'public');
const ORIGIN = 'https://qurai.uz';
const OG = `${ORIGIN}/brand/qurai-og-1200x630.png`;
const SANA = '2026-12-15';
const ESC = (s) => String(s).replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;');
const IDX = { uz: 0, ru: 1 };
const L = (lang, tuple) => tuple[IDX[lang]];

const BRAND_LINE = { uz: 'QURAI — qurilish uchun raqamli platforma', ru: 'QURAI — цифровая платформа для строительства' };
const NAV = {
  uz: [['/smeta', 'AI smeta'], ['/f2', 'F-2 va hujjatlar'], ['/ombor', 'Ombor'], ['/narx', 'Narxlar'], ['/ilova', 'Ilova'], ['/haqida', 'Haqida']],
  ru: [['/ru/smeta', 'AI-смета'], ['/ru/f2', 'Ф-2 и документы'], ['/ru/ombor', 'Склад'], ['/ru/narx', 'Цены'], ['/ru/ilova', 'Приложение'], ['/ru/haqida', 'О платформе']],
};
const BANNER = { uz: "Loyiha — yuridik ko'rib chiqishda", ru: 'Проект — на юридической проверке' };
const KARTA = {
  uz: { nom: 'Kompaniya nomi', inn: 'STIR (INN)', manzil: 'Yuridik manzil', direktor: 'Rahbar', bank: 'Bank', hisob: 'Hisob raqami', mfo: 'MFO', tel: 'Telefon', mail: 'Email', tg: 'Telegram', tuld: "to'ldiriladi" },
  ru: { nom: 'Наименование компании', inn: 'ИНН', manzil: 'Юридический адрес', direktor: 'Руководитель', bank: 'Банк', hisob: 'Расчётный счёт', mfo: 'МФО', tel: 'Телефон', mail: 'Email', tg: 'Telegram', tuld: 'заполняется' },
};

const CSS = `:root{--bg:#f5f4f0;--fg:#1a1d20;--mut:#5a6268;--ln:#d9d6cd;--ac:#1f5fbf;--card:#fff}
@media (prefers-color-scheme:dark){:root:not([data-mavzu='ganch']){--bg:#0e1113;--fg:#e8ecef;--mut:#9aa4ab;--ln:#2a3136;--ac:#9fc4ff;--card:#161a1d}}
:root[data-mavzu='qorong']{--bg:#0e1113;--fg:#e8ecef;--mut:#9aa4ab;--ln:#2a3136;--ac:#9fc4ff;--card:#161a1d}
*{box-sizing:border-box}body{margin:0;background:var(--bg);color:var(--fg);font:16px/1.65 system-ui,-apple-system,'Segoe UI',Roboto,sans-serif}
a{color:var(--ac)}header,main,footer{max-width:760px;margin:0 auto;padding:0 16px}
header{display:flex;flex-wrap:wrap;gap:8px 16px;align-items:center;justify-content:space-between;padding-top:16px;padding-bottom:12px;border-bottom:1px solid var(--ln)}
.brand{font-weight:700;letter-spacing:.04em;text-decoration:none;color:var(--fg);display:flex;align-items:center;gap:8px}.brand img{width:28px;height:28px;border-radius:6px}
nav{display:flex;flex-wrap:wrap;gap:4px 14px;font-size:14px}nav a[aria-current]{font-weight:700}
h1{font-size:clamp(26px,5vw,34px);line-height:1.2;margin:28px 0 12px}h2{font-size:20px;margin:28px 0 8px}
.lead{font-size:18px;color:var(--fg)}.brandline{color:var(--mut);font-size:14px;margin:0 0 4px}
ul{padding-left:20px}li{margin:6px 0}
.cta{display:inline-block;margin:16px 12px 16px 0;padding:10px 18px;border-radius:8px;background:var(--ac);color:var(--bg);text-decoration:none;font-weight:600}
.cta.ikkinchi{background:transparent;color:var(--ac);border:1px solid var(--ac)}
.note{background:var(--card);border:1px solid var(--ln);border-radius:8px;padding:10px 14px;color:var(--mut);font-size:14px}
.foyda{list-style:none;padding:0;display:grid;gap:12px}.foyda li{background:var(--card);border:1px solid var(--ln);border-radius:8px;padding:12px 14px;margin:0}.foyda b{display:block}
footer{padding-top:24px;padding-bottom:40px;margin-top:32px;border-top:1px solid var(--ln);color:var(--mut);font-size:14px}`;

/** Standart (JSON dagi bilan bir xil) aloqa qiymatlari: JS ishlamasa ham ko'rinadi; sayt.js config bilan almashtiradi. */
const aloqa = JSON.parse(readFileSync(join(PUB, 'kompaniya-rekvizit.json'), 'utf8')).aloqa;
const telKorinish = (t) => { const d = String(t).replace(/\D/g, ''); return d.length === 12 ? `+${d.slice(0, 3)} ${d.slice(3, 5)} ${d.slice(5, 8)} ${d.slice(8, 10)} ${d.slice(10)}` : t; };

/** Pastki qism bloki (barcha ochiq sahifalarda). */
export function pastki(lang) {
  const f = sotuvCopy.footer; const p = lang === 'ru' ? '/ru' : '';
  return `<!--sayt-pastki-->
<div class="sp">
  <div class="sp-col"><strong>${ESC(L(lang, f.contacts))}</strong>
    <a data-rek-havola="tel" href="tel:${ESC(aloqa.telefon)}"><span data-rek="aloqa.telefon">${ESC(telKorinish(aloqa.telefon))}</span></a>
    <a data-rek-havola="tg" href="https://t.me/${ESC(aloqa.telegram)}">Telegram: <span data-rek="aloqa.telegram">@${ESC(aloqa.telegram)}</span></a>
    <a data-rek-havola="mail" href="mailto:${ESC(aloqa.email)}"><span data-rek="aloqa.email">${ESC(aloqa.email)}</span></a></div>
  <div class="sp-col"><strong>${ESC(L(lang, f.docs))}</strong>
    <a href="${p}/oferta">${ESC(L(lang, f.oferta))}</a>
    <a href="${p}/shartlar">${ESC(L(lang, f.shartlar))}</a>
    <a href="/maxfiylik">${ESC(L(lang, f.maxfiylik))}</a>
    <a href="${p}/sinov-shartlar">${lang === 'ru' ? 'Условия тестового режима' : 'Sinov shartlari'}</a>
    <a href="${p}/maxfiylik-siyosati">${lang === 'ru' ? 'Политика персональных данных' : "Shaxsga doir ma'lumotlar siyosati"}</a>
    <a href="${p}/rozilik">${lang === 'ru' ? 'Согласие на обработку данных' : "Ma'lumotlarni qayta ishlashga rozilik"}</a>
    <a href="${p}/narx">${ESC(L(lang, f.narx))}</a></div>
  <a class="sp-demo" data-demo href="https://t.me/${ESC(aloqa.telegram)}">${ESC(L(lang, f.demo))}</a>
</div>
<!--/sayt-pastki-->`;
}

const OG_BLOK = `<!--sayt-og-->
<meta property="og:image" content="${OG}" />
<meta property="og:image:width" content="1200" />
<meta property="og:image:height" content="630" />
<meta property="og:image:alt" content="QURAI" />
<meta name="twitter:card" content="summary_large_image" />
<meta name="twitter:image" content="${OG}" />
<link rel="stylesheet" href="/sayt.css" />
<!--/sayt-og-->`;
const JS_BLOK = '<!--sayt-js--><script src="/sayt.js" defer></script><!--/sayt-js-->';
const strip = (h, nom) => h.replace(new RegExp(`\\n?[ \\t]*<!--${nom}-->[\\s\\S]*?<!--/${nom}-->`, 'g'), '');

/** Mavjud (yoki yangi) ochiq sahifaga og:image, sayt.css, pastki qism va sayt.js ni qo'yadi. Qayta chaqirish natijani o'zgartirmaydi. */
export function yamoqla(html) {
  const lang = /<html lang="ru"/.test(html) ? 'ru' : 'uz';
  let h = ['sayt-og', 'sayt-pastki', 'sayt-js'].reduce(strip, html);
  h = h.replace(/^[ \t]*<meta (?:property="og:image(?::width|:height|:alt)?"|name="twitter:(?:card|image)")[^>]*>\n/gm, '');
  if (!h.includes('</head>') || !h.includes('</body>') || !/<footer[\s>]/.test(h)) throw new Error('sayt-yigish: sahifada head/footer/body yo\'q');
  h = h.replace(/^[ \t]*<\/head>/m, () => `    ${OG_BLOK.split('\n').join('\n    ')}\n  </head>`);
  h = h.replace(/<footer([^>]*)>/, (m) => `${m}\n${pastki(lang)}`);
  h = h.replace(/^[ \t]*<\/body>/m, () => `    ${JS_BLOK}\n  </body>`);
  return h;
}

function sahifa({ lang, slug, title, desc, crumb, body, ogTitle }) {
  const uz = slug ? `${ORIGIN}/${slug}` : `${ORIGIN}/`; const ru = slug ? `${ORIGIN}/ru/${slug}` : `${ORIGIN}/ru`;
  const url = lang === 'ru' ? ru : uz;
  const nav = NAV[lang].map(([h, n]) => `<a href="${h}"${h === (lang === 'ru' ? `/ru/${slug}` : `/${slug}`) ? ' aria-current="page"' : ''}>${n}</a>`).join('');
  const ld = { '@context': 'https://schema.org', '@graph': [
    { '@type': 'WebPage', '@id': `${url}#page`, url, name: title, description: desc, inLanguage: lang, isPartOf: { '@id': `${ORIGIN}/#site` }, about: { '@id': `${ORIGIN}/#org` } },
    { '@type': 'BreadcrumbList', itemListElement: [{ '@type': 'ListItem', position: 1, name: 'QURAI', item: `${ORIGIN}/` }, ...(slug ? [{ '@type': 'ListItem', position: 2, name: crumb, item: url }] : [])] },
  ] };
  return `<!doctype html>
<html lang="${lang}">
  <head>
    <meta charset="UTF-8" />
    <script src="/manba.js"></script>
    <meta name="viewport" content="width=device-width, initial-scale=1" />
    <title>${ESC(title)}</title>
    <meta name="description" content="${ESC(desc)}" />
    <meta name="robots" content="index, follow, max-image-preview:large" />
    <link rel="canonical" href="${url}" />
    <link rel="alternate" hreflang="uz" href="${uz}" />
    <link rel="alternate" hreflang="ru" href="${ru}" />
    <link rel="alternate" hreflang="x-default" href="${uz}" />
    <link rel="icon" href="/favicon.ico" sizes="any" />
    <link rel="icon" type="image/svg+xml" href="/favicon.svg" />
    <link rel="icon" type="image/png" sizes="48x48" href="/favicon-48x48.png" />
    <link rel="icon" type="image/png" sizes="96x96" href="/favicon-96x96.png" />
    <link rel="icon" type="image/png" sizes="192x192" href="/favicon-192x192.png" />
    <link rel="apple-touch-icon" href="/apple-touch-icon.png" />
    <meta name="theme-color" content="#0e1113" />
    <meta property="og:type" content="website" />
    <meta property="og:site_name" content="QURAI" />
    <meta property="og:title" content="${ESC(ogTitle ?? title)}" />
    <meta property="og:description" content="${ESC(desc)}" />
    <meta property="og:url" content="${url}" />
    <meta property="og:locale" content="${lang === 'ru' ? 'ru_RU' : 'uz_UZ'}" />
    <script type="application/ld+json">${JSON.stringify(ld)}</script>
    <script>(function(){try{var m=localStorage.getItem('fz-mavzu');if(m==='ganch'||m==='qorong')document.documentElement.setAttribute('data-mavzu',m)}catch(e){}})();</script>
    <style>${CSS}</style>
  </head>
  <body>
    <header>
      <a class="brand" href="${lang === 'ru' ? '/ru' : '/'}"><img src="/favicon-48x48.png" width="28" height="28" alt="" />QURAI</a>
      <nav aria-label="QURAI">${nav}</nav>
    </header>
    <main>
      <p class="brandline">${BRAND_LINE[lang]}</p>
${body}
    </main>
    <footer>
      <p><strong>${BRAND_LINE[lang]}</strong></p>
      <p><a href="${lang === 'ru' ? '/ru' : '/'}">${lang === 'ru' ? 'Главная' : 'Bosh sahifa'}</a> · <a href="${lang === 'ru' ? uz : ru}" hreflang="${lang === 'ru' ? 'uz' : 'ru'}" lang="${lang === 'ru' ? 'uz' : 'ru'}">${lang === 'ru' ? "O'zbekcha" : 'Русский'}</a> · <a href="https://qurai.uz/">qurai.uz</a></p>
    </footer>
  </body>
</html>
`;
}

/* ───────── Yuridik sahifalar ───────── */
function rekvizitBlok(lang) {
  const k = KARTA[lang]; const tuld = (kalit, nom) => `<mark class="rek-bosh" data-rek="${kalit}">[${ESC(nom)} — ${ESC(k.tuld)}]</mark>`;
  return `<dl class="rek">
  <dt>${ESC(k.nom)}</dt><dd>${tuld('kompaniya.nom', k.nom)}</dd>
  <dt>${ESC(k.inn)}</dt><dd>${tuld('kompaniya.inn', k.inn)}</dd>
  <dt>${ESC(k.manzil)}</dt><dd>${tuld('kompaniya.manzil', k.manzil)}</dd>
  <dt>${ESC(k.direktor)}</dt><dd>${tuld('kompaniya.direktor', k.direktor)}</dd>
  <dt>${ESC(k.bank)}</dt><dd>${tuld('bank.nom', k.bank)}</dd>
  <dt>${ESC(k.hisob)}</dt><dd>${tuld('bank.hisob_raqam', k.hisob)}</dd>
  <dt>${ESC(k.mfo)}</dt><dd>${tuld('bank.mfo', k.mfo)}</dd>
  <dt>${ESC(k.tel)}</dt><dd><span data-rek="aloqa.telefon">${ESC(telKorinish(aloqa.telefon))}</span></dd>
  <dt>${ESC(k.tg)}</dt><dd><span data-rek="aloqa.telegram">@${ESC(aloqa.telegram)}</span></dd>
  <dt>${ESC(k.mail)}</dt><dd><span data-rek="aloqa.email">${ESC(aloqa.email)}</span></dd>
</dl>`;
}
/** Sinov rejimida xizmat egasi (jismoniy shaxs) bloki: qiymatlar public/kompaniya-rekvizit.json -> operator.* dan (sayt.js). */
function operatorBlok(lang) {
  const k = KARTA[lang]; const tuld = (kalit, nom) => `<mark class="rek-bosh" data-rek="${kalit}">[${ESC(nom)} - ${ESC(k.tuld)}]</mark>`;
  const fio = lang === 'ru' ? 'Оператор (физическое лицо)' : 'Operator (jismoniy shaxs)';
  const mz = lang === 'ru' ? 'Адрес' : 'Manzil';
  return `<dl class="rek">
  <dt>${ESC(fio)}</dt><dd>${tuld('operator.fio', 'F.I.O.')}</dd>
  <dt>${ESC(mz)}</dt><dd>${tuld('operator.manzil', mz)}</dd>
  <dt>${ESC(k.tel)}</dt><dd><span data-rek="aloqa.telefon">${ESC(telKorinish(aloqa.telefon))}</span></dd>
  <dt>${ESC(k.tg)}</dt><dd><span data-rek="aloqa.telegram">@${ESC(aloqa.telegram)}</span></dd>
  <dt>${ESC(k.mail)}</dt><dd><span data-rek="aloqa.email">${ESC(aloqa.email)}</span></dd>
</dl>`;
}
const MATN = (nom) => readFileSync(join(ILDIZ, 'sayt-matn', nom), 'utf8');

const YURIDIK = {
  oferta: {
    uz: { title: 'QURAI ommaviy oferta (loyiha)', h1: 'Ommaviy oferta', desc: "QURAI platformasidan foydalanish bo'yicha ommaviy oferta loyihasi: oldindan to'lanadigan tokenlar, sarflangan tokenlar qaytarilmasligi, ma'lumotlar mijozga tegishliligi, O'zbekiston qonunchiligi.", crumb: 'Ommaviy oferta' },
    ru: { title: 'QURAI: публичная оферта (проект)', h1: 'Публичная оферта', desc: 'Проект публичной оферты на использование платформы QURAI: предоплаченные токены, невозврат потраченных токенов, данные принадлежат клиенту, законодательство Республики Узбекистан.', crumb: 'Публичная оферта' },
  },
  shartlar: {
    uz: { title: 'QURAI foydalanish shartlari (loyiha)', h1: 'Foydalanish shartlari', desc: "QURAI platformasidan foydalanish shartlari loyihasi: hisob va xavfsizlik, ruxsat etilgan foydalanish, ma'lumotlar egaligi, eksport, javobgarlikni cheklash, O'zbekiston qonunchiligi.", crumb: 'Foydalanish shartlari' },
    ru: { title: 'QURAI: условия использования (проект)', h1: 'Условия использования', desc: 'Проект условий использования платформы QURAI: аккаунт и безопасность, допустимое использование, принадлежность данных, экспорт, ограничение ответственности, законодательство Республики Узбекистан.', crumb: 'Условия использования' },
  },
};
/* Sinov rejimi hujjatlari (2026-12-16): foydalanuvchiga «loyiha» bannerisiz; yurist ko'rib chiqishi tavsiyasi faqat docs/huquqiy/ da.
   Matn `sayt-matn/<slug>.<til>.html`; `data-rejim="sinov|ishchi"` bloklari sayt.js da rejimga qarab almashadi. */
YURIDIK['sinov-shartlar'] = {
  uz: { banner: false, title: 'QURAI: sinov rejimida foydalanish shartlari', h1: 'Sinov rejimida foydalanish shartlari', desc: "QURAI bepul sinov (beta) rejimida foydalanish shartlari: \"mavjud holida\", SLA yo'q, ruxsat etilgan foydalanish, ma'lumotlar foydalanuvchiga tegishli, eksport, javobgarlikni cheklash, O'zbekiston qonunchiligi.", crumb: 'Sinov shartlari' },
  ru: { banner: false, title: 'QURAI: условия использования в тестовом режиме', h1: 'Условия использования в тестовом режиме', desc: 'Условия использования QURAI в бесплатном тестовом (бета) режиме: «как есть», без SLA, допустимое использование, данные принадлежат пользователю, экспорт, ограничение ответственности, законодательство Республики Узбекистан.', crumb: 'Условия тестового режима' },
};
YURIDIK['maxfiylik-siyosati'] = {
  uz: { banner: false, title: "QURAI: maxfiylik va shaxsga doir ma'lumotlar siyosati", h1: "Maxfiylik va shaxsga doir ma'lumotlar siyosati", desc: "QURAI shaxsga doir ma'lumotlarni qayta ishlash siyosati (ZRU-547): qaysi ma'lumotlar, maqsad, rozilik asosi, saqlash muddati, qayta ishlovchilar, chet elga uzatish, subyekt huquqlari.", crumb: 'Maxfiylik siyosati' },
  ru: { banner: false, title: 'QURAI: политика конфиденциальности и персональных данных', h1: 'Политика конфиденциальности и персональных данных', desc: 'Политика обработки персональных данных QURAI (ЗРУ-547): какие данные, цели, основание — согласие, сроки хранения, обработчики, передача за рубеж, права субъекта.', crumb: 'Политика конфиденциальности' },
};
YURIDIK.rozilik = {
  uz: { banner: false, title: "QURAI: shaxsga doir ma'lumotlarni qayta ishlashga rozilik", h1: "Shaxsga doir ma'lumotlarni qayta ishlashga rozilik", desc: "QURAI: shaxsga doir ma'lumotlarni qayta ishlashga alohida ochiq rozilik matni (ZRU-547).", crumb: 'Rozilik' },
  ru: { banner: false, title: 'QURAI: согласие на обработку персональных данных', h1: 'Согласие на обработку персональных данных', desc: 'QURAI: текст отдельного явного согласия на обработку персональных данных (ЗРУ-547).', crumb: 'Согласие' },
};
function yuridikSahifa(slug, lang) {
  const m = YURIDIK[slug][lang];
  const matn = MATN(`${slug}.${lang}.html`).replace(/\r\n/g, '\n').replace('{{REKVIZIT}}', rekvizitBlok(lang)).replace('{{OPERATOR}}', operatorBlok(lang));
  const body = `      <h1>${ESC(m.h1)}</h1>
      ${m.banner === false ? '' : `<p class="yuridik-banner" data-yuridik-banner role="note">${ESC(BANNER[lang])}</p>`}
      <article class="hujjat">
${matn.trimEnd()}
      </article>`;
  return sahifa({ lang, slug, title: m.title, desc: m.desc, crumb: m.crumb, body });
}

/* ───────── Narx sahifasi ───────── */
const NARX = {
  uz: { title: "QURAI narxlari: bepul boshlash, hujjat va token narxi", h1: "QURAI narxlari: bepul boshlang, keyin reja yoki token bilan", desc: "QURAI narxlari: telefon tasdiqlangach bepul 1000 token; xohlasangiz oylik yoki yillik reja (shaxsiy yoki kompaniya), qo'shimcha tokenlar alohida. Qaysi amal necha token turishi jadvali.", crumb: 'Narxlar',
    lead: `Ro'yxatdan o'tib, telefoningizni tasdiqlaganingizda ${BONUS_TOKEN} token bepul beriladi, karta kerak emas. Smeta yuklash va F-2 qoralamasi token olmaydi. Xohlasangiz keyin oylik yoki yillik reja olasiz.`,
    reja: "Reja shaxsiy yoki kompaniya uchun bo'ladi. Unda 5 soatlik va haftalik foydalanish chegarasi bor. Chegaradan oshganda, ruxsat bersangiz, token balansingizdan sarflanadi; qo'shimcha tokenlarni alohida sotib olasiz. Reja o'zi uzaytirilmaydi: tugash sanasida to'xtaydi. Reja narxlari ilovadagi «Obuna» bo'limida QQS bilan ko'rsatiladi. Sinov rejimida reja so'rov bilan beriladi: administrator tasdiqlagach yoqiladi.",
    rejaSarlavha: 'Oylik va yillik rejalar',
    soon: `1 token = ${TOKEN_SOM} so'm. Paketlar <a href="/#entry-pricing">bosh sahifadagi «Narxlar» bo'limida</a>.`,
    paket: 'Token paketlari', jadval: 'Qaysi amal necha token turadi', amal: 'Amal', tok: 'Narxi (QQS siz)', bepul: 'bepul', token: 'token', som: "so'm",
    izoh: "Hujjat narxi hajmiga qarab o'zgaradi: yuqoridagi qiymat ≈200 hisoblangan katakli (43 qatorli) hujjat uchun. Ilovada eng kam narx tugma yonida, aniq sarf hujjat olingach ko'rinadi. Texnik xato bo'lsa, tokenlar qaytariladi; sarflangan tokenlar qaytarilmaydi (<a href=\"/oferta\">oferta</a>).",
    cta: 'Bepul boshlash', href: '/#entry-account', ikkinchi: 'Imkoniyatlarni ko‘rish', ikkinchiHref: '/smeta' },
  ru: { title: 'Цены QURAI: бесплатный старт, цена документов и токенов', h1: 'Цены QURAI: начните бесплатно, дальше тариф или токены', desc: 'Цены QURAI: 1000 бесплатных токенов после подтверждения телефона; при желании месячный или годовой тариф (личный или для компании), дополнительные токены отдельно. Таблица: какое действие сколько токенов стоит.', crumb: 'Цены',
    lead: `Зарегистрируйтесь и подтвердите телефон: ${BONUS_TOKEN} токенов бесплатно, карта не нужна. Загрузка сметы и черновик Ф-2 токенов не требуют. Позже можно взять месячный или годовой тариф.`,
    reja: 'Тариф бывает личный или для компании. В нём есть лимит на 5 часов и на неделю. Если лимит исчерпан, с вашего разрешения токены списываются с баланса; дополнительные токены покупаются отдельно. Тариф не продлевается сам: он заканчивается в дату окончания. Цены тарифов с НДС показаны в приложении, в разделе «Подписка». В тестовом режиме тариф выдаётся по заявке: после подтверждения администратором.',
    rejaSarlavha: 'Месячные и годовые тарифы',
    soon: `1 токен = ${TOKEN_SOM} сум. Пакеты — <a href="/?til=ru#entry-pricing">на главной, в разделе «Цены»</a>.`,
    paket: 'Пакеты токенов', jadval: 'Что сколько токенов стоит', amal: 'Действие', tok: 'Цена (без НДС)', bepul: 'бесплатно', token: 'токенов', som: 'сум',
    izoh: 'Стоимость документа зависит от объёма: значение выше — для документа на ≈200 расчётных ячеек (43 строки). В приложении минимальная цена указана у кнопки, точный расход виден после получения документа. При технической ошибке токены возвращаются; потраченные токены не возвращаются (<a href="/ru/oferta">оферта</a>).',
    cta: 'Начать бесплатно', href: '/?til=ru#entry-account', ikkinchi: 'Посмотреть возможности', ikkinchiHref: '/ru/smeta' },
};
export function tokenQatorlari(lang) {
  const bepul = BEPUL.map((b) => ({ nom: L(lang, b), token: 0 }));
  const pullik = HUJJAT_NARXLARI.map((h) => ({ nom: L(lang, h.nom), token: Math.ceil(h.som / TOKEN_SOM), som: h.som, izoh: L(lang, h.izoh) }));
  return [...pullik, ...bepul];
}
function narxSahifa(lang) {
  const m = NARX[lang];
  const qator = tokenQatorlari(lang).map((q) => `<tr><td>${ESC(q.nom)}${q.izoh ? `<br /><small>${ESC(q.izoh)}</small>` : ''}</td><td>${q.token === 0 ? ESC(m.bepul) : `≈ ${q.token} ${ESC(m.token)}<br /><small>${sonFormat(q.som)} ${ESC(m.som)}</small>`}</td></tr>`).join('\n      ');
  const body = `      <h1>${ESC(m.h1)}</h1>
      <p class="lead">${ESC(m.lead)}</p>
      <p class="note" data-rejim="sinov" data-testid="sinov-izoh">${lang === 'ru'
    ? `В тестовом режиме: ${BONUS_TOKEN} бесплатных токенов после подтверждения телефона; дополнительные токены вручную начисляет администратор (Telegram: <a data-rek-havola="tg" href="https://t.me/${ESC(aloqa.telegram)}"><span data-rek="aloqa.telegram">@${ESC(aloqa.telegram)}</span></a>). Онлайн-оплата и банковские счета пока недоступны.`
    : `Sinov rejimida: telefon tasdiqlangach ${BONUS_TOKEN} bepul token; qo'shimcha tokenni administrator qo'lda beradi (Telegram: <a data-rek-havola="tg" href="https://t.me/${ESC(aloqa.telegram)}"><span data-rek="aloqa.telegram">@${ESC(aloqa.telegram)}</span></a>). Onlayn to'lov va bank schet hozircha yo'q.`}</p>
      <p><a class="cta" href="${m.href}">${ESC(m.cta)}</a><a class="cta ikkinchi" href="${m.ikkinchiHref}">${ESC(m.ikkinchi)}</a></p>
      <h2>${ESC(m.rejaSarlavha)}</h2>
      <p data-narx-reja>${ESC(m.reja)}</p>
      <h2>${ESC(m.paket)}</h2>
      <div id="narx-paketlar">
        <p class="narx-tezda" data-narx-tezda>${m.soon}</p>
        <ul class="narx-jadval" data-narx-jadval hidden></ul>
      </div>
      <h2>${ESC(m.jadval)}</h2>
      <table class="narx">
      <thead><tr><th>${ESC(m.amal)}</th><th>${ESC(m.tok)}</th></tr></thead>
      <tbody>
      ${qator}
      </tbody>
      </table>
      <p class="note">${m.izoh}</p>`;
  return sahifa({ lang, slug: 'narx', title: m.title, desc: m.desc, crumb: m.crumb, body });
}

/* ───────── Rus landing (/ru) ───────── */
function ruLanding() {
  const c = sotuvCopy; const lang = 'ru';
  const title = 'QURAI — цифровое рабочее место для строительства: смета, Ф-2, склад';
  const desc = 'QURAI: загрузите смету из Excel, введите объёмы и получите акт Ф-2. Загрузка и черновик бесплатны, 1000 токенов после подтверждения телефона. Сайт, Android и Windows.';
  const body = `      <h1>${ESC(L(lang, c.headline))}<br />${ESC(L(lang, c.headlineIzoh))}</h1>
      <p class="lead">${ESC(desc)}</p>
      <p><a class="cta" href="/?til=ru#entry-account">Начать бесплатно</a><a class="cta ikkinchi" href="/ru/narx">Цены</a><a class="cta ikkinchi" data-demo href="https://t.me/${ESC(aloqa.telegram)}">${ESC(L(lang, c.footer.demo))}</a></p>
      <ul class="foyda">
${c.benefits.map((b) => `        <li><b>${ESC(L(lang, b.title))}</b>${ESC(L(lang, b.detail))}</li>`).join('\n')}
      </ul>
      <h2>${ESC(L(lang, c.audienceTitle))}</h2>
      <ul class="foyda">
${c.audience.map((b) => `        <li><b>${ESC(L(lang, b.title))}</b>${ESC(L(lang, b.detail))}</li>`).join('\n')}
      </ul>
      <section><h2>Разделы</h2><p><a href="/ru/smeta">AI-смета</a> · <a href="/ru/f2">Ф-2 и документы</a> · <a href="/ru/ombor">Склад</a> · <a href="/ru/narx">Цены</a> · <a href="/ru/ilova">Приложение: Android, Windows, веб; iPhone — через браузер</a></p></section>
      <p class="note">Возможности зависят от настроек компании и роли пользователя.</p>`;
  return sahifa({ lang, slug: '', title, desc, crumb: 'QURAI', body });
}

/** Barcha yangi sahifalar: nisbiy yo'l (public/ ga nisbatan) -> HTML (yamoqlangan). */
export function yangiSahifalar() {
  const m = {};
  for (const lang of ['uz', 'ru']) {
    const p = lang === 'ru' ? 'ru/' : '';
    m[`${p}narx.html`] = narxSahifa(lang);
    m[`${p}oferta.html`] = yuridikSahifa('oferta', lang);
    m[`${p}shartlar.html`] = yuridikSahifa('shartlar', lang);
    for (const s of ['sinov-shartlar', 'maxfiylik-siyosati', 'rozilik']) m[`${p}${s}.html`] = yuridikSahifa(s, lang);
  }
  m['ru/index.html'] = ruLanding();
  return Object.fromEntries(Object.entries(m).map(([k, v]) => [k, yamoqla(v)]));
}

const YAMOQ_ISTISNO = new Set(['google0c9bec61deca01ac.html', 'turnstile-ilova.html']);
function mavjudSahifalar() {
  const yangi = new Set(Object.keys(yangiSahifalar()));
  const royxat = [...readdirSync(PUB).filter((f) => f.endsWith('.html')), ...readdirSync(join(PUB, 'ru')).filter((f) => f.endsWith('.html')).map((f) => `ru/${f}`)];
  return royxat.filter((f) => !YAMOQ_ISTISNO.has(f) && !yangi.has(f));
}

/* ───────── sitemap ───────── */
const hl = (slug) => `<xhtml:link rel="alternate" hreflang="uz" href="${ORIGIN}/${slug}"/><xhtml:link rel="alternate" hreflang="ru" href="${ORIGIN}/ru/${slug}"/>`;
const SITEMAP_YOZUVLAR = [
  ['/narx', 'monthly', '0.8', hl('narx')], ['/oferta', 'yearly', '0.4', hl('oferta')], ['/shartlar', 'yearly', '0.4', hl('shartlar')],
  ['/ru/narx', 'monthly', '0.7', hl('narx')], ['/ru/oferta', 'yearly', '0.3', hl('oferta')], ['/ru/shartlar', 'yearly', '0.3', hl('shartlar')],
  ['/sinov-shartlar', 'yearly', '0.4', hl('sinov-shartlar')], ['/maxfiylik-siyosati', 'yearly', '0.4', hl('maxfiylik-siyosati')], ['/rozilik', 'yearly', '0.3', hl('rozilik')],
  ['/ru/sinov-shartlar', 'yearly', '0.3', hl('sinov-shartlar')], ['/ru/maxfiylik-siyosati', 'yearly', '0.3', hl('maxfiylik-siyosati')], ['/ru/rozilik', 'yearly', '0.3', hl('rozilik')],
  ['/ru', 'weekly', '0.9', `<xhtml:link rel="alternate" hreflang="uz" href="${ORIGIN}/"/><xhtml:link rel="alternate" hreflang="ru" href="${ORIGIN}/ru"/>`],
];
export function sitemapYamoqla(xml) {
  let x = xml;
  const bosh = `<url><loc>${ORIGIN}/</loc>`;
  if (x.includes(bosh) && !x.includes(`<loc>${ORIGIN}/</loc><xhtml:link`)) x = x.replace(bosh, `${bosh}<xhtml:link rel="alternate" hreflang="uz" href="${ORIGIN}/"/><xhtml:link rel="alternate" hreflang="ru" href="${ORIGIN}/ru"/>`);
  for (const [yol, freq, pr, links] of SITEMAP_YOZUVLAR) {
    if (x.includes(`<loc>${ORIGIN}${yol}</loc>`)) continue;
    x = x.replace('</urlset>', `  <url><loc>${ORIGIN}${yol}</loc>${links}<lastmod>${SANA}</lastmod><changefreq>${freq}</changefreq><priority>${pr}</priority></url>\n</urlset>`);
  }
  return x;
}

/** Barcha kutilgan fayllar: public/ ga nisbatan yo'l -> matn. */
export function kutilgan() {
  const out = { ...yangiSahifalar() };
  for (const f of mavjudSahifalar()) out[f] = yamoqla(readFileSync(join(PUB, f), 'utf8'));
  out['sitemap.xml'] = sitemapYamoqla(readFileSync(join(PUB, 'sitemap.xml'), 'utf8'));
  return out;
}
export function nomuvofiq() {
  return Object.entries(kutilgan()).filter(([f, s]) => !existsSync(join(PUB, f)) || readFileSync(join(PUB, f), 'utf8') !== s).map(([f]) => f);
}

if (process.argv[1] && resolve(process.argv[1]) === fileURLToPath(import.meta.url)) {
  if (process.argv.includes('--check')) {
    const bad = nomuvofiq();
    if (bad.length) { console.error(`sayt-yigish: eskirgan: ${bad.join(', ')}. Ishga tushiring: node scripts/sayt-yigish.mjs`); process.exit(1); }
    console.log('sayt-yigish: mos');
  } else {
    mkdirSync(join(PUB, 'ru'), { recursive: true });
    for (const [f, s] of Object.entries(kutilgan())) writeFileSync(join(PUB, f), s, 'utf8');
    console.log('sayt-yigish: yozildi');
  }
}
