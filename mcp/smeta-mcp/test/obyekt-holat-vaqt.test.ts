/** obyekt_holat: nakopitelniy vaqt byudjeti, umumiy 30 s chegara; sql_oqish timeout_ms. */
import { describe, expect, it } from 'vitest';
import { toolChaqir } from '../src/tool';
import { obyektHolat } from '../src/tools/obyekt';
import { sqlOqish } from '../src/tools/oqish';
import { mockMuhit } from './mock';

function baza(nakXato: boolean) {
  return (sql: string) => {
    if (sql.includes('from public.t2_obyekt where id')) return [{ id: 153, nom: 'Ko\'l', kompaniya_id: 123 }];
    if (sql.includes('t2_kesh_nakopitelniy_v1')) return nakXato ? Object.assign(new Error('canceling statement due to statement timeout'), { code: '57014' }) : [{ n: { ok: true, jami: { smeta_asl: 1 } } }];
    if (sql.includes('t2_obyekt_nakrutka_v1')) return [{ n: { ok: false, code: 'X' } }];
    return [];
  };
}
describe('obyekt_holat vaqt byudjeti', () => {
  it('umumiy statement_timeout 30 s (standart 15 s emas)', async () => {
    const { mu, h } = mockMuhit(baza(false));
    await toolChaqir(obyektHolat, mu, { obyekt_id: 153 });
    expect(h.sorovlar[1].sql).toBe("SET LOCAL statement_timeout = '30000ms'");
  });
  it('nakopitelniy vaqtdan oshsa — butun javob yiqilmaydi, VAQT_OSHDI + maslahat; tashqi timeout tiklanadi', async () => {
    const { mu, h } = mockMuhit(baza(true));
    const r = await toolChaqir(obyektHolat, mu, { obyekt_id: 153 });
    expect(r.isError).toBeUndefined();
    const j = JSON.parse(r.content[0].text);
    expect(j.nakopitelniy_jami.xato).toBe('VAQT_OSHDI');
    expect(j.nakopitelniy_jami.maslahat).toContain('nakopitelniy');
    expect(h.sorovlar.some((s) => s.sql.startsWith('ROLLBACK TO SAVEPOINT'))).toBe(true);
  });
  it('timeout_ms argumenti sql_oqish va obyekt_holat ga o\'tadi (30 s dan oshmaydi)', async () => {
    const { mu, h } = mockMuhit(() => []);
    await toolChaqir(sqlOqish, mu, { sql: 'select 1', timeout_ms: 25000 });
    expect(h.sorovlar[1].sql).toBe("SET LOCAL statement_timeout = '25000ms'");
    const r = await toolChaqir(sqlOqish, mu, { sql: 'select 1', timeout_ms: 90000 });
    expect(r.isError).toBe(true);
  });
});
