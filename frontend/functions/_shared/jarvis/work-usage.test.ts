import { describe, expect, it, vi } from 'vitest';
import { workUsageAnswer, workUsageIntent } from './work-usage';
import { jarvisText } from './reply-language';

describe('work usage evidence', () => {
  it('recognizes explicit work codes in three scripts without taking over scoped business questions', () => {
    expect(workUsageIntent('E06-01-001-1 necha marta ishlatilgan?')).toEqual(['E06-01-001-1']);
    expect(workUsageIntent('Сколько раз применялась Е06-01-001-1?')).toEqual(['Е06-01-001-1']);
    expect(workUsageIntent('Е06-01-001-1 ва E06-01-001-2 неча марта ишлатилган?')).toEqual(['Е06-01-001-1', 'E06-01-001-2']);
    expect(workUsageIntent('E06-01-001-1 va Е06-01-001-1 necha marta?')).toEqual(['E06-01-001-1']);
    expect(workUsageIntent('E06-01-001-1 va Е6–1–1–1 necha marta?')).toEqual(['E06-01-001-1']);
    expect(workUsageIntent('E06-01-001-1 narxi qancha?')).toBeNull();
    expect(workUsageIntent('2-lotda E06-01-001-1 necha marta ishlatilgan?')).toBeNull();
    expect(workUsageIntent('Сколько раз применялась Е06-01-001-1 в 2026-11?')).toBeNull();
    expect(workUsageIntent('Сколько раз применялась Е06-01-001-1 в 2-лоте?')).toBeNull();
  });

  it('uses the shared aggregate and does not turn suppressed global counts into zero', async () => {
    const rpc = vi.fn(async () => ({ ok: true, status: 200, data: { normalar: {
      'E6-1-1-1': { kompaniya_ishlari: 3, tizim_ishlari: null, resurslar: [{ kod: 'RES-1', kompaniya: 2, tizim: null }] },
    } } }));
    const r = await workUsageAnswer(rpc, 7, 17, ['E06-01-001-1'], jarvisText());
    expect(r.javob).toContain('RES-1: kompaniya: 2');
    expect(r.javob).not.toContain('tizim: 0');
    expect(rpc).toHaveBeenCalledOnce();
    expect(rpc).toHaveBeenCalledWith('t2_studio_resurs_tajriba_v1', { p_actor_id: 7, p_kompaniya_id: 17, p_kodlar: ['E06-01-001-1'] });
  });

  it('keeps request order and reports missing evidence without lending it another norm’s counts', async () => {
    const rpc = vi.fn(async () => ({ ok: true, status: 200, data: { normalar: {
      'E6-1-1-2': { kompaniya_ishlari: 4, tizim_ishlari: 21 },
    } } }));
    const codes = ['E06-01-001-1', 'Е06-01-001-2'];
    const answer = await workUsageAnswer(rpc, 7, 17, codes, jarvisText('ru'));
    expect(rpc).toHaveBeenCalledExactlyOnceWith('t2_studio_resurs_tajriba_v1', { p_actor_id: 7, p_kompaniya_id: 17, p_kodlar: codes });
    expect(answer).toMatchObject({ javob: expect.stringMatching(/^Для E06-01-001-1[^\n]+\n\n\*\*Е06-01-001-2\*\* — компания: 4 · система: 21/),
      dalil: { kodlar: ['Е06-01-001-2'] } });
    rpc.mockClear();
    await workUsageAnswer(rpc, 7, 17, Array.from({ length: 9 }, (_, i) => `E06-01-001-${i}`), jarvisText());
    expect(rpc).not.toHaveBeenCalled();
  });

  it('looks up a work name and labels overlapping results as candidates with independent counts', async () => {
    expect(workUsageIntent('G‘isht terish necha marta ishlatilgan?')).toEqual({ phrase: 'G‘isht terish' });
    expect(workUsageIntent('Сколько раз применялась кладка кирпичных стен?')).toEqual({ phrase: 'кладка кирпичных стен' });
    expect(workUsageIntent('Bu yil necha marta yomg‘ir yog‘di?')).toBeNull();
    const rpc = vi.fn(async (name: string) => name === 't2_studio_ish_amaliyot_qidir_v1'
      ? { ok: true, status: 200, data: { natijalar: [[
        { kod: 'E8-2-1-1', nom: 'Кладка кирпичных стен', soni: 4 },
        { kod: 'E8-2-2-5', nom: 'Кладка перегородок', soni: 3 },
      ]] } }
      : { ok: true, status: 200, data: { normalar: {
        'E8-2-1-1': { kompaniya_ishlari: 6, tizim_ishlari: null },
        'E8-2-2-5': { kompaniya_ishlari: 3, tizim_ishlari: null },
      } } });
    const answer = await workUsageAnswer(rpc, 7, 17, { phrase: 'G‘isht terish' }, jarvisText());
    expect(rpc).toHaveBeenNthCalledWith(1, 't2_studio_ish_amaliyot_qidir_v1', {
      p_actor_id: 7, p_kompaniya_id: 17, p_matnlar: [expect.stringContaining('кладка')],
    });
    expect(rpc).toHaveBeenNthCalledWith(2, 't2_studio_resurs_tajriba_v1', {
      p_actor_id: 7, p_kompaniya_id: 17, p_kodlar: ['E8-2-1-1', 'E8-2-2-5'],
    });
    expect(answer.javob).toMatch(/nomzodlari:[\s\S]+Кладка кирпичных стен — kompaniya: 6[\s\S]+Кладка перегородок — kompaniya: 3/);
  });
});
