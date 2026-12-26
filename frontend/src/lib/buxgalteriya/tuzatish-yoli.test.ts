import { describe, expect, it } from 'vitest';
import { tuzatishYoli } from './tuzatish-yoli';
import { topilmalarTuz } from './topilma';
import { davrHisobla } from '../bux-kuchli/davr-tekshir';

// Faqat sintetik ma'lumot. Topilma turi -> aynan tuzatiladigan joy.
const s = (qoida: string, havola: string, obyekt_id: number | null, dalil: Record<string, unknown> = {}) => ({ qoida, havola, obyekt_id, dalil });
const JURNAL = '/admin/buxgalteriya?tab=jurnal&dan=2000-01-01';

describe('tuzatish yo‘li', () => {
  it.each([
    ['forma3_f2_yigindi', s('forma3_f2_yigindi', '/admin/nakopitelniy', 7), '/admin/nakopitelniy?obyekt=7'],
    ['f2_hajm_smetadan_oshgan', s('f2_hajm_smetadan_oshgan', '/admin/f2', 7), '/admin/holat/7'],
    ['f2_fakt_dan_ortiq', s('f2_fakt_dan_ortiq', '/admin/fakt', 7), '/admin/fakt?obyekt=7'],
    ['tolov_forma3', s('tolov_forma3', '/admin/moliya', null), '/admin/moliya?tab=tolov'],
    ['xarajat_taqsimlanmagan', s('xarajat_taqsimlanmagan', '/admin/moliya', null), '/admin/moliya?tab=foyda'],
    ['smeta_podval_yoq', s('smeta_podval_yoq', '/admin/nakrutka', 7), '/admin/nakrutka?obyekt=7'],
    ['provodkasiz xarajat', s('buxgalteriya_manba', '/admin/buxgalteriya', null, { tur: 'xarajat_provodkasiz' }), '/admin/buxgalteriya?tab=tekshiruv'],
    ['manbasiz provodka', s('buxgalteriya_manba', '/admin/buxgalteriya', null, { tur: 'provodka_manbasiz', namuna: [42, 41] }), `${JURNAL}&yozuv=42`],
    ['noto‘g‘ri provodka', s('buxgalteriya_manba', '/admin/buxgalteriya', null, { tur: 'provodka_notogri' }), JURNAL],
    ['noma’lum qoida: server havolasi', s('yangi_qoida', '/admin/x', 7), '/admin/x'],
  ])('%s', (_nom, kirish, yol) => { expect(tuzatishYoli(kirish)).toBe(yol); });

  it('rahbar paneli signallari obyekt bilan', () => {
    const d = (kod: string) => ({ kod, obyekt_id: 7, nom: 'T', soni: 1, summa_tasir: null });
    const r = topilmalarTuz({ bugun: '2026-12-26', diqqat: [d('smetadan_oshgan'), d('f2_faktdan_oshgan')] as never });
    expect(r.topilmalar.map((x) => x.yol)).toEqual(['/admin/holat/7', '/admin/fakt?obyekt=7']);
  });

  it.each([
    ['F2_TASDIQSIZ', '/admin/f2-tarix'],
    ['F2_F3SIZ', '/admin/nakopitelniy'],
  ])('oy yopish %s', (kod, yol) => {
    const r = davrHisobla({ oy: '2026-11', bandlar: [{ kod, soni: 1 }] } as never);
    expect(r.qoldi[0].yol).toBe(yol);
  });
});
