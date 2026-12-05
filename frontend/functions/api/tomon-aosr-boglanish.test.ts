import { describe, expect, it, vi } from 'vitest';

vi.mock('../_shared/auth', () => ({ tekshir: vi.fn(async () => ({ foydalanuvchi_id: 7 })) }));

import { oqishYuki, xatoJavobi, yozishYuki } from './tomon';

describe('tomon shlyuzi: АОСР <-> F-2 qamrov, remark sikli, texnadzor stoli', () => {
  it('aosr_remark: tozalanadi, turi va muhimlik tekshiriladi', () => {
    const y = yozishYuki('aosr_remark', { kompaniya_id: 2, taqdim_id: 9, sarlavha: ' Diametr mos emas ', muhimlik: 'yuqori', xavfli: 1 });
    expect(y).toMatchObject({ p_kompaniya_id: 2, p_taqdim_id: 9, p_turi: 'remark', p_sarlavha: 'Diametr mos emas', p_muhimlik: 'yuqori', p_muddat: null });
    expect(y).not.toHaveProperty('xavfli');
    expect(yozishYuki('aosr_remark', { kompaniya_id: 2, sarlavha: 'abc' })).toBe('taqdim_id kerak');
    expect(yozishYuki('aosr_remark', { kompaniya_id: 2, taqdim_id: 9, sarlavha: 'ab' })).toMatch(/Sarlavha/);
    expect(yozishYuki('aosr_remark', { kompaniya_id: 2, taqdim_id: 9, sarlavha: 'abc', turi: 'savol' })).toMatch(/turi/);
    expect(yozishYuki('aosr_remark', { kompaniya_id: 2, taqdim_id: 9, sarlavha: 'abc', muddat: '01.02.2027' })).toMatch(/muddat/);
  });
  it('aosr_qayta_yubor', () => {
    expect(yozishYuki('aosr_qayta_yubor', { kompaniya_id: 1, aosr_id: 4, izoh: 'tuzatdim' })).toMatchObject({ p_kompaniya_id: 1, p_aosr_id: 4, p_izoh: 'tuzatdim' });
    expect(yozishYuki('aosr_qayta_yubor', { kompaniya_id: 1 })).toBe('aosr_id kerak');
  });
  it('o‘qish bo‘limlari', () => {
    expect(oqishYuki('aosr_qamrov', new URLSearchParams('kompaniya_id=1&akt_id=5'))).toEqual({ p_kompaniya_id: 1, p_taqdim_id: null, p_akt_id: 5 });
    expect(oqishYuki('aosr_qamrov', new URLSearchParams('kompaniya_id=1'))).toMatch(/taqdim_id/);
    expect(oqishYuki('aosr_dalil', new URLSearchParams('kompaniya_id=1&aosr_id=3'))).toEqual({ p_kompaniya_id: 1, p_aosr_id: 3 });
    expect(oqishYuki('aosr_remarklar', new URLSearchParams('kompaniya_id=1'))).toBe('aosr_id kerak');
    expect(oqishYuki('nazorat_aosr_stol', new URLSearchParams('kompaniya_id=2'))).toEqual({ p_kompaniya_id: 2, p_obyekt_id: null, p_filtr: 'kutayotgan', p_limit: 100 });
    expect(oqishYuki('nazorat_aosr_stol', new URLSearchParams('kompaniya_id=2&filtr=remarkli&obyekt_id=9'))).toMatchObject({ p_filtr: 'remarkli', p_obyekt_id: 9 });
    expect(oqishYuki('nazorat_aosr_stol', new URLSearchParams('kompaniya_id=2&filtr=xato'))).toMatch(/filtr/);
  });
  it('ochiq remark bilan tasdiq — 409', () => {
    const e = xatoJavobi(JSON.stringify({ code: 'P0001', message: 'AOSR_REMARK_OCHIQ: x' }));
    expect(e.status).toBe(409); expect(e.body.code).toBe('AOSR_REMARK_OCHIQ');
  });
});
