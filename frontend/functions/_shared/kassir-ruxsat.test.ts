/** Kassir darvozadan faqat kassa kitobi, order nomlari va order yozish bilan o'tadi; boshqa rollar uchun hech narsa o'zgarmagan (20270303210100). */
import { readFileSync } from 'node:fs';
import { resolve } from 'node:path';
import { describe, expect, it } from 'vitest';
import { ROLE_PERMISSIONS } from '../../src/lib/company-authorization/effective-authorization';
import { oqishRuxsati, requestPermission, yopiqModul } from './permission-policy';
import { WRITE_COMMAND_POLICY, stepUpKerak, writeCommandPermission } from './write-command-policy';
import { ruxsatBormi } from './role-authority';

type Rol = keyof typeof ROLE_PERMISSIONS;
const ROLLAR = Object.keys(ROLE_PERMISSIONS) as Rol[];
const q = new URLSearchParams();
const otadi = (rol: Rol, api: 'sb' | 'sb-yoz', b: Record<string, unknown>) => { const p = requestPermission(api, 'POST', b, q); return p != null && ruxsatBormi(ROLE_PERMISSIONS[rol] as readonly string[], p); };
/** sb.ts dagi haqiqiy oq ro'yxat. */
const OQISH = [...new Set([...readFileSync(resolve(__dirname, '../api/sb.ts'), 'utf8').matchAll(/^\s+((?:bux|hr|tolov|qarz\w*|shartnoma|pul|moliya|rahbar)_\w+_v\d+): '/gm)].map((m) => m[1]))];
const YOZISH = Object.keys(WRITE_COMMAND_POLICY);

describe('kassir darvozasi', () => {
  it('moliya o‘qishlaridan faqat kassa kitobi va order ro‘yxati', () => {
    expect(OQISH.filter((s) => s.startsWith('bux_')).length).toBeGreaterThan(20);
    expect(OQISH.filter((soro) => otadi('kassir' as Rol, 'sb', { soro })).sort()).toEqual(['bux_kassa_kitob_v1', 'bux_kassa_royxat_v1', 'hr_men_v1']); // hr_men — faqat o'z oyligi
    for (const jadval of ['t2_tolov', 't2_xarajat', 't2_bux_provodka', 't2_bux_kassa_order', 't2_bux_dashboard', 't2_kontragent', 't2_shartnoma', 't2_obyekt', 't2_kadr_mustaqil', 't2_hr_oylik']) expect(otadi('kassir' as Rol, 'sb', { jadval }), jadval).toBe(false);
  });
  it('yozuvlardan faqat kassa orderi (storno yo‘q); qolgani har a’zoga ochiq amallar', () => {
    const ochiq = YOZISH.filter((amal) => otadi('kassir' as Rol, 'sb-yoz', { amal }));
    expect(ochiq.filter((a) => writeCommandPermission(a) !== 'company.read')).toEqual(['bux_kassa_yoz_v1']);
    expect(ochiq.filter((a) => /^(bux|tolov|hr|akt|f2|sklad|smeta)_/.test(a))).toEqual(['bux_kassa_yoz_v1']);
    expect(otadi('kassir' as Rol, 'sb-yoz', { amal: 'bux_kassa_bekor_v1' })).toBe(false);
  });
  it('boshqa rollar: kassa nomlari aynan financial.* bo‘yicha, avvalgidek', () => {
    for (const rol of ROLLAR.filter((r) => r !== ('kassir' as Rol))) {
      const l = ROLE_PERMISSIONS[rol] as readonly string[];
      expect(otadi(rol, 'sb', { soro: 'bux_kassa_kitob_v1' }), rol).toBe(l.includes('financial.read'));
      expect(otadi(rol, 'sb', { soro: 'bux_kassa_royxat_v1' }), rol).toBe(l.includes('financial.write'));
      for (const amal of ['bux_kassa_yoz_v1', 'bux_kassa_bekor_v1']) expect(otadi(rol, 'sb-yoz', { amal }), rol + amal).toBe(l.includes('financial.write'));
    }
  });
  it('order nomi o‘qish eshigidan, kitob nomi yozish eshigidan cash.* olmaydi', () => {
    expect(oqishRuxsati({ soro: 'bux_kassa_yoz_v1' })).toBe('financial.read');
    expect(writeCommandPermission('bux_kassa_kitob_v1')).toBe('command.unregistered');
  });
  it('buxgalteriya moduli o‘chirilsa kassir ham yozolmaydi; PIN tasdig‘i ham bir xil', () => {
    for (const p of ['financial.write', 'cash.write']) expect(yopiqModul(p, [1], { 1: ['module.erp'] })).toBe('module.erp');
    expect(yopiqModul('cash.read', [1], { 1: ['module.erp'] })).toBeNull();
    expect(stepUpKerak('sb-yoz', { amal: 'bux_kassa_yoz_v1' })).toBe(true);
  });
});
