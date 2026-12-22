import { describe, expect, it } from 'vitest';
import { f2QarorIzoh, xatoIzoh } from '../src/ish-oqimi';

const oyBor = { ok: false, code: 'F2_OY_HUJJAT_BOR', xabar: 'x', mavjud_akt_id: 4, mavjud: { akt_id: 4, raqam: 'R-10', holat: 'qoralama', lifecycle_status: 'draft', oy: '2026-12' } };
const manfiy = { ok: false, code: 'F2_MANFIY_ORTIQ', xabar: 'x', qatorlar: [{ qator_id: 1002, tartib: 1, soralgan: -3, mavjud: 2 }, { qator_id: 1001, tartib: 2, soralgan: -1, mavjud: 0 }] };

describe('F-2 radlari (20270212014400)', () => {
  it('mavjud akt id, raqam va oy aniq aytiladi', () => {
    expect(xatoIzoh(oyBor)).toMatch(/^F2_OY_HUJJAT_BOR — .*Mavjud: akt #4 \(№R-10, oy 2026-12, qoralama\)$/);
  });
  it('minus: har qatorda so\'ralgan va tasdiqlangan (0 — haqiqiy 0)', () => {
    expect(xatoIzoh(manfiy)).toMatch(/qator #1002: so'ralgan -3, tasdiqlangan 2; qator #1001: so'ralgan -1, tasdiqlangan 0$/);
  });
  it('qayta o\'ralganda (rpcOk -> javob) sonlar yo\'qolmaydi', () => {
    expect(xatoIzoh(`t2_akt_yarat_v2: ${xatoIzoh(oyBor)}`)).toBe(xatoIzoh(oyBor));
    expect(xatoIzoh(`t2_akt_yarat_v2: ${xatoIzoh(manfiy)}`)).toBe(xatoIzoh(manfiy));
  });
  it('to\'liq bo\'lmagan javob yiqitmaydi, son to\'qilmaydi', () => {
    expect(f2QarorIzoh({ ok: true })).toBeNull();
    expect(f2QarorIzoh({ code: 'F2_MANFIY_ORTIQ', qatorlar: [{ qator_id: 7, soralgan: -1, mavjud: null }] })).toBeNull();
    expect(xatoIzoh({ ok: false, code: 'F2_OY_HUJJAT_BOR' })).toMatch(/^F2_OY_HUJJAT_BOR — /);
    expect(xatoIzoh({ ok: false, code: 'F2_MANFIY_ORTIQ' })).toMatch(/^F2_MANFIY_ORTIQ — /);
  });
});
