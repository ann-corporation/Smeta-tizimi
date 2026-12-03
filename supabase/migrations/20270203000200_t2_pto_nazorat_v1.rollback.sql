-- Rollback: 20270203000200_t2_pto_nazorat_v1 (faqat o'qish funksiyasi; ma'lumotga tegmaydi).
begin;
drop function if exists public.t2_pto_nazorat_v1(bigint, bigint, bigint, integer);
commit;
