-- Rollback: 20270212010900_t2_chizma_olchov_v1 (faqat shu migratsiya obyektlari; frontend brauzer qoralamasiga qaytadi).
drop function if exists public.t2_chizma_olchov_saqla_v1(bigint, bigint, bigint, jsonb, integer);
drop function if exists public.t2_chizma_olchov_ol_v1(bigint, bigint, bigint);
drop function if exists public._t2_chizma_olchov_kor_v1(bigint, bigint);
drop table if exists public.t2_chizma_olchov;
