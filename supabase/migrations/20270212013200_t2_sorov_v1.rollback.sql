-- Rollback: 20270212013200_t2_sorov_v1 (faqat shu migratsiya obyektlari; frontend brauzer qoralamasiga qaytadi).
drop function if exists public.t2_sorov_saqla_v1(bigint, bigint, text, jsonb, integer);
drop function if exists public.t2_sorov_ol_v1(bigint, bigint);
drop table if exists public.t2_sorov_hujjat;
