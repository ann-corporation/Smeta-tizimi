import { describe, expect, it } from 'vitest';
import { oqishYuki } from './tomon';

describe('tomon: stir_taklif (kontragent STIR -> ochiq profil)', () => {
  it('9 raqamli STIR — kompaniya_id va inn RPC ga; boshqa maydon o\'tmaydi', () => {
    const y = oqishYuki('stir_taklif', new URLSearchParams({ kompaniya_id: '3', inn: '123456789', hisob_raqam: 'x' })) as Record<string, unknown>;
    expect(y).toEqual({ p_kompaniya_id: 3, p_inn: '123456789' });
  });
  it('noto\'g\'ri STIR yoki kompaniya_id yo\'q — xato matni (RPC chaqirilmaydi)', () => {
    expect(typeof oqishYuki('stir_taklif', new URLSearchParams({ kompaniya_id: '3', inn: '12345' }))).toBe('string');
    expect(typeof oqishYuki('stir_taklif', new URLSearchParams({ inn: '123456789' }))).toBe('string');
  });
});
