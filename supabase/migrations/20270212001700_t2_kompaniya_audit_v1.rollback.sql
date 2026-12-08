-- Rollback: 20270212001700_t2_kompaniya_audit_v1 (faqat o'qish funksiyasi; ma'lumotga ta'sir yo'q)
drop function if exists public.t2_kompaniya_audit_v1(bigint, bigint, integer, integer, text);
