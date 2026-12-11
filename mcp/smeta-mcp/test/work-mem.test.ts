import { describe, expect, it } from 'vitest';
import { kontekstSorovlari, MCP_WORK_MEM, ogirSorovXabari } from '../src/db';
import { sqlOqish } from '../src/tools/oqish';
import { toolChaqir } from '../src/tool';
import { mockMuhit } from './mock';

describe('work_mem / temp himoyasi (2026-12-11: 17.5 GB temp)', () => {
  it('MCP_WORK_MEM = 16MB', () => {
    expect(MCP_WORK_MEM).toBe('16MB');
  });
  it('o\'qish tranzaksiyasida SET LOCAL work_mem', () => {
    const s = kontekstSorovlari({ readOnly: true, kontekst: { aktorId: 1 }, timeoutMs: 50000 });
    expect(s.map((x) => x.sql)).toContain(`SET LOCAL work_mem = '${MCP_WORK_MEM}'`);
  });
  it('yozish tranzaksiyasida SET LOCAL work_mem', () => {
    const s = kontekstSorovlari({ kontekst: { aktorId: 1 }, timeoutMs: 50000 });
    expect(s.map((x) => x.sql)).toContain(`SET LOCAL work_mem = '${MCP_WORK_MEM}'`);
  });
  it('temp_file_limit qo\'yilmaydi (postgres roli SET qila olmaydi: 42501)', () => {
    for (const readOnly of [true, false]) {
      const s = kontekstSorovlari({ readOnly, kontekst: { aktorId: 1 }, timeoutMs: 50000 });
      expect(s.some((x) => /temp_file_limit/.test(x.sql))).toBe(false);
    }
  });
  it('sql_oqish 57014 — o\'zbekcha: juda og\'ir, obyekt_id bo\'yicha toraytiring', async () => {
    const { mu } = mockMuhit((sql) => (sql.includes('_mcp_q') ? Object.assign(new Error('canceling statement due to statement timeout'), { code: '57014' }) : []));
    const r = await toolChaqir(sqlOqish, mu, { sql: 'select * from t2_qator order by 1' });
    expect(r.isError).toBe(true);
    expect(r.content[0].text).toContain('juda og\'ir');
    expect(r.content[0].text).toContain('obyekt_id');
    expect(r.content[0].text).not.toContain('canceling statement');
    expect(ogirSorovXabari(15000)).toContain('15 s');
  });
});
