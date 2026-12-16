-- Rollback: 20270212003600_t2_audit_jurnal_v1 (faqat o'qish funksiyalari; ma'lumotga ta'sir yo'q)
drop function if exists public.t2_audit_jurnal_v1(bigint, bigint, bigint, text, text, text, timestamptz, timestamptz, integer, timestamptz, bigint);
drop function if exists public._t2_audit_matn_v1(text, text);
drop function if exists public._t2_audit_son_v1(jsonb, text);
