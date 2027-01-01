-- Rollback 20270302230000. Prays-list yozuvlari ham o'chadi.
begin;
drop function if exists public.t2_yet_prays_v1(bigint, bigint);
drop function if exists public.t2_yet_prays_saqla_v1(bigint, bigint, uuid, jsonb);
drop function if exists public.t2_yet_rekvizit_v1(bigint, bigint, bigint);
drop function if exists public.t2_yet_qarz_v1(bigint, bigint);
drop table if exists public.t2_yet_prays_amal;
drop table if exists public.t2_yet_prays;
notify pgrst, 'reload schema';
commit;
