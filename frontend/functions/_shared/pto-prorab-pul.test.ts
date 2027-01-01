/** Egasi 2026-12-31: prorab va PTO ga qarz hisoboti, oylik va audit jurnali yopiq; smeta va F-2 ochiq. Haqiqiy rol huquqlari bilan. */
import { describe, expect, it } from 'vitest';
import { ROLE_PERMISSIONS } from '../../src/lib/company-authorization/effective-authorization';
import { requestPermission } from './permission-policy';
import { ruxsatBormi } from './role-authority';
import { PUL_USTUNLARI } from './oqish-darajasi';

type Rol = keyof typeof ROLE_PERMISSIONS;
const huquq = (rol: Rol) => ROLE_PERMISSIONS[rol] as readonly string[];
const sb = (rol: Rol, b: Record<string, unknown>) => {
  const p = requestPermission('sb', 'POST', b, new URLSearchParams(''));
  return p != null && ruxsatBormi(huquq(rol), p); // null = darvoza hech narsa so'ramaydi: bu yerda xato hisoblanadi
};
const IKKI: Rol[] = ['pto', 'prorab'];
const QARZ = ['qarz_svod_v1', 'qarzdorlik_royxat_v1', 'shartnoma_karta_royxat_v1', 'pul_tahlil_v2', 'moliya_tahlil_v1', 'solishtiruv_v1'];
const JADVAL = ['t2_tolov', 't2_xarajat', 't2_bux_dashboard', 't2_debitor_aging', 't2_bux_umumiy'];

describe('prorab va PTO: qarz, oylik va audit yopiq', () => {
  it.each(QARZ)('qarz hisoboti: %s', (soro) => { for (const r of IKKI) expect(sb(r, { soro }), r).toBe(false); expect(sb('bugalter', { soro })).toBe(true); });
  it.each(JADVAL)('to‘lov va xarajat jadvali: %s', (jadval) => { for (const r of IKKI) expect(sb(r, { jadval }), r).toBe(false); expect(sb('bugalter', { jadval })).toBe(true); });
  it.each(['audit_reestr', 'hodisa_lenta', 'hr_kpi_v1'])('audit va oylik: %s', (soro) => { for (const r of IKKI) expect(sb(r, { soro }), r).toBe(false); });
  it('kadr ro‘yxati ochiq, maosh ustuni yopiq; shartnoma ochiq, to‘langan va qarz ustuni yopiq', () => {
    for (const r of IKKI) {
      for (const [jadval, ustun] of [['t2_kadr_royxat', 'oylik_maosh'], ['t2_shartnoma', 'spravka_tolangan'], ['t2_shartnoma', 'spravka_qarz']] as const) {
        const q = PUL_USTUNLARI[jadval].find((x) => x.ustunlar.includes(ustun))!;
        expect(ruxsatBormi(huquq(r), q.ruxsat as never), `${r} ${ustun}`).toBe(false);
      }
    }
  });
  it('moliya, buxgalteriya, oylik, kassa va nazorat o‘qish huquqi umuman yo‘q', () => {
    for (const r of IKKI) expect(huquq(r).filter((x) => /^(financial|accounting|payroll|cash|control)\./.test(x)), r).toEqual([]);
  });
  it('smeta va F-2 ochiq qoladi', () => {
    for (const r of IKKI) {
      for (const x of ['smeta.read', 'f2.read', 'narx.read']) expect(huquq(r), `${r} ${x}`).toContain(x);
      // svod ochiq: shartnoma, F-2 va F-3 keladi, to'lovlar bazada yopiladi (20270303210970, tolov-oylik-yopiq-pglite)
      for (const soro of ['shartnoma_svod_v1', 'sverka_moslash_v1', 'ai_umumiy', 'hr_oy_v1']) expect(sb(r, { soro }), `${r} ${soro}`).toBe(true);
    }
  });
});
