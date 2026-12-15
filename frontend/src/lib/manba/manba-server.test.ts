/** Ro'yxat manbasi - SERVER: tekshirish, uzunlik cheklovi, PII tozalash, kanal aniqlash. Mijoz yuborgan kanalga ishonilmaydi. */
import { describe, expect, it } from 'vitest';
import { KANALLAR, kanalAniqla, manbaCookieOqi, manbaTozala, referrerTozala } from './manba-server';

const k = (raw: unknown, ilovaSarlavha?: string | null) => manbaTozala({ raw, ilovaSarlavha }).kanal;

describe('kanal aniqlash', () => {
  it.each([
    [{ klik_turi: 'gclid', klik_id: 'x' }, 'google_ads'],
    [{ utm_source: 'google', utm_medium: 'cpc' }, 'google_ads'],
    [{ utm_source: 'Google', utm_medium: 'organic' }, 'organic_search'],
    [{ klik_turi: 'fbclid', klik_id: 'x' }, 'facebook'],
    [{ utm_source: 'facebook', utm_medium: 'paid_social' }, 'facebook'],
    [{ utm_source: 'ig', utm_medium: 'social' }, 'instagram'],
    [{ klik_turi: 'fbclid', klik_id: 'x', utm_source: 'instagram' }, 'instagram'],
    [{ utm_source: 'telegram', utm_medium: 'post' }, 'telegram'],
    [{ referrer: 'www.google.com/search' }, 'organic_search'],
    [{ referrer: 'yandex.ru/search' }, 'organic_search'],
    [{ referrer: 'l.instagram.com/' }, 'instagram'],
    [{ referrer: 'm.facebook.com/' }, 'facebook'],
    [{ referrer: 't.me/qurai_uz/12' }, 'telegram'],
    [{ referrer: 'blog.example.uz/maqola' }, 'referral'],
    [{ ref_kod: 'do-st1' }, 'referral'],
    [{ klik_turi: 'yclid', klik_id: 'x' }, 'boshqa'],
    [{ utm_source: 'newsletter', utm_medium: 'email' }, 'boshqa'],
    [{}, 'direct'],
  ])('%j -> %s', (raw, kutilgan) => { expect(k(raw)).toBe(kutilgan); });

  it('to\'lovli reklama belgisi referrerdan ustun (utm google cpc + referrer boshqa sayt)', () => {
    expect(k({ utm_source: 'google', utm_medium: 'cpc', referrer: 'blog.example.uz/x' })).toBe('google_ads');
  });

  it('ilova sarlavhasi (X-Smeta-Desktop-Version) -> kanal ilova, platforma ilova', () => {
    const m = manbaTozala({ raw: undefined, ilovaSarlavha: '1.4.2' });
    expect(m).toMatchObject({ kanal: 'ilova', platforma: 'ilova' });
    expect(k({ utm_source: 'google' }, '1.4.2')).toBe('ilova');
    expect(k({}, '   ')).toBe('direct');
  });

  it('mijoz yuborgan kanal e\'tiborsiz: serverda qayta hisoblanadi', () => {
    expect(k({ kanal: 'google_ads' })).toBe('direct');
    expect(k({ kanal: 'ilova', platforma: 'ilova' })).toBe('direct');
  });

  it('har natija ruxsat etilgan kanallardan', () => {
    for (const raw of [{}, { utm_source: 'x' }, { referrer: 'a.b/c' }, null, 5, 'satr', []]) expect(KANALLAR).toContain(k(raw));
    expect(kanalAniqla({ platforma: 'veb' })).toBe('direct');
  });
});

describe('tekshirish va cheklash', () => {
  it('uzunlik: utm/klik id 100, referrer 200, landing 200, til 10', () => {
    const m = manbaTozala({ raw: { utm_source: 'a'.repeat(500), utm_campaign: 'c'.repeat(500), klik_turi: 'gclid', klik_id: 'k'.repeat(500),
      referrer: 'https://x.com/' + 'p'.repeat(500), landing: '/' + 'l'.repeat(500), til: 'uz'.repeat(20), ref_kod: 'r'.repeat(500) } });
    expect(m.utm_source).toHaveLength(100); expect(m.utm_campaign).toHaveLength(100); expect(m.klik_id).toHaveLength(100);
    expect(m.ref_kod).toHaveLength(100); expect(m.til).toHaveLength(10);
    expect(m.referrer!.length).toBeLessThanOrEqual(200); expect(m.landing!.length).toBeLessThanOrEqual(200);
  });

  it('klik_turi faqat gclid/fbclid/yclid/ttclid; id bo\'lmasa tur ham yozilmaydi', () => {
    expect(manbaTozala({ raw: { klik_turi: 'x', klik_id: 'a' } }).klik_turi).toBeUndefined();
    expect(manbaTozala({ raw: { klik_turi: 'gclid' } }).klik_turi).toBeUndefined();
    expect(manbaTozala({ raw: { klik_turi: 'ttclid', klik_id: 'a' } })).toMatchObject({ klik_turi: 'ttclid', klik_id: 'a' });
  });

  it('PII: referrerdan query/hash/userinfo/email/uzun id olib tashlanadi; emailli utm tashlanadi', () => {
    expect(referrerTozala('https://u:p@www.google.com/search?q=ali%40mail.uz&email=a@b.uz#f')).toBe('www.google.com/search');
    expect(referrerTozala('https://x.com/u/ali@mail.uz/o/998901234567')).toBe('x.com/u/o/:id');
    const m = manbaTozala({ raw: { utm_source: 'a@b.uz', ref_kod: 'x@y.uz', referrer: 'https://x.com/?e=a@b.uz' } });
    expect(m.utm_source).toBeUndefined(); expect(m.ref_kod).toBeUndefined();
    expect(JSON.stringify(m)).not.toContain('@');
  });

  it('o\'z domen referrer i manba emas; landing faqat yo\'l ("/" bilan boshlanadigan, querysiz)', () => {
    expect(manbaTozala({ raw: { referrer: 'https://qurai.uz/kirish?x=1' } }).referrer).toBeUndefined();
    expect(manbaTozala({ raw: { landing: '/ilova?utm_source=x#y' } }).landing).toBe('/ilova');
    expect(manbaTozala({ raw: { landing: 'https://evil.example/x' } }).landing).toBeUndefined();
  });

  it('birinchi_tashrif faqat yaroqli ISO sana; boshqa maydonlar (noma\'lum kalit) o\'tmaydi', () => {
    expect(manbaTozala({ raw: { birinchi_tashrif: '2026-12-01T10:00:00Z' } }).birinchi_tashrif).toBe('2026-12-01T10:00:00.000Z');
    expect(manbaTozala({ raw: { birinchi_tashrif: 'ertaga' } }).birinchi_tashrif).toBeUndefined();
    const m = manbaTozala({ raw: { utm_source: 'x', __proto__x: 1, parol: 'sir', ip: '1.2.3.4' } }) as Record<string, unknown>;
    expect(m.parol).toBeUndefined(); expect(m.ip).toBeUndefined();
  });

  it('boshqaruv belgilari olib tashlanadi', () => {
    expect(manbaTozala({ raw: { utm_campaign: 'a\u0000b\nc' } }).utm_campaign).toBe('abc');
  });
});

describe('cookie', () => {
  it('qurai_manba cookie JSON ni o\'qiydi; yaroqsiz - undefined', () => {
    const v = encodeURIComponent(JSON.stringify({ utm_source: 'google', utm_medium: 'cpc' }));
    expect(manbaCookieOqi(`a=1; qurai_manba=${v}; b=2`)).toEqual({ utm_source: 'google', utm_medium: 'cpc' });
    expect(manbaCookieOqi('qurai_manba=%7Byomon')).toBeUndefined();
    expect(manbaCookieOqi('qurai_manba=' + 'x'.repeat(4000))).toBeUndefined();
    expect(manbaCookieOqi(null)).toBeUndefined();
  });
});
