import { describe, expect, it } from 'vitest';
import { bugalterBugun } from './bugalter-bugun';
import { ROLE_PERMISSIONS } from '../company-authorization/effective-authorization';
import type { BankNavbat, BuxTolovMuddat, BuxTolovQarz } from '../../api/t2-bux-hisob';

const qarz = (id: number, muddat: string | null, hafta: boolean): BuxTolovQarz => ({ provodka_id: id, manba_tur: 'faktura', kontragent: 'Sinov', sana: '2026-12-01', muddat, summa: 100, hafta });
const muddat = (o: Partial<BuxTolovMuddat> = {}): BuxTolovMuddat => ({ muddatli_soni: 0, muddatsiz_soni: 0, hafta_summa: null, royxat: [], ...o });
const bank = (n: number): BankNavbat => ({ ok: true, qatorlar: [], jami: { kutmoqda: n, qabul: 0 } });
const imzo = (n: number) => ({ tasdiqlangan: 5, imzo_sanasiz: n, raqamsiz: 0, skansiz: 5, eng_eski_oy: n ? '2026-10' : null });
const toza = { bugun: '2026-12-15', muddat: muddat(), bank: bank(0), imzosiz: imzo(0), f3: { ok: true as const, qatorlar: [] }, xarid: 0, qarz60: { bor: true, summa: 0 } };

describe('bugalterBugun', () => {
  it('hech narsa kutmayapti', () => { expect(bugalterBugun(toza)).toEqual({ qatorlar: [], oqilmadi: [], yuklanmoqda: false }); });
  it('to‘lash kerak: muddati o‘tgani og‘ir; muddatsiz qarz alohida', () => {
    const r = bugalterBugun({ ...toza, muddat: muddat({ muddatli_soni: 3, muddatsiz_soni: 4, hafta_summa: 200, royxat: [qarz(1, '2026-12-10', true), qarz(2, '2026-12-18', true), qarz(3, '2027-02-01', false)] }) });
    expect(r.qatorlar.map((q) => [q.id, q.soni, q.summa, q.ohang])).toEqual([['tolash', 2, 200, 'ogir'], ['muddatsiz', 4, undefined, 'ogoh']]);
    expect(r.qatorlar[0].izoh).toContain('1');
  });
  it('bank, xarid, imzosiz akt, F-3 siz akt — soni va o‘z joyiga havola', () => {
    const r = bugalterBugun({ ...toza, bank: bank(6), xarid: 2, imzosiz: imzo(3), f3: { ok: true, qatorlar: [
      { shartnoma_id: 1, shartnoma: 'S', obyekt_id: 9, obyekt: 'Obyekt A', fakturalanmagan_soni: 2, fakturalanmagan: { ustamali: 5 } }, { shartnoma_id: 1, shartnoma: 'S', obyekt_id: 8, obyekt: 'Obyekt B', fakturalanmagan_soni: 0, fakturalanmagan: null }] } });
    expect(Object.fromEntries(r.qatorlar.map((q) => [q.id, [q.soni, q.yol]]))).toEqual({
      f3siz: [2, '/admin/nakopitelniy?obyekt=9'], bank: [6, '/admin/buxgalteriya?tab=bankaniq'], xarid: [2, '/admin/xarid'], imzosiz: [3, '/admin/f2-reestr'] });
    expect(r.qatorlar[0].id).toBe('f3siz');
  });
  it('buyurtmachi qarzi: to‘lov yozilmagan — noma’lum (0 emas); 60 kundan oshgani summasi bilan', () => {
    expect(bugalterBugun({ ...toza, qarz60: { bor: false, summa: null } }).qatorlar).toMatchObject([{ id: 'qarz_nomalum', soni: null }]);
    expect(bugalterBugun({ ...toza, qarz60: { bor: true, summa: 700 } }).qatorlar).toMatchObject([{ id: 'qarz60', summa: 700 }]);
  });
  it('o‘qilmagan manba nomi bilan aytiladi', () => { expect(bugalterBugun({ ...toza, bank: null, imzosiz: null }).oqilmadi).toHaveLength(2); });
  it('buxgalter huquqi o‘zgarmagan: shaxsiy/tibbiy yozuv yozish va PII yopiq; kadrlar buxgalteriyani ko‘rmaydi', () => {
    const b = ROLE_PERMISSIONS.bugalter, k = ROLE_PERMISSIONS.kadr;
    for (const p of ['hr.pii.read', 'hr.pii.write', 'hr.write', 'document.write', 'f2.approve'] as const) expect(b).not.toContain(p);
    for (const p of ['accounting.write', 'financial.read', 'f2.read', 'hr.read'] as const) expect(b).toContain(p);
    for (const p of ['financial.read', 'accounting.read', 'payroll.read', 'f2.read', 'smeta.read', 'narx.read'] as const) expect(k).not.toContain(p);
  });
});
