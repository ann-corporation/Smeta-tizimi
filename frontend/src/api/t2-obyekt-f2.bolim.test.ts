import { afterEach, describe, expect, it, vi } from 'vitest';
import { bolimF2PaketOl } from './t2-obyekt-f2';
import { kodTeng } from '../i18n/lotin-kirill';
import { f3ShartnomadanOshdi } from '../lib/forma3-shartnoma';

afterEach(() => vi.unstubAllGlobals());
const javob = (body: unknown) => vi.fn(async (_u: string, _i?: RequestInit) => new Response(JSON.stringify(body), { headers: { 'Content-Type': 'application/json' } }));

describe('bo‘lim F-2 paketi (API chegarasi)', () => {
  it('bir vaqtda so‘ralgan bo‘limlar bitta so‘rovda; {ok:true}-only javob — null', async () => {
    const f = javob({ ok: true });
    vi.stubGlobal('fetch', f);
    expect(await Promise.all([bolimF2PaketOl(1, 10), bolimF2PaketOl(1, 20), bolimF2PaketOl(1, 10)])).toEqual([null, null, null]);
    expect(f).toHaveBeenCalledTimes(1);
    expect(JSON.parse(String(f.mock.calls[0]![1]!.body))).toMatchObject({ soro: 'obyekt_f2_bolim_paket_v1', bolim_ids: [10, 20] });
  });
  it('noto‘g‘ri paket — null (0 emas)', async () => {
    vi.stubGlobal('fetch', javob({ ok: true, natija: { ok: true, bolimlar: { 10: { ok: true } } } }));
    expect(await bolimF2PaketOl(1, 10)).toBeNull();
  });
});

describe('PTO N-08 va M-04 yordamchilari', () => {
  it('raqamli kod bosh nollarsiz topiladi, qisqa bo‘lak emas', () => {
    expect(kodTeng('003456', '3456')).toBe(true);
    expect(kodTeng('3456', '003456')).toBe(true);
    expect(kodTeng('13456', '3456')).toBe(false);
    expect(kodTeng('007', '7')).toBe(false);
    expect(kodTeng('Е1-2', '012')).toBe(false);
  });
  it('shartnomadan oshish faqat ma’lum summada', () => {
    expect(f3ShartnomadanOshdi(1500, '1000')).toBe(500);
    expect(f3ShartnomadanOshdi(1000.5, 1000)).toBeNull();
    expect(f3ShartnomadanOshdi(null, 1000)).toBeNull();
    expect(f3ShartnomadanOshdi(1500, null)).toBeNull();
  });
});
