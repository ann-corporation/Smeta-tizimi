import { describe, expect, it } from 'vitest';
import { kontekstSorovlari, sqlTimeoutMs } from '../src/db';
import { sozlamaOqi } from '../src/config';
import { explainAnalyzeMi } from '../src/sql';
import { sqlOqish, QATOR_MAX } from '../src/tools/oqish';
import { toolChaqir } from '../src/tool';
import { mockMuhit } from './mock';

const javob = (rows: Array<Record<string, unknown>> = [{ x: 1 }]) => (sql: string) => (/^(select|explain|with)/i.test(sql) ? rows : undefined);

describe('sql_oqish himoyasi', () => {
  it('SET LOCAL buyruqlari READ ONLY tranzaksiyada birinchi, user SQL\'idan oldin', async () => {
    const { mu, h } = mockMuhit(javob());
    await toolChaqir(sqlOqish, mu, { sql: 'select 1' });
    const q = h.sorovlar.map((x) => x.sql);
    expect(q.slice(0, 4)).toEqual([
      'BEGIN TRANSACTION READ ONLY',
      "SET LOCAL statement_timeout = '15000ms'",
      "SET LOCAL lock_timeout = '3000ms'",
      "SET LOCAL idle_in_transaction_session_timeout = '60000ms'",
    ]);
    expect(q.findIndex((s) => s.includes('_mcp_q'))).toBeGreaterThan(3);
    expect(q.at(-1)).toBe('ROLLBACK');
  });

  it('har o\'qish toolida (mu.oqish) ham', async () => {
    const { mu, h } = mockMuhit(() => []);
    await mu.oqish(async () => 1);
    expect(h.sorovlar[1].sql).toContain('SET LOCAL statement_timeout');
  });

  it('statement_timeout: standart 15 s, sozlanadi, eng ko\'pi 30 s', () => {
    expect(sqlTimeoutMs(undefined)).toBe(15000);
    expect(sqlTimeoutMs(NaN)).toBe(15000);
    expect(sqlTimeoutMs(20000)).toBe(20000);
    expect(sqlTimeoutMs(600000)).toBe(30000);
    expect(sqlTimeoutMs(10)).toBe(1000);
    expect(sozlamaOqi({ SMETA_SQL_TIMEOUT_MS: '99999' } as never).sqlTimeoutMs).toBe(30000);
    expect(sozlamaOqi({} as never).sqlTimeoutMs).toBe(15000);
    expect(kontekstSorovlari({ readOnly: true, kontekst: { aktorId: 1 }, timeoutMs: 120000, sqlTimeoutMs: 99999 })[1].sql).toContain("'30000ms'");
  });

  it('yozish tranzaksiyasi o\'zgarmadi (set_config statement_timeout)', () => {
    const s = kontekstSorovlari({ kontekst: { aktorId: 1 }, timeoutMs: 120000 });
    expect(s[0].sql).toBe('BEGIN');
    expect(s[1].sql).toContain("set_config('statement_timeout'");
  });

  it.each([
    'EXPLAIN ANALYZE select 1',
    'explain   analyse select 1',
    'EXPLAIN (ANALYZE) select 1',
    'EXPLAIN (ANALYZE, BUFFERS) select 1',
    'explain (buffers true, analyze true, format json) select 1',
    'EXPLAIN (\n  ANALYSE  on\n) select 1',
    '/* x */ EXPLAIN /* y */ ANALYZE -- z\n select 1',
    '-- izoh\nExPlAiN\tAnAlYzE select 1',
    'explain (analyze, verbose) with a as (select 1) select * from a',
  ])('EXPLAIN ANALYZE rad etiladi: %s', async (sql) => {
    expect(explainAnalyzeMi(sql)).toBe(true);
    const { mu, h } = mockMuhit(javob());
    const r = await toolChaqir(sqlOqish, mu, { sql });
    expect(r.isError).toBe(true);
    expect(r.content[0].text).toContain('EXPLAIN ANALYZE rad etildi');
    expect(h.sorovlar).toHaveLength(0);
  });

  it.each([
    'explain select 1',
    'EXPLAIN (FORMAT JSON) select 1',
    'explain (analyze false) select 1',
    "select 'explain analyze' as t",
    '-- explain analyze\nselect 1',
    'select 1 as analyze',
  ])('oddiy EXPLAIN / soxta moslik ruxsat: %s', (sql) => {
    expect(explainAnalyzeMi(sql)).toBe(false);
  });

  it('explain_analyze:true — ruxsat, statement_timeout baribir qo\'yiladi', async () => {
    const { mu, h } = mockMuhit(javob([{ 'QUERY PLAN': 'x' }]));
    const r = await toolChaqir(sqlOqish, mu, { sql: 'EXPLAIN (ANALYZE) select 1', explain_analyze: true });
    expect(r.isError).toBeUndefined();
    expect(h.sorovlar[1].sql).toBe("SET LOCAL statement_timeout = '15000ms'");
    expect(h.sorovlar.some((x) => x.sql.includes('EXPLAIN (ANALYZE)'))).toBe(true);
  });

  it('qator chegarasi: limit 20000 → 2000 (limit+1 bilan o\'raladi) va limit_kesildi izohi', async () => {
    const { mu, h } = mockMuhit(javob());
    const r = await toolChaqir(sqlOqish, mu, { sql: 'select * from t2_qator', limit: 20000 });
    expect(QATOR_MAX).toBe(2000);
    expect(h.sorovlar.some((x) => /limit 2001 offset 0/.test(x.sql))).toBe(true);
    expect(JSON.parse(r.content[0].text).limit_kesildi).toContain('20000 → 2000');
  });

  it('limit berilmasa — standart 200 bilan o\'raladi', async () => {
    const { mu, h } = mockMuhit(javob());
    await toolChaqir(sqlOqish, mu, { sql: 'select * from t2_qator' });
    expect(h.sorovlar.some((x) => /limit 201 offset 0/.test(x.sql))).toBe(true);
  });

  it('57014 → do\'stona xabar; ROLLBACK, ulanish qaytariladi', async () => {
    const { mu, h } = mockMuhit((sql) => (sql.includes('_mcp_q') ? Object.assign(new Error('canceling statement due to statement timeout'), { code: '57014' }) : []));
    const r = await toolChaqir(sqlOqish, mu, { sql: 'select count(*) from t2_qator where obyekt_id=$1', params: [1] });
    expect(r.isError).toBe(true);
    expect(r.content[0].text).toContain("So'rov 15 s chegarasidan oshdi — bazani himoya qilish uchun to'xtatildi; torroq filtr yoki LIMIT bilan qayta urinib ko'ring");
    expect(r.content[0].text).not.toContain('canceling statement');
    expect(h.sorovlar.at(-1)!.sql).toBe('ROLLBACK');
    expect(h.ochiq).toBe(0);
  });

  it('boshqa xatolar o\'zgarishsiz', async () => {
    const { mu } = mockMuhit((sql) => (sql.includes('_mcp_q') ? Object.assign(new Error('relation x yo\'q'), { code: '42P01' }) : []));
    const r = await toolChaqir(sqlOqish, mu, { sql: 'select * from x' });
    expect(r.content[0].text).toContain('relation x');
  });
});
