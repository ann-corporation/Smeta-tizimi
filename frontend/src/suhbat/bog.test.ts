import { afterEach, describe, expect, it, vi } from 'vitest';
import { suhbatDaraxti } from '../qobiq/suhbat-guruh';
import { boglarOl, bogYoz } from './bog';

const manba = {
  loyihalar: [{ id: 1, nom: 'L' }],
  shartnomalar: [{ id: 2, nom: null, raqam: '7', loyiha_id: 1 }],
  obyektlar: [{ id: 3, nom: 'O', loyiha_id: 1, shartnoma_id: 2 }],
};
const nomlar = { loyiha: (_: number, n: string | null) => n ?? '', shartnoma: (s: { raqam: string | null }) => `№${s.raqam}` };
const javob = (b: unknown) => vi.stubGlobal('fetch', vi.fn(async () => new Response(JSON.stringify(b))));

afterEach(() => vi.unstubAllGlobals());

describe('suhbat havolalari', () => {
  it('bog‘langan suhbat yo‘li bilan, qolgani oxirida; hech biri tushib qolmaydi', () => {
    const g = suhbatDaraxti([{ suhbat: 'a' }, { suhbat: 'b' }, { suhbat: 'c' }], [
      { suhbat: 'b', loyiha_id: null, shartnoma_id: null, obyekt_id: 3 },
      { suhbat: 'c', loyiha_id: null, shartnoma_id: null, obyekt_id: 99 },
    ], manba, nomlar);
    expect(g.map((x) => [x.yol, x.elementlar.map((e) => e.suhbat)])).toEqual([[['L', '№7', 'O'], ['b']], [[], ['a', 'c']]]);
    expect(g[1].bogsiz).toBe(true);
  });
  it('faqat {ok:true} javobi: ro‘yxat o‘chiq (null), yozish yiqilmaydi', async () => {
    javob({ ok: true });
    await expect(boglarOl(1, ['dm-1-2'])).resolves.toBeNull();
    await expect(bogYoz(1, 'dm-1-2', { obyekt_id: 3 }, 'qolda')).resolves.toMatchObject({ ok: true });
  });
});
