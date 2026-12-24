import { describe, expect, it } from 'vitest';
import { kartaHavolasi, type Navbat, type ObyektIshi } from './kutilmoqda';
import { kartaXulosasi } from './navbat';

describe('obyekt navbatlari «Sizdan kutilmoqda» da (20270220130000)', () => {
  it.each<[string, number, ObyektIshi, string, RegExp]>([
    ['t2_usta_fakt_qoralama', 5, 'usta_hajm', '/admin/fakt?obyekt=5', /Usta bajargan/],
    ['t2_naryad', 7, 'naryad', '/admin/naryad?id=7', /naryad/],
    ['t2_erp_taminot', 8, 'material_tasdiq', '/admin/xarid', /Tasdiqlang/],
    ['t2_erp_taminot', 8, 'material_xarid', '/admin/xarid', /sotib olish/],
    ['t2_zayavka_xarid', 9, 'material_qabul', '/admin/xarid', /qabul qiling/],
  ])('%s %s: %s -> qaror sahifasi va bir jumla', (manba_jadval, manba_id, ish, yol, gap) => {
    const navbat: Navbat = { ish, soni: 3 };
    expect(kartaHavolasi({ manba_jadval, manba_id, navbat })).toBe(yol);
    expect(kartaXulosasi({ navbat })!.matn).toMatch(gap);
  });
  it('usta hajmlari soni gapda', () => { expect(kartaXulosasi({ navbat: { ish: 'usta_hajm', soni: 3 } })!.params).toEqual({ n: 3 }); });
  it('noma\'lum ish turi (yangi server, eski sayt) - gap yo\'q, karta baribir ko\'rinadi', () => {
    expect(kartaXulosasi({ navbat: { ish: 'boshqa' as ObyektIshi } })).toBeNull();
  });
});
