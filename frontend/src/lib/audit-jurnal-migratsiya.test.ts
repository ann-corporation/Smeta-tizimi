/**
 * Audit jurnali migratsiyasi qo'riqchisi (statik): faqat o'qish, ruxsat — mavjud rol-vakolat tekshiruvi, sir ustunlari yo'q,
 * anon/authenticated yopiq, keyset (offset/count yo'q), sahifa cheklangan. Funksional isbot: supabase/tests/audit-jurnal-pglite.mjs.
 */
import { readFileSync } from 'node:fs';
import { resolve } from 'node:path';
import { describe, expect, it } from 'vitest';

const sql = readFileSync(resolve(__dirname, '../../../supabase/migrations/20270212003600_t2_audit_jurnal_v1.sql'), 'utf8');
const kod = sql.split('\n').filter((q) => !q.trim().startsWith('--')).join('\n');

describe('20270212003600_t2_audit_jurnal_v1', () => {
  it('faqat o\'qiydi: insert/update/delete/alter table yo\'q', () => {
    expect(kod).not.toMatch(/\b(insert\s+into|update\s+public|delete\s+from|alter\s+table|create\s+table|drop\s+table|truncate)\b/i);
  });
  it('ruxsat: t2_actor_kompaniya_azo_tekshir + boss/admin/superadmin; kirish kengaytirilmagan', () => {
    expect(kod).toContain('public.t2_actor_kompaniya_azo_tekshir(p_kompaniya_id, p_actor_id)');
    expect(kod).toMatch(/v_rol not in \('boss', 'admin', 'superadmin'\)/);
    expect(kod).toMatch(/security definer set search_path = public, pg_temp/);
  });
  it('anon/authenticated yopiq, faqat service_role', () => {
    expect(kod).toMatch(/revoke all on function public\.t2_audit_jurnal_v1\([^)]*\) from public, anon, authenticated/);
    expect(kod).toMatch(/grant execute on function public\.t2_audit_jurnal_v1\([^)]*\) to service_role/);
    expect(kod).not.toMatch(/to (anon|authenticated|public)\b/i);
  });
  it('maxfiy ustunlar (parol/google/telefon xomi) JSONga tushmaydi', () => {
    expect(kod).not.toMatch(/parol_hash|google_sub|sessiya_bekor_dan/);
    expect(kod).toMatch(/'\*\*\*@'/);      // email niqobi
    expect(kod).toMatch(/'\*\*\*' \|\| right\(/); // telefon niqobi
  });
  it('yengil: keyset (offset/count(*) jami yo\'q), sahifa <= 100, matn filtri vaqt oynasi bilan', () => {
    expect(kod).not.toMatch(/\boffset\b/i);
    expect(kod).toMatch(/least\(greatest\(coalesce\(p_limit, 50\), 1\), 100\)/);
    expect(kod).toMatch(/\(a\.yaratilgan_vaqt, a\.id\) < \(p_oldin_vaqt/);
    expect(kod).toMatch(/interval '92 days'/);
    expect(kod).toMatch(/order by a\.yaratilgan_vaqt desc, a\.id desc\s+limit v_lim \+ 1/);
  });
});
