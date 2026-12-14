/**
 * Ro'yxat manbasi (first-touch) - mijoz tomoni (public/manba.js): URL/referrer tahlili, PII tozalash, bir marta saqlash (qayta yozilmaydi).
 */
import { createRequire } from 'node:module';
import { describe, expect, it } from 'vitest';
import { manbaYuk } from './manba-yuk';

type Manba = Record<string, string>;
type Api = {
  KALIT: string; COOKIE: string; KUN: number;
  parse: (o: { search?: string; referrer?: string; pathname?: string; host?: string; til?: string; now?: number }) => Manba;
  referrerTozala: (ref: string, ownHost?: string) => string;
  oqi: (w: unknown) => Manba | null;
  yigish: (w: unknown) => Manba;
};
// public/manba.js brauzerda klassik skript (globalThis.quraiManba); testda yuklab, global dan olinadi.
createRequire(import.meta.url)('../../../public/manba.js');
const manba = (globalThis as unknown as { quraiManba: Api }).quraiManba;

/** Soxta brauzer oynasi: localStorage + cookie (Max-Age yozuvlari ham kuzatiladi). */
function oyna(o: { search?: string; referrer?: string; pathname?: string; til?: string; storageYopiq?: boolean } = {}) {
  const st = new Map<string, string>();
  const cookies = new Map<string, string>();
  const yozilgan: string[] = [];
  const w = {
    localStorage: o.storageYopiq
      ? { getItem() { throw new Error('yopiq'); }, setItem() { throw new Error('yopiq'); } }
      : { getItem: (k: string) => st.get(k) ?? null, setItem: (k: string, v: string) => { st.set(k, v); } },
    document: {
      referrer: o.referrer ?? '', documentElement: { lang: o.til ?? 'uz' },
      get cookie() { return [...cookies].map(([k, v]) => `${k}=${v}`).join('; '); },
      set cookie(s: string) { yozilgan.push(s); const [kv] = s.split(';'); const i = kv.indexOf('='); cookies.set(kv.slice(0, i), kv.slice(i + 1)); },
    },
    location: { search: o.search ?? '', pathname: o.pathname ?? '/', hostname: 'qurai.uz', protocol: 'https:' },
    navigator: { language: 'ru-RU' },
  };
  return { w, st, cookies, yozilgan };
}

describe('manba.parse (URL -> yuk)', () => {
  it('utm_*, click id, landing, til va vaqtni oladi', () => {
    const p = manba.parse({ search: '?utm_source=google&utm_medium=cpc&utm_campaign=bahor&utm_content=a1&utm_term=smeta+dastur&gclid=ABC123', pathname: '/ilova', host: 'qurai.uz', til: 'uz', now: Date.UTC(2026, 11, 14, 8, 0, 0) });
    expect(p).toMatchObject({ utm_source: 'google', utm_medium: 'cpc', utm_campaign: 'bahor', utm_content: 'a1', utm_term: 'smeta dastur', klik_turi: 'gclid', klik_id: 'ABC123', landing: '/ilova', til: 'uz', platforma: 'veb' });
    expect(p.birinchi_tashrif).toBe('2026-12-14T08:00:00.000Z');
  });

  it.each([['gclid'], ['fbclid'], ['yclid'], ['ttclid']])('%s: tur + id saqlanadi', (nom) => {
    const p = manba.parse({ search: `?${nom}=XYZ`, pathname: '/' });
    expect(p.klik_turi).toBe(nom); expect(p.klik_id).toBe('XYZ');
  });

  it('click id 100 belgiga qisqartiriladi; utm ham', () => {
    const p = manba.parse({ search: `?gclid=${'a'.repeat(250)}&utm_campaign=${'b'.repeat(250)}`, pathname: '/' });
    expect(p.klik_id).toHaveLength(100); expect(p.utm_campaign).toHaveLength(100);
  });

  it('?ref= va ?taklif= ref_kod bo\'ladi (mavjud ref sxemasi yo\'q - yangi, faqat saqlanadi)', () => {
    expect(manba.parse({ search: '?ref=do-st1', pathname: '/' }).ref_kod).toBe('do-st1');
    expect(manba.parse({ search: '?taklif=T-77', pathname: '/' }).ref_kod).toBe('T-77');
  });

  it('landing querysiz; email ko\'rinishidagi parametr (PII) tashlanadi', () => {
    const p = manba.parse({ search: '?utm_source=a@b.uz&utm_campaign=ok', pathname: '/haqida?x=1#y' });
    expect(p.landing).toBe('/haqida'); expect(p.utm_source).toBeUndefined(); expect(p.utm_campaign).toBe('ok');
  });

  it('parametrsiz tashrif ham yoziladi (landing + vaqt), utm yo\'q', () => {
    const p = manba.parse({ search: '', pathname: '/', now: 0 });
    expect(Object.keys(p).sort()).toEqual(['birinchi_tashrif', 'landing', 'platforma']);
  });
});

describe('manba.referrerTozala (PII)', () => {
  it('host + yo\'l, query/hash/userinfo/port yo\'q', () => {
    expect(manba.referrerTozala('https://user:pw@www.Google.com:8443/search/web?q=maxfiy&email=a@b.uz#x')).toBe('www.google.com/search/web');
  });
  it('@ li va uzun raqamli segmentlar tozalanadi', () => {
    expect(manba.referrerTozala('https://forum.example.com/u/ali@mail.uz/post/1234567890')).toBe('forum.example.com/u/post/:id');
  });
  it('o\'z domenimizdan o\'tish - manba emas; yaroqsiz/begona protokol - bo\'sh', () => {
    expect(manba.referrerTozala('https://qurai.uz/kirish?x=1', 'qurai.uz')).toBe('');
    expect(manba.referrerTozala('https://app.qurai.uz/x', 'qurai.uz')).toBe('');
    expect(manba.referrerTozala('javascript:alert(1)')).toBe('');
    expect(manba.referrerTozala('')).toBe('');
    expect(manba.referrerTozala('not a url')).toBe('');
  });
  it('200 belgiga cheklanadi', () => {
    expect(manba.referrerTozala('https://x.com/' + 'a'.repeat(500)).length).toBeLessThanOrEqual(200);
  });
});

describe('manba.yigish (first-touch: bir marta, qayta yozilmaydi)', () => {
  it('birinchi tashrif localStorage va cookie (90 kun) ga yoziladi', () => {
    const o = oyna({ search: '?utm_source=facebook&fbclid=F1', referrer: 'https://l.facebook.com/l.php?u=https%3A%2F%2Fqurai.uz&h=xyz', pathname: '/ilova' });
    const p = manba.yigish(o.w);
    expect(p).toMatchObject({ utm_source: 'facebook', klik_turi: 'fbclid', referrer: 'l.facebook.com/l.php', landing: '/ilova' });
    expect(JSON.parse(o.st.get(manba.KALIT)!)).toEqual(p);
    expect(JSON.parse(decodeURIComponent(o.cookies.get(manba.COOKIE)!))).toEqual(p);
    expect(o.yozilgan[0]).toContain(`Max-Age=${90 * 86400}`); expect(o.yozilgan[0]).toContain('SameSite=Lax'); expect(o.yozilgan[0]).toContain('Path=/');
  });

  it('ikkinchi tashrif (boshqa utm, boshqa sahifa) birinchisini QAYTA YOZMAYDI', () => {
    const o = oyna({ search: '?utm_source=google&utm_campaign=birinchi', pathname: '/' });
    const birinchi = manba.yigish(o.w);
    const yozuvlar = o.yozilgan.length;
    o.w.location.search = '?utm_source=facebook&utm_campaign=ikkinchi&gclid=ZZ'; o.w.location.pathname = '/boshqa'; o.w.document.referrer = 'https://t.me/kanal';
    const ikkinchi = manba.yigish(o.w);
    expect(ikkinchi).toEqual(birinchi);
    expect(ikkinchi.utm_campaign).toBe('birinchi');
    expect(JSON.parse(o.st.get(manba.KALIT)!).utm_campaign).toBe('birinchi');
    expect(o.yozilgan.length).toBe(yozuvlar);   // cookie ham qayta yozilmadi
  });

  it('localStorage tozalansa ham cookie dan tiklanadi (asl first-touch saqlanadi)', () => {
    const o = oyna({ search: '?utm_campaign=asl', pathname: '/' });
    const asl = manba.yigish(o.w);
    o.st.clear(); o.w.location.search = '?utm_campaign=yangi';
    const qayta = manba.yigish(o.w);
    expect(qayta).toEqual(asl);
    expect(JSON.parse(o.st.get(manba.KALIT)!).utm_campaign).toBe('asl');
  });

  it('cookie o\'chsa ham localStorage dan cookie qayta tiklanadi', () => {
    const o = oyna({ search: '?utm_campaign=asl' });
    const asl = manba.yigish(o.w);
    o.cookies.clear(); o.w.location.search = '?utm_campaign=yangi';
    expect(manba.yigish(o.w)).toEqual(asl);
    expect(JSON.parse(decodeURIComponent(o.cookies.get(manba.COOKIE)!))).toEqual(asl);
  });

  it('localStorage yopiq bo\'lsa ham (cookie bilan) ishlaydi va throw qilmaydi', () => {
    const o = oyna({ search: '?utm_source=google', storageYopiq: true });
    expect(() => manba.yigish(o.w)).not.toThrow();
    expect(manba.oqi(o.w)?.utm_source).toBe('google');
  });

  it('ichki referrer manba hisoblanmaydi (qurai.uz dan qurai.uz ga)', () => {
    const o = oyna({ referrer: 'https://qurai.uz/ilova?x=1' });
    expect(manba.yigish(o.w).referrer).toBeUndefined();
  });

  it('manbaYuk() saqlangan manbani o\'qiydi (ro\'yxat so\'rovlariga qo\'shiladi)', () => {
    const o = oyna({ search: '?utm_source=tiktok&ttclid=T1' });
    manba.yigish(o.w);
    const eski = (globalThis as { localStorage?: unknown }).localStorage;
    Object.defineProperty(globalThis, 'localStorage', { value: o.w.localStorage, configurable: true });
    try { expect(manbaYuk()).toMatchObject({ utm_source: 'tiktok', klik_turi: 'ttclid' }); }
    finally { Object.defineProperty(globalThis, 'localStorage', { value: eski, configurable: true }); }
  });
});
