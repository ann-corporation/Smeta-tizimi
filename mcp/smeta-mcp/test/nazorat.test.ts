import { describe, expect, it } from 'vitest';
import { NAZORAT_NOMLARI } from '../src/frontend';
import { NAZORAT_TOOLLAR, nazoratSql } from '../src/tools/nazorat';

describe('nazorat toollari', () => {
  it('har ko‘rinishning o‘qish tooli bor (yozmaydi)', () => {
    expect(NAZORAT_TOOLLAR.map((t) => t.nom)).toEqual([...NAZORAT_NOMLARI]);
    expect(NAZORAT_TOOLLAR.every((t) => t.yozadi === false)).toBe(true);
  });
  it('filtr parametrli SQL ga aylanadi; noma’lum operator va nom rad etiladi', () => {
    const q = nazoratSql({ jadval: 't2_akt', filtr: 'kompaniya_id=eq.7&holat=in.(a,b)&id=gt.5', ustunlar: 'id,sana', tartib: 'id.asc', limit: 10 });
    expect(q.sql).toBe('select id, sana, count(*) over() as jami_soni from public.t2_akt where kompaniya_id = $1 and holat::text = any($2::text[]) and id > $3 order by id asc limit 10');
    expect(q.params).toEqual(['7', ['a', 'b'], '5']);
    expect(() => nazoratSql({ jadval: 't2_akt', filtr: 'id=like.x', ustunlar: 'id' })).toThrow();
    expect(() => nazoratSql({ jadval: 't2_akt;drop', filtr: 'id=eq.1', ustunlar: 'id' })).toThrow();
  });
});
