begin;
set local lock_timeout = '3s';
drop function if exists public.t2_bux_oy_solishtir_v1(bigint, bigint, date);
commit;
