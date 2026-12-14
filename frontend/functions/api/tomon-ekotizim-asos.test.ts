import { describe, expect, it } from 'vitest';
import { oqishYuki, yozishYuki } from './tomon';
import { bitimSorovi } from './bitim';

describe('ekotizim asosi — shlyuz', () => {
  it('tomon_qidir: kamida 3 belgi, chat idlari tozalanadi, limit 30 dan oshmaydi', () => {
    expect(oqishYuki('tomon_qidir', new URLSearchParams({ kompaniya_id: '3', soz: 'ab' }))).toMatch(/3 belgi/);
    const y = oqishYuki('tomon_qidir', new URLSearchParams({ kompaniya_id: '3', soz: ' @bobur ', chat_idlar: '5,x,7;9,8', limit: '99' })) as Record<string, unknown>;
    expect(y).toEqual({ p_kompaniya_id: 3, p_soz: '@bobur', p_limit: 30, p_chat_idlar: ['5', '8'] });
    expect(oqishYuki('tomon_qidir', new URLSearchParams({ soz: 'abc' }))).toMatch(/kompaniya_id/);
  });
  it('hamkor_surash: faqat qabul_kompaniya_id va izoh o‘tadi (INN/rol/tur yo‘q)', () => {
    const y = yozishYuki('hamkor_surash', { kompaniya_id: 3, qabul_kompaniya_id: 9, izoh: ' Salom ', turi: 'shartnoma', qabul_inn: '301234567' }) as Record<string, unknown>;
    expect(y).toMatchObject({ p_kompaniya_id: 3, p_qabul_kompaniya_id: 9, p_izoh: 'Salom' });
    expect(Object.keys(y).sort()).toEqual(['p_izoh', 'p_kompaniya_id', 'p_operation_id', 'p_qabul_kompaniya_id']);
    expect(yozishYuki('hamkor_surash', { kompaniya_id: 3 })).toMatch(/qabul_kompaniya_id/);
  });
  it('bitim umumiy=1: obyekt umumiy maydon RPC, sinov ko‘rsatilmaydi', () => {
    expect(bitimSorovi(new URLSearchParams({ kompaniya_id: '3', umumiy: '1' }))).toEqual({ rpc: 't2_bitim_obyektlarim_v1', yuk: { p_sinov: false } });
    expect(bitimSorovi(new URLSearchParams({ umumiy: '1' }))).toMatch(/kompaniya_id/);
  });
});
