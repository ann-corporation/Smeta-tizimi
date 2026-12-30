/**
 * Yig'ish bo'laklarini guruhlash (2026-12-30). 100+ lazy sahifa umumiy modullarni mayda bo'laklarga bo'lib yuborgan edi: ommaviy bosh sahifa 71,
 * qobiqning Bosh sahifasi 352 ta .js so'rovi. Bu yerda FAQAT baribir birga yuklanadigan modullar yig'iladi — hech bir sahifa ortiqcha kod olmaydi:
 *  - `asos`: main.tsx ning statik zanjiri (har ochilishda keladi);
 *  - `ilova`: App.tsx ning undan ortgan statik zanjiri. Alohida, chunki App til lug'ati kelgach bajariladi (modul darajasidagi `t()`);
 *  - `qobiq-umumiy`: ikkala qobiq (/q va /admin) ham oladigan, ochiq sahifalarga va yordamchiga kerak bo'lmagan modullar.
 * Har guruh import bo'yicha yopiq to'plam, shuning uchun bo'laklar orasida aylana import paydo bo'lmaydi.
 */
const birxil = (id) => id.replaceAll('\\', '/').split('?')[0];

/** Kirmagan odam ochadigan (App.tsx dagi) sahifalar va ularda ham chiqadigan yordamchi: qobiq guruhi ularga yuklanmasin. */
export const OCHIQ_SAHIFALAR = [
  'kirish/KirishSahifa.tsx', 'kirish/QoshilSahifa.tsx', 'kirish/TaklifSahifa.tsx', 'kirish/UlashSahifa.tsx', 'kirish/KompaniyaTaklifSahifa.tsx',
  'telegram/TgKirish.tsx', 'tender/TenderOchiq.tsx', 'bozor/BozorOchiq.tsx', 'uy-sotish/UyOchiq.tsx', 'ochiq-sotuv/MahsulotSotuv.tsx',
  'imzo/ImzoTekshiruv.tsx', 'imzo/ImzoKodTekshiruv.tsx', 'tekshiruv/TekshiruvPanel.tsx', 'bitim-eshik/BitimEshik.tsx',
  'admin/yuk-tashish/YukOchiq.tsx', 'umumiy/ui/AiHelper.tsx',
];

/** Sof: modul id -> guruh nomi. @param {string} src `.../src/` @param {(id: string) => readonly string[] | null} importlar */
export function guruhXaritasi(src, importlar) {
  const yopilma = (...fayllar) => {
    const korildi = new Set();
    const navbat = fayllar.map((f) => src + f);
    while (navbat.length) {
      const id = navbat.pop();
      if (korildi.has(id)) continue;
      const keyingi = importlar(id);
      if (!keyingi) continue;
      korildi.add(id);
      navbat.push(...keyingi);
    }
    return korildi;
  };
  const asos = yopilma('main.tsx');
  const ilova = yopilma('App.tsx');
  const eskiQobiq = yopilma('admin/AdminShell.tsx');
  const ochiq = yopilma(...OCHIQ_SAHIFALAR);
  const xarita = new Map();
  for (const id of asos) if (id !== src + 'main.tsx') xarita.set(id, 'asos');
  for (const id of ilova) if (id !== src + 'App.tsx' && !xarita.has(id)) xarita.set(id, 'ilova');
  for (const id of yopilma('qobiq/QobiqShell.tsx')) if (eskiQobiq.has(id) && !ochiq.has(id) && !xarita.has(id)) xarita.set(id, 'qobiq-umumiy');
  return xarita;
}

/** Rolldown `codeSplitting.groups[].name` funksiyasi. @param {string} ildiz frontend papkasi */
export function chunkGuruhi(ildiz) {
  const src = birxil(ildiz) + '/src/';
  let xarita = null;
  return (id, ctx) => {
    xarita ??= guruhXaritasi(src, (m) => ctx.getModuleInfo(m)?.importedIds ?? null);
    return xarita.get(id) ?? null;
  };
}

/**
 * index.html: App bo'lagi va uning statik importlari uchun `modulepreload`. App main.tsx dan dinamik import qilinadi, shuning uchun brauzer uni
 * faqat main (va ruscha odamda — lug'at) kelib bajarilgach so'rardi; endi birga yuklanadi. Bajarilish tartibi o'zgarmaydi.
 */
export function ilovaPreload() {
  return {
    name: 'ilova-preload',
    apply: 'build',
    transformIndexHtml: {
      order: 'post',
      handler(html, ctx) {
        const app = Object.values(ctx.bundle ?? {}).find((c) => c.type === 'chunk' && birxil(c.facadeModuleId ?? '').endsWith('/src/App.tsx'));
        if (!app) return undefined;
        const korildi = new Set();
        const yur = (f) => { if (korildi.has(f)) return; korildi.add(f); for (const i of ctx.bundle[f]?.imports ?? []) yur(i); };
        yur(app.fileName);
        return [...korildi].filter((f) => !html.includes(f)).map((f) => ({ tag: 'link', attrs: { rel: 'modulepreload', crossorigin: true, href: '/' + f }, injectTo: 'head' }));
      },
    },
  };
}
