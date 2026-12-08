import { describe, expect, it } from 'vitest';
import { readFileSync } from 'node:fs';
import { resolve } from 'node:path';

/** 20270212001800_t2_ai_ishchi_haqiqiy_v1: tuzilma qoidalari (DB kerak emas). */
const dir = resolve(__dirname, '../../../../supabase/migrations');
const NOM = '20270212001800_t2_ai_ishchi_haqiqiy_v1';
const fwd = readFileSync(resolve(dir, NOM + '.sql'), 'utf8');
const rb = readFileSync(resolve(dir, NOM + '.rollback.sql'), 'utf8');

describe('AI ishchi haqiqiy migratsiyasi', () => {
  it('format: BEGIN/COMMIT yo‘q, kirill yo‘q, statement_timeout, rollback bor', () => {
    for (const t of [fwd, rb]) {
      expect(t).not.toMatch(/^\s*(begin|commit)\s*;/im);
      expect(t).not.toMatch(/[\u0400-\u04FF]/);
      expect(t).toContain("set local statement_timeout = '300s';");
    }
  });
  it('yangi ishchi, takror, rad, 30 kun, token inbox’da; cron yoqilmaydi', () => {
    expect(fwd).toMatch(/'aosr_tekshiruvchi', 'kompaniya'/);
    expect(fwd).toMatch(/union all select 'takror'/);
    expect(fwd).toMatch(/holat in \('yangi', 'oqildi', 'bajarildi', 'rad'\)/);
    expect(fwd).toMatch(/delete from public\.t2_ai_natija where holat in \('yangi', 'oqildi', 'rad'\) and yaratildi < now\(\) - interval '30 days'/);
    expect(fwd).toMatch(/'kirish_token', j\.kirish_token, 'chiqish_token', j\.chiqish_token/);
    expect(fwd).not.toMatch(/cron\.schedule|cron\.alter_job/);
  });
  it('faqat o‘qish: yangi funksiya tanalarida t2_ai_* dan boshqa jadvalga yozish yo‘q; t2_qator faqat faol versiya', () => {
    const yoz = [...fwd.matchAll(/\b(insert into|update|delete from)\s+public\.(\w+)/gi)].map((m) => m[2]);
    for (const j of yoz) expect(j, j).toMatch(/^(t2_ai_|t2_agent_command_log$)/);
    for (const m of fwd.matchAll(/join public\.t2_qator q on[^\n]*/g)) expect(m[0]).toContain("versiya_holat = 'faol'");
  });
  it('rollback: avvalgi funksiya ta’riflari va aosr ishchisi o‘chiriladi', () => {
    for (const f of ['_t2_ai_faktlar_v1', '_t2_ai_bolaklar_v1', '_t2_ai_quruq_v1', 't2_ai_jadval_v1', 't2_ai_ol_v1', 't2_ai_natija_holat_v1']) expect(rb).toContain('create or replace function public.' + f + '(');
    expect(rb).toMatch(/delete from public\.t2_ai_ishchi where kod = 'aosr_tekshiruvchi'/);
    expect(rb).not.toContain("union all select 'takror'");
  });
});
