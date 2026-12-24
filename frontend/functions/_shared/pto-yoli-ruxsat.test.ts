/** PTO oylik yo'li darvozada: haqiqiy rol huquqlari bilan nima o'tadi, nima o'tmaydi. */
import { describe, expect, it } from 'vitest';
import { ROLE_PERMISSIONS } from '../../src/lib/company-authorization/effective-authorization';
import { requestPermission } from './permission-policy';
import { ruxsatBormi } from './role-authority';

type Rol = keyof typeof ROLE_PERMISSIONS;
const otadi = (rol: Rol, api: string, method: string, b: Record<string, unknown>, q = '') => {
  const p = requestPermission(api, method, b, new URLSearchParams(q));
  return p == null || ruxsatBormi(ROLE_PERMISSIONS[rol] as readonly string[], p);
};

describe('PTO oylik yo‘li: darvoza', () => {
  it('Forma 3 so‘rovi PTO va buxgalterdan o‘tadi, «rahbar» rolidan o‘tmaydi (shuning uchun unga topshirilmaydi)', () => {
    expect(otadi('pto', 'hujjat-nazorat', 'POST', { amal: 'forma3-yarat' })).toBe(true);
    expect(otadi('bugalter', 'hujjat-nazorat', 'POST', { amal: 'forma3-yarat' })).toBe(true);
    expect(otadi('rahbar', 'hujjat-nazorat', 'POST', { amal: 'forma3-yarat' })).toBe(false);
  });
  it('a’zolar ruxsati ro‘yxati PTO ga yopiq qoladi: sahifa uni so‘ramaydi', () => {
    expect(otadi('pto', 'company', 'GET', {}, 'azolik_ruxsatlari=1')).toBe(false);
    expect(otadi('boss', 'company', 'GET', {}, 'azolik_ruxsatlari=1')).toBe(true);
  });
  it('pul yozuvlari PTO ga yopiq', () => {
    for (const amal of ['tolov_yoz', 'sverka_yozuv_v1', 'f2_reestr_yoz_v1', 'forma3_f2_bog_v1']) expect(otadi('pto', 'sb-yoz', 'POST', { amal }), amal).toBe(false);
  });
});
