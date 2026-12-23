import { describe, expect, it, vi } from 'vitest';
import { asosiyHavola, navigatorHavola, qurilma } from './navigator';
import { qulayTartib, surish, yolTaxmini } from './tartib';
import { doskaTekshir, qisqaMuddat, guruhi, joyYangi, kechikish, muddat, xulosa, yukQatori, type DoskaYuk } from './doska';
import { joylarTekshir, obyektlardanJoylar, yaqinJoy } from './joylar';
import { joyGuruhlari } from './useJoylar';
import { bekatlarTekshir, keyingiManzil } from './bekat';
import { plitkaBloklanganmi, xaritaQamrov, xaritaTanla, type XaritaProvayder } from './xarita';
import { dunyoPiksel } from '../yuk-tashish/geo';

const A = { lat: 40.1, lng: 65.3 }, B = { lat: 40.2, lng: 65.4 }, C = { lat: 40.3, lng: 65.5 };

describe('navigator havolasi', () => {
  it('bitta havolada hamma bekat: oxirgisi manzil, qolgani via', () => {
    const h = navigatorHavola([A, B, C])!;
    expect(h.navigator).toBe('yandexnavi://build_route_on_map?lat_to=40.300000&lon_to=65.500000&lat_via_0=40.100000&lon_via_0=65.300000&lat_via_1=40.200000&lon_via_1=65.400000');
    expect(h.android).toMatch(/^intent:\/\/build_route_on_map\?lat_to=.*package=ru\.yandex\.yandexnavi;S\.browser_fallback_url=https%3A%2F%2Fyandex/);
    expect(h.xarita).toContain('rtext=~40.100000,65.300000~40.200000,65.400000~40.300000,65.500000');
    expect(h.geo).toMatch(/^geo:40\.300000,65\.500000/);
  });
  it('bitta nuqta ham noma’lum bo‘lsa havola yo‘q (taxminiy joyga yubormaymiz)', () => {
    expect(navigatorHavola([])).toBeNull(); expect(navigatorHavola([A, null])).toBeNull(); expect(navigatorHavola([{ lat: 0, lng: 0 }])).toBeNull();
  });
  it('qurilma bo‘yicha asosiy tugma', () => {
    const h = navigatorHavola([A])!;
    expect(asosiyHavola(h, qurilma('Mozilla (Linux; Android 14)'))).toBe(h.android);
    expect(asosiyHavola(h, qurilma('iPhone OS'))).toBe(h.navigator);
    expect(asosiyHavola(h, qurilma('Windows NT'))).toBe(h.xarita);
  });
});

describe('bekatlar tartibi', () => {
  it('yaqinidan boshlaydi; nuqtasizlar oxirida', () => {
    const r = qulayTartib(A, [{ n: 'c', p: C }, { n: 'x', p: null }, { n: 'b', p: B }]);
    expect(r.map((x) => x.n)).toEqual(['b', 'c', 'x']);
  });
  it('boshlanish noma’lum — tartib o‘zgarmaydi; kesishgan yo‘l to‘g‘rilanadi', () => {
    expect(qulayTartib(null, [{ p: C }, { p: B }]).map((x) => x.p)).toEqual([C, B]);
    const nq = [[0.1, 1], [1, 1.1], [0.15, 0], [1.1, 0]].map(([a, b]) => ({ p: { lat: 40 + a, lng: 65 + b } }));
    const uz = (x: typeof nq) => yolTaxmini({ lat: 40, lng: 65 }, x)!.km;
    expect(uz(qulayTartib({ lat: 40, lng: 65 }, nq))).toBeLessThanOrEqual(uz(nq));
  });
  it('surish va noma’lum masofa', () => {
    expect(surish([1, 2, 3], 2, 0)).toEqual([3, 1, 2]); expect(surish([1, 2], 0, 5)).toEqual([1, 2]);
    expect(yolTaxmini(A, [{ p: null }])).toBeNull(); expect(yolTaxmini(A, [{ p: B }, { p: C }])!.manba).toBe('taxminiy');
  });
});

const y = (x: Partial<DoskaYuk>): DoskaYuk => ({ ...(yukQatori({ id: 1, nom: 'Qum', holat: 'yolda' }) as DoskaYuk), ...x });
describe('doska', () => {
  const hozir = Date.parse('2026-12-23T12:00:00+05:00');
  it('kechikish: soat > kun oxiri > noma’lum', () => {
    expect(kechikish(y({ kerak_vaqt: '2026-12-23T10:30:00+05:00' }), hozir)).toBe(90);
    expect(kechikish(y({ sana_gacha: '2026-12-23' }), hozir)).toBeNull();
    expect(kechikish(y({ sana_gacha: '2026-12-22' }), hozir)).toBeGreaterThan(700);
    expect(kechikish(y({}), hozir)).toBeNull(); expect(muddat(y({}))).toBeNull();
    expect(kechikish(y({ holat: 'yetkazildi', sana_gacha: '2026-12-01' }), hozir)).toBeNull();
  });
  it('xulosa: kechikkan birinchi, keyin haydovchisiz, keyin yo‘lda', () => {
    const kech = y({ sana_gacha: '2026-12-22' });
    expect(xulosa([kech, y({ holat: 'elon' })], hozir).bosh).toMatchObject({ kalit: '{n} ta reys kechikyapti', n: 1, ohang: 'xavf' });
    expect(xulosa([y({ holat: 'elon' }), y({})], hozir).bosh.n).toBe(1);
    expect(xulosa([y({})], hozir).bosh.ohang).toBe('tinch'); expect(xulosa([], hozir).bosh.kalit).toBe('Hozir ochiq reys yo‘q');
    expect(guruhi(y({ holat: 'bekor' }), hozir)).toBeNull();
  });
  it('javob: noma’lum son null (0 emas), buzuq qator tashlanadi, shakl noto‘g‘ri — xato', () => {
    const d = doskaTekshir({ yuklar: [{ id: 5, holat: 'elon', tonna: null, a_lat: '40.1', a_lng: '65.3' }, { holat: 'elon' }], mashinalar: [{ id: 1, nom: 'K', holat: 'bosh' }, { id: 2, holat: 'x' }] });
    expect(d.yuklar).toHaveLength(1); expect(d.yuklar[0].tonna).toBeNull(); expect(d.yuklar[0].a).toEqual({ lat: 40.1, lng: 65.3 }); expect(d.mashinalar).toHaveLength(1);
    expect(() => doskaTekshir({ ok: true })).toThrow();
  });
  it('muddat qisqa va Toshkent vaqtida', () => { expect(qisqaMuddat('2026-12-23T18:30:00Z')).toBe('23.12 23:30'); expect(qisqaMuddat('2026-12-23')).toBe('23.12'); });
  it('eski joy «hozir shu yerda» emas', () => {
    expect(joyYangi(new Date(hozir - 9 * 60_000).toISOString(), hozir)).toBe(true); expect(joyYangi(new Date(hozir - 11 * 60_000).toISOString(), hozir)).toBe(false);
  });
});

describe('joylar', () => {
  const { joylar } = joylarTekshir({ yoza_oladi: true, joylar: [
    { id: 3, tur: 'darvoza', nom: 'Darvoza', obyekt_id: 10, lat: 40.1, lng: 65.3, versiya: 1 }, { tur: 'obyekt', nom: 'Maktab', obyekt_id: 10, lat: null, lng: null },
    { tur: 'ombor', nom: 'Ombor', sklad_id: 4 }, { tur: 'zzz', nom: 'x' }, { id: 9, tur: 'karyer', nom: 'Karyer', lat: 41, lng: 66, versiya: 1 }] });
  it('nuqtasiz joy ro‘yxatda, nuqtasi null; noma’lum tur tashlanadi', () => { expect(joylar).toHaveLength(4); expect(joylar[1].p).toBeNull(); expect(() => joylarTekshir({ ok: true })).toThrow(); });
  it('loyiha › shartnoma guruhi, obyekt darvozasidan oldin', () => {
    const g = joyGuruhlari(joylar, [{ id: 10, nom: 'Maktab', loyiha_id: 1 }], { loyihalar: [{ id: 1, nom: 'L1' }], shartnomalar: [{ id: 2, nom: null, raqam: '7', loyiha_id: 1 }], boglar: [{ obyekt_id: 10, shartnoma_id: 2 }] });
    expect(g[0].nom).toBe('L1 › Shartnoma №7'); expect(g[0].joylar.map((x) => x.nom)).toEqual(['Maktab', 'Darvoza']); expect(g.map((x) => x.tur)).toEqual(['obyekt', 'ombor', 'boshqa']);
  });
  it('yaqin joy 300 m ichida', () => { expect(yaqinJoy({ lat: 40.101, lng: 65.3 }, joylar)?.nom).toBe('Darvoza'); expect(yaqinJoy({ lat: 40.2, lng: 65.3 }, joylar)).toBeNull(); });
  it('zaxira: obyektlar', () => { expect(obyektlardanJoylar([{ id: 1, nom: 'A', lat: null, lng: null }, { id: 2, nom: ' ' }])).toMatchObject([{ nom: 'A', p: null, obyekt_id: 1 }]); });
});

describe('haydovchining keyingi manzili', () => {
  const r = { a_nom: 'Zavod', a_lat: 40.1, a_lng: 65.3, b_nom: 'Obyekt', b_lat: 40.2, b_lng: 65.4 };
  const b = bekatlarTekshir({ bekatlar: [{ id: 2, yuk_id: 1, tartib: 2, nom: 'Ikki', lat: 40.3, lng: 65.5 }, { id: 1, yuk_id: 1, tartib: 1, nom: 'Bir', lat: 40.2, lng: 65.4, keldi_vaqt: 'x', tushirildi_vaqt: 'x' }] });
  it('yuklashgacha A, keyin tugamagan birinchi bekat, keyin yakun', () => {
    expect(keyingiManzil({ ...r, qadam: 'bron' }, b).nom).toBe('Zavod'); expect(keyingiManzil({ ...r, qadam: 'yolda' }, b).bekat?.nom).toBe('Ikki');
    expect(keyingiManzil({ ...r, qadam: 'yolda' }, []).nom).toBe('Obyekt'); expect(keyingiManzil({ ...r, qadam: 'yolda' }, [b[0]]).bekat).toBeNull();
    expect(() => bekatlarTekshir({ ok: true })).toThrow();
  });
});

describe('xarita provayderi', () => {
  it('kalitsiz Yandex — xarita yo‘q; sukut OSM; «yoq» — o‘chiq', () => {
    expect(xaritaTanla({})?.id).toBe('osm'); expect(xaritaTanla({ VITE_XARITA: 'yandex' })).toBeNull(); expect(xaritaTanla({ VITE_XARITA: 'yoq' })).toBeNull();
    expect(xaritaTanla({ VITE_XARITA: 'yandex', VITE_YANDEX_XARITA_KALIT: 'k&1' })?.plitkaUrl(6, 1, 2)).toContain('apikey=k%261');
  });
  it('bloklangan plitka 200 bilan kelsa ham taniladi; tarmoq xatosi — bloklash emas', async () => {
    const p = xaritaTanla({}) as XaritaProvayder;
    const f = (h: Record<string, string>, status = 200) => vi.fn(async () => new Response('x', { status, headers: h })) as unknown as typeof fetch;
    expect(await plitkaBloklanganmi(p, f({ 'cache-control': 'no-cache' }))).toBe(true); expect(await plitkaBloklanganmi(p, f({ 'cache-control': 'max-age=100' }))).toBe(false);
    expect(await plitkaBloklanganmi(p, f({}, 403))).toBe(true); expect(await plitkaBloklanganmi(p, vi.fn(async () => { throw new Error('x'); }) as unknown as typeof fetch)).toBe(false);
  });
  it('qamrov: hamma nuqta ekranga sig‘adi', () => {
    const q = xaritaQamrov([A, C], 320, 240); const a = dunyoPiksel(A, q.zoom), c = dunyoPiksel(C, q.zoom);
    expect(Math.abs(a.x - c.x)).toBeLessThan(320); expect(Math.abs(a.y - c.y)).toBeLessThan(240); expect(xaritaQamrov([]).zoom).toBe(6);
  });
});
