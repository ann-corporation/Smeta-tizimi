/** Token li yo'l hech qayerga saqlanmaydi: manba.js, server tozalash va kamchilik izi. Sintetik tokenlar. */
import { readFileSync } from 'node:fs';
import { createRequire } from 'node:module';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { describe, expect, it } from 'vitest';
import { yolTozala } from './kamchilik/tozala';
import { MAXFIY_YOLLAR, yolMaxfiy } from './maxfiy-yol';
import { manbaTozala } from './manba/manba-server';

type Manba = Record<string, string>;
type Api = { KALIT: string; COOKIE: string; MAXFIY_YOLLAR: string[]; oqi: (w: unknown) => Manba | null; yigish: (w: unknown) => Manba };
createRequire(import.meta.url)('../../public/manba.js');
const manba = (globalThis as unknown as { quraiManba: Api }).quraiManba;

const SIR = 'SirliToken_0123456789a';   // 22 belgi - haqiqiy token shakli

function oyna(pathname: string, referrer = '', oldin?: Manba) {
  const st = new Map<string, string>();
  let cookie = '';
  if (oldin) { st.set(manba.KALIT, JSON.stringify(oldin)); cookie = `${manba.COOKIE}=${encodeURIComponent(JSON.stringify(oldin))}`; }
  const w = {
    localStorage: { getItem: (k: string) => st.get(k) ?? null, setItem: (k: string, v: string) => { st.set(k, v); } },
    document: { referrer, documentElement: { lang: 'uz' }, get cookie() { return cookie; }, set cookie(s: string) { cookie = s.split(';')[0]; } },
    location: { search: '', pathname, hostname: 'qurai.uz', protocol: 'https:' },
    navigator: { language: 'uz' },
  };
  return { w, hammasi: () => [...st.values(), decodeURIComponent(cookie)].join('|') };
}

describe('maxfiy yo‘l', () => {
  it.each([...MAXFIY_YOLLAR])('/%s/<token> yorliqqa keladi — manba.js, server va kamchilik izida', (bolim) => {
    const yol = `/${bolim}/${SIR}`, yorliq = `/${bolim}/:token`;
    expect(yolMaxfiy(yol)).toBe(yorliq);
    expect(yolTozala(`https://qurai.uz${yol}?x=1#y`)).toBe(yorliq);
    expect(manbaTozala({ raw: { landing: yol, referrer: `boshqa.example${yol}` } })).toMatchObject({ landing: yorliq, referrer: `boshqa.example${yorliq}` });
    const o = oyna(yol, `https://boshqa.example${yol}`);
    expect(manba.yigish(o.w)).toMatchObject({ landing: yorliq, referrer: `boshqa.example${yorliq}` });
    expect(o.hammasi()).not.toContain(SIR);
  });

  it('oldin saqlanib qolgan token ham localStorage va cookie dan tozalanadi', () => {
    const o = oyna('/', '', { landing: `/t/${SIR}`, birinchi_tashrif: '2027-01-01T00:00:00.000Z', utm_source: 'x' });
    expect(manba.yigish(o.w)).toMatchObject({ landing: '/t/:token', utm_source: 'x' });
    expect(o.hammasi()).not.toContain(SIR);
  });

  it('ochiq yo‘llar o‘zgarmaydi', () => {
    for (const y of ['/', '/t', '/taklif', '/tekshir', '/tender/5', '/uy/majmua', '/bozor/e/7', '/admin/f2', '/haqida', '/q/bosh']) expect(yolMaxfiy(y)).toBe(y);
  });

  it('manba.js ro‘yxati bir xil; App.tsx dagi har parametrli ochiq marshrut yo maxfiy, yo ochiqligi aytilgan', () => {
    expect(manba.MAXFIY_YOLLAR).toEqual([...MAXFIY_YOLLAR]);
    const app = readFileSync(join(dirname(fileURLToPath(import.meta.url)), '../App.tsx'), 'utf8');
    const parametrli = [...app.matchAll(/path="\/([^":*]+)\/:[A-Za-z]+"/g)].map((m) => m[1]);
    const OCHIQ = ['tender', 'uy', 'bozor/e', 'bozor/s'];
    expect(parametrli.length).toBeGreaterThan(5);
    expect(parametrli.filter((p) => !OCHIQ.includes(p) && !(MAXFIY_YOLLAR as readonly string[]).includes(p))).toEqual([]);
  });
});
