/** DUBLIKAT_OGOH javobi: tasdiq so'raladi; rozilikda bir marta qayta yuboriladi, rad etilsa yozilmaydi. */
import { afterEach, describe, expect, it, vi } from 'vitest';
import { sinovUlagichOrnat } from '../umumiy/ui/tasdiq-yadro';
import { takrorTasdiqBilan } from './tolov-takror';

const OGOH = { ok: false, code: 'DUBLIKAT_OGOH', dublikatlar: [{ sana: '2026-12-01', summa: 500 }] };
afterEach(() => sinovUlagichOrnat({}));

describe('takrorTasdiqBilan', () => {
  it('rozilik — ikkinchi chaqiruv tasdiq bilan', async () => {
    sinovUlagichOrnat({ tasdiq: () => true });
    const yubor = vi.fn(async (tasdiq: boolean) => (tasdiq ? { ok: true } : OGOH));
    expect(await takrorTasdiqBilan(yubor)).toEqual({ ok: true });
    expect(yubor.mock.calls).toEqual([[false], [true]]);
  });
  it('rad — yozilmaydi', async () => {
    sinovUlagichOrnat({ tasdiq: () => false });
    const yubor = vi.fn(async () => OGOH);
    expect(await takrorTasdiqBilan(yubor)).toBe(OGOH);
    expect(yubor).toHaveBeenCalledTimes(1);
  });
  it('boshqa javob o‘zgarmaydi ({ok:true})', async () => {
    const yubor = vi.fn(async () => ({ ok: true }));
    await takrorTasdiqBilan(yubor);
    expect(yubor).toHaveBeenCalledTimes(1);
  });
});
