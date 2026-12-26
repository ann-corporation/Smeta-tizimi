import { afterEach, describe, expect, it, vi } from 'vitest';
import { klassTop, kubStat, sinovNavbati, talabQiymati } from './kub-statistika';
import { labIshOl, labSozlamaSaqla, namunaAmal, namunaYoz } from '../../api/t2-lab-namuna';

afterEach(() => vi.unstubAllGlobals());

describe('kub statistikasi (qo‘lda hisoblangan)', () => {
  it('24, 26, 25: o‘rtacha 25, eng kichik 24, variatsiya 1/25 = 4%', () => {
    expect(kubStat(['24', '26', '25'])).toEqual({ qiymatlar: [24, 26, 25], ortacha: 25, min: 24, variatsiya: 4 });
  });
  it('bitta kubda variatsiya yo‘q; xato yoki bo‘sh kubda statistika yo‘q', () => {
    expect(kubStat(['30', '', ''])?.variatsiya).toBeNull();
    expect(kubStat(['30', 'abc'])).toBeNull();
    expect(kubStat(['', '', ''])).toBeNull();
  });
});

describe('klass va talab', () => {
  it('klass birinchi mos matndan olinadi, talab faqat kompaniya jadvalidan', () => {
    expect(klassTop([['konstruksiya', 'Plita'], ['ish', 'Бетон В22,5 W6']])).toEqual({ klass: 'B22,5', manba: 'ish' });
    expect(talabQiymati({ B25: 25.5 }, 'B25')).toEqual({ klass: 'B25', mpa: '25.5' });
    expect(talabQiymati({}, 'B25')).toBeNull();   // jadval bo‘sh — standart son o‘ylab topilmaydi
  });
});

describe('sinov navbati', () => {
  const n = (p: object = {}) => ({ quyish_sana: '2026-01-01', sinov7_id: null, sinov28_id: null, ...p });
  const qisqa = (x: ReturnType<typeof n>, bugun: string) => sinovNavbati([x], bugun).map((b) => `${b.kun}:${b.sana}:${b.holat}`);
  it('7 kunlik 08.01 da, 28 kunlik 29.01 da', () => {
    expect(qisqa(n(), '2026-01-08')).toEqual(['7:2026-01-08:bugun']);
    expect(qisqa(n(), '2026-01-10')).toEqual(['7:2026-01-08:kechikkan']);
    expect(qisqa(n({ sinov7_id: 5 }), '2026-01-22')).toEqual(['28:2026-01-29:kelgusi']);
    expect(qisqa(n(), '2026-01-29')).toEqual(['28:2026-01-29:bugun']);   // 28 kun kelgach 7 kunlik navbatdan chiqadi
    expect(qisqa(n({ sinov28_id: 6 }), '2026-02-10')).toEqual([]);
  });
});

describe('server faqat {ok:true} qaytarsa — muvaffaqiyat emas', () => {
  it('to‘rttala chaqiruv ham xato beradi', async () => {
    vi.stubGlobal('fetch', vi.fn(async () => new Response('{"ok":true}')));
    expect((await labIshOl(3)).ok).toBe(false);
    expect((await labSozlamaSaqla(3, { klassTalab: {}, standart: '', versiya: 0 })).ok).toBe(false);
    expect((await namunaYoz(3, { konstruksiya: 'F', quyishSana: '2026-01-01', kubSoni: 3 })).ok).toBe(false);
    expect((await namunaAmal(3, 1, 'bekor')).ok).toBe(false);
  });
});
