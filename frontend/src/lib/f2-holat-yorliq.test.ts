import { describe, expect, it } from 'vitest';
import { f2Yorliq, type F2YorliqId } from './f2-holat-yorliq';
import { f2HolatYorligi } from './f2-lifecycle-workflow';
import { zanjirHisobla, type ZanjirKirish } from './zanjir/qadamlar';

const IDLAR: F2YorliqId[] = ['holat', 'f2Holat', 'nom', 'jami', 'qavs', 'faktMinus', 'faktMinusTitle', 'yoq', 'faktdanKatta',
  'oydaYoqOxirgi', 'oydaYoq', 'oyUchun', 'oyGachaTayyor', 'asosidaTayyor', 'nakopitelniyBosh', 'qoshimchaSoni', 'avvalYakun'];
const P = { n: 2, oy: '2026-11', m: 2 };

describe('f2Yorliq: pudratchi yakunladi ≠ tasdiqlangan', () => {
  it('shaxsiy (va noma‘lum) rejimda hech bir yorliq «tasdiqlang…» demaydi', () => {
    for (const r of ['shaxsiy', null, undefined, 'boshqa'] as const) {
      for (const id of IDLAR) expect(f2Yorliq(id, r, P).toLowerCase(), `${id}/${String(r)}`).not.toMatch(/tasdiqlan/);
    }
  });
  it('korporativ rejimda «tasdiqlangan» saqlanadi', () => {
    for (const id of IDLAR) expect(f2Yorliq(id, 'korporativ', P).toLowerCase(), id).toMatch(/tasdiqlan/);
  });
  it('akt holati F-2 tarixi bilan bir xil manba', () => {
    expect(f2Yorliq('holat', 'shaxsiy')).toBe(f2HolatYorligi('approved', 'shaxsiy'));
    expect(f2Yorliq('holat', 'korporativ')).toBe('tasdiqlangan');
  });
});

describe('zanjir qadami: rejim yorlig‘ga o‘tadi (hisob o‘zgarmaydi)', () => {
  const k = (f2Rejim: ZanjirKirish['f2Rejim']): ZanjirKirish => ({
    smeta: { bor: true, narxsiz: 0 }, faktSaqlangan: 1, faktQoralama: 0, aosr: null, f2BuOyda: false, f2TasdiqBuOyda: 0, forma3: 0, tolovYozilgan: 0,
    f2TasdiqJami: 3, f2OxirgiOy: '2026-11', f2Rejim, oy: '2026-12',
  });
  const nak = (r: ZanjirKirish['f2Rejim']) => zanjirHisobla(k(r)).qadamlar.find((q) => q.id === 'nakopitelniy')!;
  it('shaxsiy: «pudratchi yakunlagan», korporativ: «tasdiqlangan»; holat bir xil', () => {
    expect(nak('shaxsiy').izoh).toBe('2026-11 gacha pudratchi yakunlagan F-2 lar asosida tayyor');
    expect(nak('korporativ').izoh).toBe('2026-11 gacha tasdiqlangan F-2 lar asosida tayyor');
    expect(nak('shaxsiy').holat).toBe(nak('korporativ').holat);
  });
});
