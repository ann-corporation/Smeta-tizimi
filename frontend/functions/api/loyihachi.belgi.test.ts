import { describe, expect, it } from 'vitest';
import { OQISH, oqishYuki } from './loyihachi';
import { readFileSync } from 'node:fs';
import { join } from 'node:path';

const q = (x: Record<string, string>) => new URLSearchParams({ kompaniya_id: '5', revizya_id: '9', ...x });
const sql = readFileSync(join(__dirname, '../../../supabase/migrations/20270302220000_t2_chizma_kutilmoqda_v1.sql'), 'utf8');

describe('varaq belgisi va kutilayotgan revizya: shlyuz', () => {
  it('ta’sir: faqat revizya o‘tadi — so‘rovchi belgi yoki bo‘lim id bera olmaydi', () => {
    expect(oqishYuki('tasir_belgi', q({ belgi: 'КЖ-1', qadam: 'ishlar', bolim_idlar: '3,4' }))).toEqual({ p_kompaniya_id: 5, p_revizya_id: 9 });
    expect(oqishYuki('tasir_belgi', new URLSearchParams({ kompaniya_id: '5' }))).toMatch(/revizya_id/);
    expect(oqishYuki('kutilmoqda', q({ obyekt_id: '4' }))).toEqual({ p_kompaniya_id: 5, p_obyekt_id: 4 });
  });
  it('kutilayotgan revizya funksiyasi fayl, hujjat id, izoh va xeshni o‘qimaydi; pul ustuni yo‘q', () => {
    const kod = sql.replace(/--[^\n]*/g, '').split('comment on function')[0];
    const f = kod.slice(kod.indexOf(`function public.${OQISH.kutilmoqda}(`), kod.indexOf(`function public.${OQISH.tasir_belgi}(`));
    expect(f).not.toMatch(/document|fayl|izoh|sha256|snapshot|taklif_actor|qaror/);
    expect(kod).not.toMatch(/\b(narx|summa)\b/);
    expect(kod).not.toMatch(/\b(insert|update|delete)\s+(into|from|public)/i);
  });
});
